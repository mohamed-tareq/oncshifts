export interface CompressedPhotoResult {
  blob: Blob;
  thumbBlob: Blob;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  originalBytes: number;
}

function loadImageFromFile(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode compressed image'));
      },
      mimeType,
      quality
    );
  });
}

function drawScaled(img: HTMLImageElement, maxEdge: number): HTMLCanvasElement {
  const ratio = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
  }
  return canvas;
}

/**
 * Compresses photographed paper labs/imaging right on the doctor's phone.
 * Target: ~150-250 KB crisp JPEG (readable small lab numbers, fast on 3G/4G,
 * stretches 1 GB Supabase Free storage to ~4,000-6,500 photos).
 */
export async function compressReportPhoto(file: File | Blob): Promise<CompressedPhotoResult> {
  const img = await loadImageFromFile(file);
  // JPEG is universally crisp for photographed lab papers & supported everywhere (iOS/Android/PDF/OCR).
  const mimeType = 'image/jpeg';

  // Full readable image (~1600px max edge)
  const mainCanvas = drawScaled(img, 1600);
  let blob = await canvasToBlob(mainCanvas, mimeType, 0.74);

  // If still > 380 KB (busy paper texture), gently step down quality once
  if (blob.size > 380 * 1024) {
    blob = await canvasToBlob(mainCanvas, mimeType, 0.58);
  }

  // Tiny thumbnail for instant offline timeline grid (~15-25 KB)
  const thumbCanvas = drawScaled(img, 320);
  const thumbBlob = await canvasToBlob(thumbCanvas, mimeType, 0.6);

  return {
    blob,
    thumbBlob,
    mimeType,
    sizeBytes: blob.size,
    width: mainCanvas.width,
    height: mainCanvas.height,
    originalBytes: file.size,
  };
}
