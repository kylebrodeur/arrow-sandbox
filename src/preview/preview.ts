/**
 * The contained app preview.
 *
 * A preview is a real dev server over one confined app directory and
 * nothing else: a workspace Vite config and its plugins are never
 * loaded, the port is ephemeral on loopback, and the whole thing closes
 * idempotently whether the caller closes it or its signal aborts.
 */

import { lstat, realpath } from "node:fs/promises";
import { createServer as createNetServer } from "node:net";
import type { ViteDevServer } from "vite";

import {
  resolveConfinedApp,
  type ConfinementDeps,
  type ConfinementStats,
} from "./confined.js";

const LOOPBACK_HOST = "127.0.0.1";

export interface StartPreviewInput {
  root: string;
  appPath: string;
  signal?: AbortSignal;
}

export interface PreviewHandle {
  url: string;
  close(): Promise<void>;
}

export interface PreviewServerOptions {
  appRoot: string;
  host: string;
  port: number;
}

export interface PreviewServer {
  listen(): Promise<void>;
  close(): Promise<void>;
  /** The bound TCP port, once listening. */
  port?(): number | undefined;
}

/**
 * The half of a dev server the preview needs, so the confinement and
 * lifecycle rules can be tested without starting one.
 */
export interface PreviewEngine {
  selectEphemeralPort(): Promise<number>;
  createServer(options: PreviewServerOptions): Promise<PreviewServer>;
}

export type PreviewDeps = PreviewEngine & Partial<ConfinementDeps>;

function createAbortError(): Error {
  return new DOMException("Preview start aborted", "AbortError");
}

async function selectEphemeralPort(): Promise<number> {
  const selector = createNetServer();
  try {
    return await new Promise<number>((resolvePort, rejectPort) => {
      selector.once("error", rejectPort);
      selector.listen(0, LOOPBACK_HOST, () => {
        const address = selector.address();
        if (!address || typeof address === "string") {
          rejectPort(new Error("Unable to select an ephemeral loopback port"));
          return;
        }
        resolvePort(address.port);
      });
    });
  } finally {
    if (selector.listening) {
      selector.close();
    }
  }
}

async function createViteServer(
  options: PreviewServerOptions,
): Promise<PreviewServer> {
  const { createServer } = await import("vite");
  const server: ViteDevServer = await createServer({
    appType: "spa",
    configFile: false,
    logLevel: "silent",
    plugins: [],
    root: options.appRoot,
    server: {
      fs: {
        allow: [options.appRoot],
        strict: true,
      },
      host: options.host,
      port: options.port,
      strictPort: true,
    },
  });
  return {
    async listen(): Promise<void> {
      await server.listen();
    },
    async close(): Promise<void> {
      await server.close();
    },
  };
}

const defaultEngine: PreviewEngine = {
  selectEphemeralPort,
  createServer: createViteServer,
};

const defaultConfinement: ConfinementDeps = {
  realpath,
  lstat: async (path: string): Promise<ConfinementStats> => lstat(path),
};

/**
 * Start a preview of one confined app.
 *
 * The start refuses an already-aborted signal before any server exists.
 * After start, aborting the signal closes the server exactly once, and
 * so does `close`, however often it is called.
 */
export async function startPreview(
  input: StartPreviewInput,
  deps: PreviewDeps = defaultEngine,
): Promise<PreviewHandle> {
  if (input.signal?.aborted) {
    throw createAbortError();
  }

  const confinement: ConfinementDeps = {
    realpath: deps.realpath ?? defaultConfinement.realpath,
    lstat: deps.lstat ?? defaultConfinement.lstat,
  };
  const engine: PreviewEngine = {
    selectEphemeralPort:
      deps.selectEphemeralPort ?? defaultEngine.selectEphemeralPort,
    createServer: deps.createServer ?? defaultEngine.createServer,
  };

  const appRoot = await resolveConfinedApp(input.root, input.appPath, confinement);
  if (input.signal?.aborted) {
    throw createAbortError();
  }

  const port = await engine.selectEphemeralPort();
  if (input.signal?.aborted) {
    throw createAbortError();
  }

  const server = await engine.createServer({
    appRoot,
    host: LOOPBACK_HOST,
    port,
  });

  let started = false;
  let closePromise: Promise<void> | undefined;
  const close = (): Promise<void> => {
    closePromise ??= (async () => {
      input.signal?.removeEventListener("abort", onAbort);
      await server.close();
    })();
    return closePromise;
  };
  const onAbort = (): void => {
    if (started) {
      void close();
    }
  };
  input.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    await server.listen();
    started = true;
    if (input.signal?.aborted) {
      await close();
      throw createAbortError();
    }
    return {
      close,
      url: `http://${LOOPBACK_HOST}:${server.port?.() ?? port}/`,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
