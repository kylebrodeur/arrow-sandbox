/**
 * Preview path confinement.
 *
 * A preview serves a directory over HTTP, so the app it serves must be
 * provably inside the root it was asked for: portable relative syntax,
 * no symlink escape, and a real `index.html` inside the app. The check
 * is pure string and filesystem work and takes its filesystem, so it is
 * testable without touching a disk.
 */

import { isAbsolute, relative, resolve, win32 } from "node:path";

export interface ConfinementStats {
  isDirectory(): boolean;
  isFile(): boolean;
}

export interface ConfinementDeps {
  realpath(path: string): Promise<string>;
  lstat(path: string): Promise<ConfinementStats>;
}

/**
 * Assert that a path is portable and relative.
 *
 * Refuses absolute and Windows-absolute paths, backslashes, and empty,
 * `.` or `..` segments: every one of those can address something outside
 * the root once it is resolved.
 */
export function assertPortableAppPath(appPath: string): void {
  const segments = appPath.split("/");
  if (
    appPath.length === 0 ||
    isAbsolute(appPath) ||
    win32.isAbsolute(appPath) ||
    appPath.includes("\\") ||
    segments.some(
      (segment) => segment === "" || segment === "." || segment === "..",
    )
  ) {
    throw new Error(
      "appPath must be a portable relative path confined beneath root",
    );
  }
}

/**
 * Whether `child` is `parent` or lies beneath it.
 */
export function isInside(parent: string, child: string): boolean {
  const fromParent = relative(parent, child);
  return (
    fromParent === "" ||
    (!fromParent.startsWith("..") && !isAbsolute(fromParent))
  );
}

/**
 * Resolve the app directory and prove it stays inside the root.
 *
 * The confinement is checked twice: once on the lexical path and once on
 * the real path, because a symlink can pass the first and fail the
 * second. The app's `index.html` must be a regular file confined the
 * same way.
 */
export async function resolveConfinedApp(
  root: string,
  appPath: string,
  deps: ConfinementDeps,
): Promise<string> {
  assertPortableAppPath(appPath);
  const actualRoot = await deps.realpath(root);
  const lexicalApp = resolve(actualRoot, appPath);
  if (!isInside(actualRoot, lexicalApp)) {
    throw new Error("appPath is not confined beneath root");
  }

  const actualApp = await deps.realpath(lexicalApp);
  if (!isInside(actualRoot, actualApp)) {
    throw new Error("appPath real path is not confined beneath root");
  }
  if (!(await deps.lstat(actualApp)).isDirectory()) {
    throw new Error("appPath must identify a directory");
  }

  const indexPath = resolve(actualApp, "index.html");
  let indexStats: ConfinementStats;
  try {
    indexStats = await deps.lstat(indexPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error("Preview app must contain index.html", { cause: error });
    }
    throw error;
  }
  if (!indexStats.isFile()) {
    throw new Error("Preview index.html must be a regular file");
  }
  const actualIndex = await deps.realpath(indexPath);
  if (!isInside(actualApp, actualIndex)) {
    throw new Error("Preview index.html is not confined beneath appPath");
  }

  return actualApp;
}
