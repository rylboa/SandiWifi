import jsQR from 'jsqr';

function decodeCanvas(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data ?? null;
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar.'));
      el.src = objectUrl;
    });

    const maxDims = [1200, 1800, 720];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    for (const maxDim of maxDims) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const direct = decodeCanvas(canvas);
      if (direct) return direct;
    }

    // Fallback pass: crop center region (common for full-screen Android Wi-Fi QR screenshots)
    const cropSize = Math.min(img.naturalWidth, img.naturalHeight) * 0.72;
    const sx = (img.naturalWidth - cropSize) / 2;
    const sy = (img.naturalHeight - cropSize) / 2;
    const target = Math.min(1000, Math.round(cropSize));
    canvas.width = target;
    canvas.height = target;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, target, target);
    ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, target, target);

    return decodeCanvas(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
