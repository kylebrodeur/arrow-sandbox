/**
 * arrow-sandbox: the Arrow story sandbox.
 *
 * The pieces every Arrow project reinvents for its component stories:
 * discovery with failure isolation, canonical story routes, a generic
 * lab shell, and a contained preview server.
 *
 * The story contract itself lives in the components package and is
 * re-exported here, so there is exactly one story shape in the family.
 *
 *   import { discoverStories, startLab } from "arrow-sandbox";
 *   import { startPreview } from "arrow-sandbox/preview";
 */

export {
  validateStoryDescriptor,
  validateStoryModule,
  type Diagnostic,
  type JsonValue,
  type StoryChild,
  type StoryContext,
  type StoryDescriptor,
  type StoryDescriptorKind,
  type StoryFixture,
  type StoryHandle,
  type StoryModule,
  type StoryPresentation,
  type StoryStatus,
  type StoryVariantMeta,
} from "./story-types.js";

export {
  mountArrowStory,
  ownStoryHandle,
  type MountArrowStoryInput,
} from "./story.js";

export {
  descriptorSlugs,
  discoverStories,
  hrefForStory,
  mountStoryCanvas,
  presentationFor,
  resolveStoryRoute,
  routeHasDetails,
  storyForId,
  type CanvasMount,
  type LabRoute,
  type ResolveStoryRouteOptions,
  type StoryIndex,
  type StoryRef,
  type StorySelection,
  type StorySource,
} from "./viewer/index.js";

export {
  bindHorizontalResize,
  createChromeLifecycle,
  createLayoutController,
  fallbackStorage,
  startLab,
  WIDTH_PRESETS,
  type ChromeLifecycle,
  type CreateLayoutControllerOptions,
  type HorizontalResizeInput,
  type LabHandle,
  type LayoutController,
  type LayoutSnapshot,
  type RenderContext,
  type RenderRegion,
  type RenderResult,
  type RenderUnit,
  type StartLabOptions,
} from "./shell/index.js";

// The preview half is node-only and lives behind "arrow-sandbox/preview",
// where the server and filesystem surface can never reach a browser
// bundle. It is intentionally not re-exported here.
