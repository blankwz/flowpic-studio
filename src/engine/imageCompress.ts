/**
 * Compresses an uploaded or clipboard-pasted image File/Blob to a lightweight Data URL
 * (max 1280px on longest side) so localStorage persistence and HTML export stay fast and reliable.
 */
export async function compressImageFile(file: Blob, maxDim = 1280, quality = 0.85): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read failed')));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });

  // Skip compression for SVGs or tiny images (< 120 KB)
  if (file.type === 'image/svg+xml' || file.size < 120 * 1024) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      try {
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/webp', quality);
        const result = out.startsWith('data:image/webp') ? out : canvas.toDataURL('image/jpeg', quality);
        resolve(result);
      } catch {
        resolve(rawDataUrl);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
