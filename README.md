# arrow-sandbox

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

The Arrow story sandbox: story discovery, viewer routes, a generic lab
shell, and a contained preview server.

Every Arrow project reinvents these for its component stories: a
discovery pass that isolates a broken story file, one canonical URL per
story, a canvas that replaces rather than shares, and a dev server that
can only ever serve the app it was pointed at.

## Install

```sh
npm install arrow-sandbox
```

## What is in it

| Import | What it is |
|---|---|
| `discoverStories(sources)` | Loads story modules with failure isolation and duplicate id detection. |
| `ownStoryHandle`, `mountArrowStory` | Mount a story and own its handle: dispose once, update after dispose is a no-op. |
| `resolveStoryRoute`, `hrefForStory`, `storyForId` | Canonical story URLs and validated `?variant`/`?fixture` selections. |
| `presentationFor`, `mountStoryCanvas` | The canvas: replace-first mounting, presentation defaults, resize mechanics. |
| `startLab(options)` | The generic lab: story replacement discipline, disposal cascade, extension seams. |
| `createChromeLifecycle`, `bindHorizontalResize` | Chrome lifecycle and drag resizing with cleanup bound to it. |
| `createLayoutController`, `WIDTH_PRESETS`, `fallbackStorage` | Canvas width state with per-lab persistence. |
| `startPreview` (`arrow-sandbox/preview`) | A confined dev preview: one app directory, ephemeral loopback port, idempotent close. |

`src/lab.css` is the lab's stylesheet. Every class is prefixed `sb-`, so
it cannot collide with a host project's styles, and it carries no
consumer's visual language: restyle by overriding or by shipping your own
stylesheet.

The story contract (`StoryModule`, `StoryContext`, `StoryHandle`,
`StoryDescriptor`) is declared once in `arrow-components` and re-exported
here. There is no second story shape.

## The browser and node halves are separate

`.` , `./viewer` and `./shell` run in a browser. `./preview` is node-only
and never re-exported from the main entry, so a browser bundle cannot
accidentally pull in a dev server.

## Why discovery isolates failures

A story that cannot load or does not satisfy the story contract becomes a
diagnostic, and the valid stories survive. A catalog that goes dark
because one file is broken is a catalog nobody trusts.

## Why the canvas catches mount errors

A story that throws renders as an inline diagnostic instead of taking
the lab down, so the rest of the catalog stays reviewable. This diverges
deliberately from a per-variant story check, where a throwing variant
should hard-fail.

## Licence

MIT.
