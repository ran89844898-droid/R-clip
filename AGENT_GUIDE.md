# RKN Studio — External AI Agent Guide

RKN Studio exposes a complete, deterministic, browser-side programmatic drawing and animation environment on **`window.RKN_AGENT`**. Any external AI agent (Playwright, Puppeteer, browser-use, computer-use, or custom scripts) can open the app, create projects, paint with every brush, render vector SVG paths, coordinate frame-to-frame motion, visually inspect onion-skinned snapshots or contact sheets, and export finished GIF / Sprite Sheet / JSON animations — with **zero** built-in AI or API keys required.

## Quick Entry

Navigate directly to:

```text
/?autostart=1
```

This bypasses the sign-in landing screen into Local Studio (backed by IndexedDB). Even on the landing page, `window.RKN_AGENT` is already mounted and calling `createProject(...)` or `openProject(...)` enters the Studio automatically.

To inspect the live machine-readable manifest at any time:

```js
window.RKN_AGENT.describe();
window.RKN_AGENT.getState();
```

A concise discovery file is also served at `/llms.txt`.

## Coordinate System & Layers

- **Origin**: top-left `(0, 0)`
- **Axes**: `x` increases right (`0..width`), `y` increases down (`0..height`)
- **Layer order**: `layers[0]` is topmost visually; `layers[layers.length - 1]` is bottommost.
- **Brushes**: `pen`, `pencil`, `marker`, `calligraphy`, `airbrush`, `spray`
- **Shapes**: `line`, `rect`, `ellipse`, `triangle`, `star`, `arrow`
- **Symmetry modes**: `none`, `vertical`, `horizontal`, `quad`
- **Paper textures**: `paper`, `smooth`, `grid`, `dots`, `transparent`
- **Easing**: `linear`, `easeIn`, `easeOut`, `easeInOut`

## Complete API Overview

### 1. Projects & Workspace
- `listProjects()` — returns summaries of saved projects.
- `getState()` — returns current mode, tool, brush, symmetry, onion skin, layers, and frame summaries (`hasDrawing`, `hold`, `note`, `layersPresent`).
- `createProject({ name, width, height, fps, backgroundColor, paperTexture, initialFrames, category })`
- `openProject(idOrName)` / `deleteProject(idOrName)` / `exitToHome()`
- `updateProjectSettings(patch)` / `setFps(fps)` / `setPaper(texture, backgroundColor?)`
- `setOnionSkin(patch)` / `setSymmetry(mode)` / `setGrid(show)` / `setStudioMode('classic' | 'studio')`
- `setBrush(patch)` / `setTool(tool)` / `setPlayState(playing, loop?)`
- `undo()` / `redo()`

### 2. Layers
- `addLayer(name?)` / `selectLayer(idOrName)` / `renameLayer(idOrName, newName)`
- `duplicateLayer(idOrName?)` / `reorderLayer(fromIndex, toIndex)` / `deleteLayer(idOrName)`
- `setLayerProps(idOrName, { visible, locked, opacity, blendMode })`
- `mergeLayerDown(idOrName?)`

### 3. Frames
- `addFrame(afterIndex?, { copyPrevious, note, hold })`
- `selectFrame(index)` / `duplicateFrame(index?)` / `deleteFrame(index?)`
- `reorderFrame(fromIndex, toIndex)` / `setFrameMeta(index, { note, hold })`
- `getPlaybackOrder()` — expands hold multipliers into actual playback sequence.

### 4. Drawing Primitives
Every drawing method accepts optional `{ frameIndex, layerId, pushUndo }` so agents can paint on any frame/layer directly without flicker.
- `drawStroke(points, { brush, symmetry, smoothing, seed })` — polyline/freehand with per-point `pressure` (`0..1`).
- `drawCurve(controlPoints, { type: 'cubic' | 'quadratic', segments, brush, symmetry })`
- `drawPath(svgPathD, { color, fillColor, filled, stroke, strokeWidth, opacity, symmetry })` — full SVG `M/L/H/V/C/S/Q/T/Z` commands.
- `drawShape(shapeType, x1, y1, x2, y2, { color, fillColor, filled, strokeAndFill, strokeWidth, opacity, symmetry })`
- `drawPolygon(points, { color, fillColor, filled, closed, strokeWidth, opacity, symmetry })`
- `fill(x, y, { color, opacity, tolerance })` — exact flood fill.
- `drawText(text, x, y, { color, size, font, bold, italic, align, baseline, strokeColor, strokeWidth })`
- `erase(points, size?)`
- `drawImage(dataUrl, rect?)`
- `transformLayer({ dx, dy, scaleX, scaleY, rotateDeg, flipH, flipV, anchorX, anchorY, opacity })`
- `clearLayer(frameIndex?, layerId?)` / `clearFrame(frameIndex?)`
- `batch(commands[])` — executes many drawing/layer/frame ops inside **one atomic commit and one undo step**.

### 5. Frame-to-Frame Coordination & Continuity Suite
- `copyLayerBetweenFrames({ fromFrame, toFrame, layerId?, mode?: 'replace' | 'over' | 'under', offsetX?, offsetY?, scaleX?, scaleY?, rotateDeg?, opacity? })`
- `getLayerBounds(frameIndex?, layerId?, alphaThreshold?)` — tight bounding box `{ minX, minY, maxX, maxY, width, height, cx, cy, filledPixels, coverage }`.
- `getFrameContext(frameIndex?)` — structured continuity context for `previousFrame`, `currentFrame`, `nextFrame` (bounds & centroids per layer + `motionFromPrev`).
- `compareFrames(frameA, frameB, { layerId?, includeDiffImage?, scale? })` — exact `diffPixels`, `diffRatio`, `overlapRatio`, `deltaX`, `deltaY`, `distance`, plus optional color-coded `diffImageDataUrl` (red = A only, green = B only, blue = overlap).
- `createTweenFrames({ fromFrame, toFrame, count, layerId?, mode?: 'crossfade' | 'transform', ease?, fromTransform?, toTransform? })` — automatic in-between generation.
- `snapshotFrame(frameIndex?, { includeBackground, includeOnionSkin, scale, layerId })` — PNG data URL so vision agents can **see** exact alignment with previous/next onion skins.
- `generateContactSheet({ fromFrame?, toFrame?, columns?, includeBackground?, maxFrameWidth? })` — labeled PNG grid of the full animation arc.

### 6. Export
- `exportProjectJson()` / `importProjectJson(project)`
- `exportGif(maxWidth?)` -> `{ dataUrl, byteLength, mimeType }`
- `exportSpriteSheet(columns?, includeBackground?)` -> `{ dataUrl, width, height }`
- `download('gif' | 'png' | 'spritesheet' | 'json')`

## Minimal Example (Playwright)

```js
await page.goto('http://localhost:3000/?autostart=1');
await page.waitForFunction(() => Boolean(window.RKN_AGENT));

const report = await page.evaluate(async () => {
  const A = window.RKN_AGENT;
  A.createProject({
    name: 'Ball Bounce',
    width: 640,
    height: 360,
    fps: 12,
    paperTexture: 'paper',
    backgroundColor: '#FBFBFB',
    initialFrames: 4,
  });

  // Draw keyframes atomically with multiple brushes
  await A.batch([
    { op: 'setBrush', style: 'marker', color: '#3B82F6', size: 8, opacity: 0.7 },
    { op: 'stroke', frameIndex: 0, points: [{ x: 60, y: 310 }, { x: 580, y: 310 }] },
    { op: 'shape', frameIndex: 0, shapeType: 'ellipse', x1: 100, y1: 60, x2: 170, y2: 130, filled: true, fillColor: '#FF4B72', color: '#1E1E24', strokeWidth: 3, strokeAndFill: true },
    { op: 'shape', frameIndex: 1, shapeType: 'ellipse', x1: 185, y1: 150, x2: 250, y2: 230, filled: true, fillColor: '#FF4B72', color: '#1E1E24', strokeWidth: 3, strokeAndFill: true },
    { op: 'shape', frameIndex: 2, shapeType: 'ellipse', x1: 260, y1: 260, x2: 356, y2: 310, filled: true, fillColor: '#FF4B72', color: '#1E1E24', strokeWidth: 3, strokeAndFill: true },
    { op: 'shape', frameIndex: 3, shapeType: 'ellipse', x1: 370, y1: 140, x2: 435, y2: 215, filled: true, fillColor: '#FF4B72', color: '#1E1E24', strokeWidth: 3, strokeAndFill: true },
    { op: 'setFrameMeta', index: 0, note: 'Start pose', hold: 1 },
    { op: 'setFrameMeta', index: 2, note: 'Squash impact', hold: 2 },
  ]);

  const diff = await A.compareFrames(0, 2, { includeDiffImage: true });
  const sheet = await A.generateContactSheet({ columns: 4 });
  const gif = await A.exportGif(480);

  return { deltaX: diff.deltaX, deltaY: diff.deltaY, gifBytes: gif.byteLength, sheetW: sheet.width };
});
```

---

## دليل سريع للوكلاء (بالعربية)

1. افتح التطبيق عبر `/?autostart=1` للدخول المباشر للاستوديو المحلي.
2. استخدم `window.RKN_AGENT.describe()` لاستعراض كل الدوال والفرش والأشكال المتاحة.
3. أنشئ مشروعاً بـ `createProject(...)` ثم ارسم باستخدام `batch(...)` أو `drawStroke` / `drawCurve` / `drawPath` / `drawShape` / `fill` / `drawText` بجميع الفرش (`pen`, `pencil`, `marker`, `calligraphy`, `airbrush`, `spray`).
4. للتنسيق بين الفريم الأول والتالي، استخدم `getFrameContext(i)` و `copyLayerBetweenFrames(...)` و `compareFrames(a, b, { includeDiffImage: true })` و `snapshotFrame(i, { includeOnionSkin: true })` و `createTweenFrames(...)` و `generateContactSheet(...)`.
5. صدّر العمل النهائي عبر `exportGif()` أو `exportSpriteSheet()` أو `exportProjectJson()`.
