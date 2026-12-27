import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFps,
  computeOnionFrameIndices,
  computeSpriteSheetLayout,
  expandFramesWithHold,
  formatDuration,
  formatTimecode,
  getNextFrameIndex,
  toArabicDigits,
} from './timecode';
import {
  addFrameAfter,
  addLayer,
  clearAllLayersInFrame,
  clearLayerFrame,
  createProject,
  deleteFrameAt,
  deleteLayer,
  duplicateFrameAt,
  duplicateLayer,
  filterProjects,
  renameLayer,
  reorderFrame,
  reorderLayer,
  setFrameHold,
  setFrameNote,
  setLayerFrameData,
  toggleLayerVisibility,
  updateProjectMeta,
  validateNewProject,
} from './projectOps';
import { floodFillPixels, hexToRgba, rgbaToHex } from './floodFill';
import { encodeAnimatedGif } from './gifEncoder';
import {
  getMirroredPoints,
  parseSvgPathToSubpaths,
  sampleCubicBezier,
  sampleQuadraticBezier,
} from './drawingEngine';
import {
  compareRgbaBuffers,
  computeLayerBounds,
  interpolateTransform,
  sampleEasing,
} from './frameAnalysis';

test('timecode and Arabic digit formatting', () => {
  assert.equal(formatTimecode(0, 12), '00:00.00');
  assert.equal(formatTimecode(6, 12), '00:00.06');
  assert.equal(formatTimecode(12, 12), '00:01.00');
  assert.equal(formatTimecode(75, 12), '00:06.03');
  assert.equal(formatDuration(12, 12), '0:01');
  assert.equal(formatDuration(240, 24), '0:10');
  assert.equal(toArabicDigits(12), '١٢');
  assert.equal(clampFps(0), 1);
  assert.equal(clampFps(120), 60);
  assert.equal(clampFps(12.4), 12);
});

test('hold frames and playback stepping', () => {
  const expanded = expandFramesWithHold([
    { id: 'a', hold: 2 },
    { id: 'b', hold: 1 },
    { id: 'c', hold: 3 },
  ]);
  assert.deepEqual(expanded, [0, 0, 1, 2, 2, 2]);
  assert.deepEqual(getNextFrameIndex(0, 3, true), { nextIndex: 1, stopped: false });
  assert.deepEqual(getNextFrameIndex(2, 3, true), { nextIndex: 0, stopped: false });
  assert.deepEqual(getNextFrameIndex(2, 3, false), { nextIndex: 2, stopped: true });
});

test('onion skin indices compute valid bounds and falloff', () => {
  const entries = computeOnionFrameIndices(2, 5, 2, 1, 0.4, 0.25);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].index, 0);
  assert.equal(entries[0].kind, 'before');
  assert.equal(entries[1].index, 1);
  assert.equal(entries[2].index, 3);
  assert.equal(entries[2].kind, 'after');
  assert.ok(entries[1].opacity > entries[0].opacity);
});

test('sprite sheet layout calculates grid accurately', () => {
  const layout = computeSpriteSheetLayout(5, 100, 50, 3);
  assert.equal(layout.columns, 3);
  assert.equal(layout.rows, 2);
  assert.equal(layout.width, 300);
  assert.equal(layout.height, 100);
  assert.deepEqual(layout.positions[4], { x: 100, y: 50, index: 4 });
});

test('project validation rejects invalid inputs', () => {
  assert.equal(validateNewProject({
    name: '   ',
    width: 960,
    height: 540,
    fps: 12,
    backgroundColor: '#fff',
    paperTexture: 'paper',
  }).valid, false);
  assert.equal(validateNewProject({
    name: 'مشروع جديد',
    width: 960,
    height: 540,
    fps: 12,
    backgroundColor: '#fff',
    paperTexture: 'paper',
  }).valid, true);
  assert.equal(validateNewProject({
    name: 'Test',
    width: 50,
    height: 540,
    fps: 12,
    backgroundColor: '#fff',
    paperTexture: 'paper',
  }).valid, false);
});

test('project frame and layer immutable operations', () => {
  let proj = createProject({
    name: 'تحريك تجريبي',
    width: 960,
    height: 540,
    fps: 12,
    backgroundColor: '#FFFFFF',
    paperTexture: 'paper',
    initialFrames: 2,
  });
  assert.equal(proj.frames.length, 2);
  assert.equal(proj.layers.length, 2);

  const inkId = proj.activeLayerId;
  proj = setLayerFrameData(proj, 0, inkId, 'data:image/png;base64,AAA');
  assert.equal(proj.frames[0].layers[inkId], 'data:image/png;base64,AAA');

  proj = duplicateFrameAt(proj, 0);
  assert.equal(proj.frames.length, 3);
  assert.equal(proj.frames[1].layers[inkId], 'data:image/png;base64,AAA');
  assert.equal(proj.activeFrameIndex, 1);

  proj = addFrameAfter(proj, 1);
  assert.equal(proj.frames.length, 4);
  assert.equal(proj.activeFrameIndex, 2);

  proj = reorderFrame(proj, 0, 2);
  assert.equal(proj.frames[2].layers[inkId], 'data:image/png;base64,AAA');

  proj = clearLayerFrame(proj, 2, inkId);
  assert.equal(proj.frames[2].layers[inkId], undefined);

  proj = deleteFrameAt(proj, 3);
  assert.equal(proj.frames.length, 3);

  proj = addLayer(proj, 'خلفية');
  assert.equal(proj.layers.length, 3);
  const bgId = proj.activeLayerId;
  proj = toggleLayerVisibility(proj, bgId);
  assert.equal(proj.layers.find((l) => l.id === bgId)?.visible, false);

  proj = reorderLayer(proj, 2, 0);
  assert.equal(proj.layers[0].id, bgId);

  proj = deleteLayer(proj, bgId);
  assert.equal(proj.layers.length, 2);

  assert.equal(filterProjects([proj], 'تجريبي').length, 1);
  assert.equal(filterProjects([proj], 'غير موجود').length, 0);
});

test('flood fill replaces contiguous target region within tolerance', () => {
  const width = 4;
  const height = 4;
  // White canvas with a vertical black barrier at x=2
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const off = (y * width + x) * 4;
      const isBarrier = x === 2;
      data[off] = isBarrier ? 0 : 255;
      data[off + 1] = isBarrier ? 0 : 255;
      data[off + 2] = isBarrier ? 0 : 255;
      data[off + 3] = 255;
    }
  }
  const coral = hexToRgba('#FF4B72', 255);
  assert.equal(rgbaToHex(coral.r, coral.g, coral.b), '#FF4B72');

  const count = floodFillPixels(data, width, height, 0, 0, coral, 10);
  assert.equal(count, 8); // Left side (x=0,1; y=0..3)
  assert.equal(data[0], coral.r);
  assert.equal(data[(0 * width + 3) * 4], 255); // Right side untouched
});

test('pure TS GIF encoder outputs valid GIF89a header and trailer', () => {
  const w = 4;
  const h = 4;
  const f1 = new Uint8ClampedArray(w * h * 4).fill(255);
  const f2 = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    f2[i * 4] = 255;
    f2[i * 4 + 1] = 75;
    f2[i * 4 + 2] = 114;
    f2[i * 4 + 3] = 255;
  }
  const bytes = encodeAnimatedGif(w, h, [
    { rgba: f1, delayCs: 8 },
    { rgba: f2, delayCs: 8 },
  ]);
  const header = String.fromCharCode(...bytes.slice(0, 6));
  assert.equal(header, 'GIF89a');
  assert.equal(bytes[bytes.length - 1], 0x3b);
  assert.ok(bytes.length > 800);
});

test('extended layer duplication, rename, hold duration, notes, and metadata updates', () => {
  let proj = createProject({
    name: 'مشهد متكامل',
    width: 960,
    height: 540,
    fps: 12,
    backgroundColor: '#FFFFFF',
    paperTexture: 'paper',
    initialFrames: 2,
  });

  const inkId = proj.activeLayerId;
  proj = setLayerFrameData(proj, 0, inkId, 'data:image/png;base64,BBB');
  proj = duplicateLayer(proj, inkId);
  assert.equal(proj.layers.length, 3);
  const dupId = proj.activeLayerId;
  assert.notEqual(dupId, inkId);
  assert.equal(proj.frames[0].layers[dupId], 'data:image/png;base64,BBB');

  proj = renameLayer(proj, dupId, 'تظليل نهائي');
  assert.equal(proj.layers.find((l) => l.id === dupId)?.name, 'تظليل نهائي');

  proj = setFrameHold(proj, 0, 3);
  assert.equal(proj.frames[0].hold, 3);
  proj = setFrameHold(proj, 0, 99);
  assert.equal(proj.frames[0].hold, 24);

  proj = setFrameNote(proj, 0, 'بداية المشهد الأول');
  assert.equal(proj.frames[0].note, 'بداية المشهد الأول');

  proj = updateProjectMeta(proj, { name: 'المشهد المحدث', fps: 24, paperTexture: 'grid' });
  assert.equal(proj.name, 'المشهد المحدث');
  assert.equal(proj.fps, 24);
  assert.equal(proj.paperTexture, 'grid');

  proj = clearAllLayersInFrame(proj, 0);
  assert.deepEqual(proj.frames[0].layers, {});
});

test('drawingEngine symmetry mirroring, bezier sampling, and SVG path parser', () => {
  const quad = getMirroredPoints({ x: 100, y: 50, pressure: 0.7 }, 960, 540, 'quad');
  assert.equal(quad.length, 4);
  assert.deepEqual(quad[1], { x: 860, y: 50, pressure: 0.7 });
  assert.deepEqual(quad[2], { x: 100, y: 490, pressure: 0.7 });
  assert.deepEqual(quad[3], { x: 860, y: 490, pressure: 0.7 });

  const cubic = sampleCubicBezier({ x: 0, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 100 }, { x: 150, y: 0 }, 10);
  assert.equal(cubic.length, 11);
  assert.deepEqual({ x: cubic[0].x, y: cubic[0].y }, { x: 0, y: 0 });
  assert.deepEqual({ x: cubic[10].x, y: cubic[10].y }, { x: 150, y: 0 });

  const qCurve = sampleQuadraticBezier({ x: 0, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 0 }, 8);
  assert.equal(qCurve.length, 9);
  assert.equal(qCurve[4].y, 50);

  const subpaths = parseSvgPathToSubpaths('M 10 20 L 60 20 v 30 h -20 C 40 80, 10 80, 10 50 Z');
  assert.equal(subpaths.length, 1);
  assert.equal(subpaths[0].closed, true);
  assert.ok(subpaths[0].points.length > 15);
  assert.equal(subpaths[0].points[0].x, 10);
  assert.equal(subpaths[0].points[0].y, 20);
});

test('frameAnalysis computes tight bounds, frame diff displacement, and tween easing', () => {
  const w = 10;
  const h = 10;
  const a = new Uint8ClampedArray(w * h * 4);
  const b = new Uint8ClampedArray(w * h * 4);

  const paintRect = (buf: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = (y * w + x) * 4;
        buf[o] = 255;
        buf[o + 1] = 75;
        buf[o + 2] = 114;
        buf[o + 3] = 255;
      }
    }
  };

  paintRect(a, 1, 2, 2, 3); // 2x2 block, cx=1.5, cy=2.5
  paintRect(b, 2, 2, 3, 3); // shifted right by 1px, overlaps at x=2 (2 pixels overlap, 6 union)

  const boundsA = computeLayerBounds(a, w, h);
  assert.equal(boundsA.empty, false);
  assert.equal(boundsA.minX, 1);
  assert.equal(boundsA.maxX, 2);
  assert.equal(boundsA.cx, 1.5);
  assert.equal(boundsA.cy, 2.5);
  assert.equal(boundsA.filledPixels, 4);

  const cmp = compareRgbaBuffers(a, b, w, h);
  assert.equal(cmp.deltaX, 1);
  assert.equal(cmp.deltaY, 0);
  assert.equal(cmp.overlapPixels, 2);
  assert.equal(cmp.unionPixels, 6);
  assert.equal(cmp.distance, 1);

  assert.equal(sampleEasing(0, 'easeInOut'), 0);
  assert.equal(sampleEasing(0.5, 'easeInOut'), 0.5);
  assert.equal(sampleEasing(1, 'easeInOut'), 1);

  const mid = interpolateTransform({ dx: 0, scaleX: 1, opacity: 0 }, { dx: 100, scaleX: 1.5, opacity: 1 }, 0.5, 'linear');
  assert.equal(mid.dx, 50);
  assert.equal(mid.scaleX, 1.25);
  assert.equal(mid.opacity, 0.5);
});
