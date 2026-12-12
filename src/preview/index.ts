/**
 * The preview surface: path confinement and the contained preview
 * server. This is the node entry: nothing here runs in a browser.
 */

export {
  assertPortableAppPath,
  isInside,
  resolveConfinedApp,
  type ConfinementDeps,
  type ConfinementStats,
} from "./confined.js";
export {
  startPreview,
  type PreviewDeps,
  type PreviewEngine,
  type PreviewHandle,
  type PreviewServer,
  type PreviewServerOptions,
  type StartPreviewInput,
} from "./preview.js";
