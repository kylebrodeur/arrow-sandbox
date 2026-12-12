import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  ChromeLifecycle,
  LabHandle,
  LabRoute,
  RenderContext,
  StoryContext,
  StoryHandle,
  StoryIndex,
  StoryModule,
  StoryRenderUnit,
} from "../src/index.js";

const h = vi.hoisted(() => ({
  order: [] as string[],
}));

vi.mock("../src/shell/layout.js", () => ({
  WIDTH_PRESETS: [280, 360, 480, 640, 800],
  fallbackStorage: () => ({}),
  createLayoutController: () => ({
    snapshot: () => ({ canvasWidth: 500 }),
    subscribe: () => () => undefined,
    setCanvasWidth: () => undefined,
    applyPreferredCanvasWidth: () => undefined,
    dispose: () => h.order.push("layout"),
  }),
}));

vi.mock("../src/viewer/canvas.js", () => ({
  presentationFor: () => "component",
  mountStoryCanvas: (
    container: HTMLElement,
    story: StoryModule,
    context: StoryContext,
  ): StoryRenderUnit => ({
    handle: story.mount(container, context),
    disposeMechanics: () => h.order.push("canvas"),
  }),
}));

import { startLab, resolveStoryRoute } from "../src/index.js";

interface Recorder {
  mounts: number;
  disposes: number;
}

function storyOf(
  id: string,
  kind: "view" | "component" = "component",
): { story: StoryModule; state: Recorder } {
  const state: Recorder = { mounts: 0, disposes: 0 };
  const story: StoryModule = {
    descriptor: { id, title: id, kind },
    mount(root: Element): StoryHandle {
      state.mounts += 1;
      root.replaceChildren();
      return {
        update: () => undefined,
        dispose: () => {
          state.disposes += 1;
          h.order.push("story");
        },
      };
    },
  };
  return { story, state };
}

const a = storyOf("a");
const b = storyOf("b");
const v = storyOf("v", "view");

const index: StoryIndex = {
  diagnostics: [],
  stories: [a.story, b.story, v.story],
};

function setup(options: Partial<Parameters<typeof startLab>[0]> = {}): {
  lab: LabHandle;
  root: HTMLElement;
} {
  const root = document.createElement("div");
  document.body.append(root);
  const lab = startLab({
    root,
    index,
    url: new URL("http://lab.test/components/a"),
    ...options,
  });
  return { lab, root };
}

function clickLink(root: HTMLElement, href: string): void {
  const link = document.createElement("a");
  link.setAttribute("data-lab-link", "");
  link.href = href;
  root.append(link);
  link.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
}

async function settleMicrotasks(): Promise<void> {
  for (let hop = 0; hop < 8; hop += 1) {
    await Promise.resolve();
  }
}

afterEach(() => {
  h.order.length = 0;
  document.body.replaceChildren();
  for (const recorder of [a, b, v]) {
    recorder.state.mounts = 0;
    recorder.state.disposes = 0;
  }
});

describe("startLab", () => {
  it("replaces stories with dispose-once and bumps data-dispose-count", () => {
    const { lab, root } = setup();
    expect(a.state.mounts).toBe(1);
    expect(root.getAttribute("data-dispose-count")).toBe("0");

    clickLink(root, "/components/b");
    expect(a.state.disposes).toBe(1);
    expect(b.state.mounts).toBe(1);
    expect(root.getAttribute("data-dispose-count")).toBe("1");

    clickLink(root, "/views/v");
    expect(b.state.disposes).toBe(1);
    expect(v.state.mounts).toBe(1);
    expect(root.getAttribute("data-dispose-count")).toBe("2");

    lab.dispose();
    lab.dispose();
    expect(v.state.disposes).toBe(1);
    expect(root.getAttribute("data-dispose-count")).toBe("3");
  });

  it("ignores a stale async result after a newer render or disposal", async () => {
    const gates: PromiseWithResolvers<void | (() => void)>[] = [];
    let calls = 0;
    let isCurrent: (() => boolean) | undefined;

    const { lab, root } = setup({
      renderDetails: (_region, context) => {
        calls += 1;
        isCurrent = context.isCurrent;
        if (calls === 1 || calls === 3) {
          const gate = Promise.withResolvers<void | (() => void)>();
          gates.push(gate);
          return gate.promise;
        }
        return () => h.order.push("details-live");
      },
    });

    clickLink(root, "/components/b");
    gates[0]?.resolve(() => h.order.push("stale-superseded"));
    await settleMicrotasks();
    expect(h.order).toContain("stale-superseded");

    clickLink(root, "/components/a");
    expect(isCurrent?.()).toBe(true);
    lab.dispose();
    expect(isCurrent?.()).toBe(false);
    gates[1]?.resolve(() => h.order.push("stale-disposed"));
    await settleMicrotasks();

    expect(h.order.filter((entry) => entry.startsWith("stale-"))).toEqual([
      "stale-superseded",
      "stale-disposed",
    ]);
    expect(h.order.filter((entry) => entry === "details-live")).toHaveLength(1);
  });

  it("re-renders on popstate and resolves routes through the seam", () => {
    const seen: LabRoute[] = [];
    let catalogCalls = 0;
    const { lab } = setup({
      routes: (pathname) =>
        pathname === "/custom"
          ? { kind: "reference", pageId: "notes" }
          : undefined,
      renderCatalog: () => {
        catalogCalls += 1;
        return () => h.order.push("shell");
      },
      renderRoute: (_region, context) => {
        seen.push(context.route);
      },
    });

    window.history.pushState(null, "", "/custom");
    window.dispatchEvent(new Event("popstate"));

    expect(catalogCalls).toBe(2);
    expect(seen.at(-1)).toEqual({ kind: "reference", pageId: "notes" });

    h.order.length = 0;
    lab.dispose();
    expect(h.order).toContain("shell");
  });

  it("keeps generated links inside a host-mounted lab", () => {
    const { lab, root } = setup({
      formatLink: (href) => `/lab.html?route=${encodeURIComponent(href)}`,
      routes: (pathname, search) => {
        if (pathname !== "/lab.html") return undefined;
        const route = new URLSearchParams(search).get("route");
        return route ? resolveStoryRoute(route, "", index) : undefined;
      },
    });

    clickLink(root, "/components/b");

    expect(window.location.pathname).toBe("/lab.html");
    expect(new URLSearchParams(window.location.search).get("route")).toBe("/components/b");
    expect(b.state.mounts).toBe(1);
    lab.dispose();
  });

  it("lets the consumer render details for an index route", () => {
    let context!: RenderContext;
    const { lab, root } = setup({
      url: new URL("http://lab.test/"),
      renderDetails: (region, renderContext) => {
        context = renderContext;
        region.details.textContent = "Catalog details";
      },
    });

    expect(root.querySelector("[data-lab-details]")?.textContent).toBe("Catalog details");
    expect(typeof context.layout.subscribe).toBe("function");
    expect(context.layout.snapshot()).toEqual({ canvasWidth: 500 });
    lab.dispose();
  });

  it("unwinds listeners, layout, canvas and story in order", () => {
    const { lab, root } = setup();
    h.order.length = 0;

    lab.dispose();
    lab.dispose();

    expect(h.order).toEqual(["layout", "canvas", "story"]);
    expect(root.getAttribute("data-dispose-count")).toBe("1");

    clickLink(root, "/components/b");
    expect(b.state.mounts).toBe(0);
    expect(a.state.disposes).toBe(1);
  });
});
