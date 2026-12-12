/**
 * The lab shell surface: lifecycle, resize, layout and the lab itself.
 */

export {
  createChromeLifecycle,
  type ChromeLifecycle,
} from "./lifecycle.js";
export {
  bindHorizontalResize,
  type HorizontalResizeInput,
} from "./chrome.js";
export {
  createLayoutController,
  fallbackStorage,
  WIDTH_PRESETS,
  type CreateLayoutControllerOptions,
  type LayoutController,
  type LayoutSnapshot,
} from "./layout.js";
export {
  startLab,
  type LabHandle,
  type RenderContext,
  type RenderRegion,
  type RenderResult,
  type RenderUnit,
  type StartLabOptions,
} from "./lab.js";
