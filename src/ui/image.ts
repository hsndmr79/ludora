/** Resmi kucultup sikistirir (WebP, yoksa JPEG). Profil fotografi icin kare kirpma secenegi. */
export function compressImage(file: File, max = 256, quality = 0.8, square = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      let { width: w, height: h } = img;
      let sx = 0;
      let sy = 0;
      let sw = w;
      let sh = h;
      if (square) {
        const s = Math.min(w, h);
        sx = (w - s) / 2;
        sy = (h - s) / 2;
        sw = sh = s;
        w = h = Math.min(max, s);
      } else {
        const k = Math.min(1, max / Math.max(w, h));
        w = Math.round(w * k);
        h = Math.round(h * k);
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      URL.revokeObjectURL(url);
      let out = c.toDataURL('image/webp', quality);
      if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', quality);
      resolve(out);
    };
    img.onerror = reject;
    img.src = url;
  });
}
