// Draws pieces of the map away from the page, so that dragging the map never waits for drawing. The page asks
// for a picture of the land round where it is looking ({ id, seq, kind, setup, v, s, W, H, px, tone, seenPx, tall },
// see miniMap in app.js); this paints it with the same code the page uses and hands it back as a bitmap.
import { scene, draw } from "./map-draw.js";

const scenes = new Map();   // the last few maps' shapes, by the map's id: a new card is a new map
self.onmessage = ({ data: m }) => {
  let sc = scenes.get(m.id);
  if (!sc) { scenes.set(m.id, sc = scene(m.setup)); if (scenes.size > 3) scenes.delete(scenes.keys().next().value); }
  const canvas = new OffscreenCanvas(m.W, m.H);
  // Painted by the processor, not the graphics card (which is what willReadFrequently asks for): the card is
  // the page's, for laying sheets down, and a sheet painted on it now and then held a frame of the drag up
  // (measured 1 Jan 2027: no frame late in 1,440 this way, 13 the other).
  draw(canvas.getContext("2d", { willReadFrequently: true }), sc, m);
  const bitmap = canvas.transferToImageBitmap();
  self.postMessage({ id: m.id, seq: m.seq, kind: m.kind, bitmap, x: m.v.x, y: m.v.y, s: m.s, W: m.W, H: m.H }, [bitmap]);
};
