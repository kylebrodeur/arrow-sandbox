// @vitest-environment node

import { describe, expect, it } from "vitest";

import type { ConfinementDeps } from "../src/preview/index.js";
import {
  assertPortableAppPath,
  resolveConfinedApp,
} from "../src/preview/index.js";

describe("assertPortableAppPath", () => {
  it.each([
    "/absolute/app",
    "C:\\absolute\\app",
    "a\\b",
    "",
    ".",
    "..",
    "a/../b",
    "apps/./lab",
    "apps//lab",
    "apps/",
  ])("rejects the non-portable app path %p", (appPath) => {
    expect(() => assertPortableAppPath(appPath)).toThrow(
      /portable relative path/,
    );
  });

  it("accepts a portable relative path", () => {
    expect(() => assertPortableAppPath("apps/lab")).not.toThrow();
  });
});

describe("resolveConfinedApp", () => {
  it("rejects an app whose real path escapes the root through a symlink", async () => {
    const deps: ConfinementDeps = {
      async realpath(path) {
        return path === "/root" ? "/root" : "/outside/lab";
      },
      async lstat() {
        return { isFile: () => true, isDirectory: () => true };
      },
    };

    await expect(resolveConfinedApp("/root", "apps/lab", deps)).rejects.toThrow(
      /real path is not confined/,
    );
  });

  it("requires the confined app to contain index.html", async () => {
    const deps: ConfinementDeps = {
      async realpath(path) {
        return path;
      },
      async lstat(path) {
        if (path.endsWith("index.html")) {
          const error = new Error("missing") as NodeJS.ErrnoException;
          error.code = "ENOENT";
          throw error;
        }
        return { isFile: () => false, isDirectory: () => true };
      },
    };

    await expect(resolveConfinedApp("/root", "apps/lab", deps)).rejects.toThrow(
      /must contain index\.html/,
    );
  });

  it("resolves the confined app directory", async () => {
    const deps: ConfinementDeps = {
      async realpath(path) {
        return path;
      },
      async lstat(path) {
        return {
          isFile: () => path.endsWith("index.html"),
          isDirectory: () => !path.endsWith("index.html"),
        };
      },
    };

    await expect(resolveConfinedApp("/root", "apps/lab", deps)).resolves.toBe(
      "/root/apps/lab",
    );
  });
});
