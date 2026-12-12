// Shrinks images on the phone before upload (spec 013, ADR 0025; feedback form, ADR 0018).
// ES module. The pure parts (levels, size math, "use only if smaller") run in Node tests;
// `compressImage` and `shrinkToJpeg` need a browser (canvas).

/** Levels of the upload screen. `null` = Gốc, the file goes unchanged. */
export const LEVELS = {
  goc: null,
  vua: { side: 2000, quality: 0.8 },
  nho: { side: 1280, quality: 0.7 },
};

/** Only photos are compressed; GIF may be animated, video and every other type go unchanged. */
export function canCompressImage(mime) {
  return /^image\/(jpeg|png|webp)$/.test(mime);
}

/** Size after fitting the longest side into `side` px; never enlarges. */
export function resizeTo(width, height, side) {
  const k = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** The compressed result is used only when it is smaller than the original. */
export function pickSmaller(original, result) {
  return result && result.size < original.size ? result : original;
}

function load(file) {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => viaImg(file));
  }
  return viaImg(file);
}
function viaImg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(u); res(im); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error("decode")); };
    im.src = u;
  });
}
const toBlob = (canvas, quality) =>
  new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));

/**
 * Draws `file` (image) at most `side` px on the long side and returns a JPEG Blob.
 * `target` (bytes, optional): lowers quality in 0.1 steps down to `minQuality` until under it.
 */
export async function shrinkToJpeg(file, opts) {
  return (await shrinkToJpegSized(file, opts)).blob;
}

/** Same, and also the drawn size in px (the PDF writer needs it). */
export async function shrinkToJpegSized(file, { side, quality, minQuality = quality, target = 0 }) {
  const src = await load(file);
  const { width, height } = resizeTo(src.width, src.height, side);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; // PNG transparency
  g.fillRect(0, 0, width, height);
  g.drawImage(src, 0, 0, width, height);
  if (src.close) src.close();
  let q = quality;
  let blob = await toBlob(c, q);
  while (target && blob && blob.size > target && q > minQuality) {
    q = Math.max(minQuality, q - 0.1);
    blob = await toBlob(c, q);
  }
  return { blob, width, height };
}

/**
 * Upload screen: returns the File to send. Gốc, non-photos and results that are not smaller come
 * back as the original `file`.
 */
export async function compressImage(file, level) {
  const spec = LEVELS[level];
  if (!spec || !canCompressImage(file.type)) return file;
  let blob;
  try {
    blob = await shrinkToJpeg(file, spec);
  } catch (e) {
    return file; // cannot decode here: send the original rather than fail
  }
  const best = pickSmaller(file, blob);
  if (best === file) return file;
  return new File([best], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
}
