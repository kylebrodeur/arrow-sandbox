// @vitest-environment node

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type {
  PreviewEngine,
  PreviewServer,
  PreviewServerOptions,
} from "../src/preview/index.js";
import { startPreview } from "../src/preview/index.js";

const fixtures: string[] = [];

async function createFixture(): Promise<{ appPath: string; root: string }> {
  const root = await mkdtemp(join(tmpdir(), "arrow-preview-"));
  const appPath = "apps/lab";
  fixtures.push(root);
  await mkdir(join(root, appPath), { recursive: true });
  await writeFile(
    join(root, appPath, "index.html"),
    "<!doctype html><title>Arrow preview fixture</title>",
  );
  return { appPath, root };
}

function fakeEngine(options: { listenError?: Error } = {}) {
  const events: string[] = [];
  const created: PreviewServerOptions[] = [];
  const server: PreviewServer = {
    async listen() {
      events.push("listen");
      if (options.listenError) throw options.listenError;
    },
    async close() {
      events.push("close");
    },
  };
  const engine: PreviewEngine = {
    async selectEphemeralPort() {
      events.push("port");
      return 4321;
    },
    async createServer(serverOptions) {
      created.push(serverOptions);
      events.push("create");
      return server;
    },
  };
  return { created, engine, events };
}

afterEach(async () => {
  await Promise.all(
    fixtures
      .splice(0)
      .map((fixture) => rm(fixture, { recursive: true, force: true })),
  );
});

describe("startPreview", () => {
  it("refuses an already-aborted start before creating a server", async () => {
    const { appPath, root } = await createFixture();
    const fake = fakeEngine();

    const error = await startPreview(
      { root, appPath, signal: AbortSignal.abort() },
      fake.engine,
    ).catch((caught: unknown) => caught);

    expect((error as DOMException).name).toBe("AbortError");
    expect(fake.created).toEqual([]);
  });

  it("serves the confined app on its selected loopback port and closes idempotently", async () => {
    const { appPath, root } = await createFixture();
    const fake = fakeEngine();

    const handle = await startPreview({ root, appPath }, fake.engine);
    expect(handle.url).toBe("http://127.0.0.1:4321/");
    expect(fake.created[0]?.host).toBe("127.0.0.1");
    expect(fake.created[0]?.port).toBe(4321);
    expect(fake.created[0]?.appRoot?.endsWith("apps/lab")).toBe(true);

    await Promise.all([handle.close(), handle.close()]);
    await handle.close();
    expect(fake.events.filter((event) => event === "close")).toEqual(["close"]);
  });

  it("closes the server when its signal aborts after start", async () => {
    const { appPath, root } = await createFixture();
    const fake = fakeEngine();
    const controller = new AbortController();

    const handle = await startPreview(
      { root, appPath, signal: controller.signal },
      fake.engine,
    );
    controller.abort();
    await handle.close();

    expect(fake.events.filter((event) => event === "close")).toEqual(["close"]);
  });

  it("closes before rethrowing when the engine fails to start", async () => {
    const { appPath, root } = await createFixture();
    const fake = fakeEngine({ listenError: new Error("listen failed") });

    const error = await startPreview({ root, appPath }, fake.engine).catch(
      (caught: unknown) => caught,
    );

    expect((error as Error).message).toBe("listen failed");
    expect(fake.events.at(-1)).toBe("close");
  });
});
