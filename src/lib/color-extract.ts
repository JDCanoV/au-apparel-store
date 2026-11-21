/**
 * Extrae el color dominante de una imagen a partir de sus píxeles en formato RGBA.
 * Función pura, sin dependencias del DOM ni APIs de navegador.
 */

function toHex(n: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(n)));
  return clamped.toString(16).padStart(2, "0").toUpperCase();
}

export function extractDominantColor(
  pixels: Uint8ClampedArray | number[],
  width: number,
  height: number,
): string {
  if (!pixels || width <= 0 || height <= 0) {
    return "#000000";
  }

  // Usar solo el 60% central de la imagen (de 20% a 80% en ambos ejes)
  let xStart = Math.floor(width * 0.2);
  let xEnd = Math.floor(width * 0.8);
  let yStart = Math.floor(height * 0.2);
  let yEnd = Math.floor(height * 0.8);

  if (xEnd <= xStart) {
    xStart = 0;
    xEnd = width;
  }
  if (yEnd <= yStart) {
    yStart = 0;
    yEnd = height;
  }

  interface Bucket {
    count: number;
    sumR: number;
    sumG: number;
    sumB: number;
  }

  const buckets = new Map<number, Bucket>();

  let centerCount = 0;
  let centerSumR = 0;
  let centerSumG = 0;
  let centerSumB = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const idx = (y * width + x) * 4;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      const a = pixels[idx + 3];

      // Ignora píxeles transparentes
      if (a < 128) {
        continue;
      }

      // Acumulador para el fallback de todo el centro
      centerCount++;
      centerSumR += r;
      centerSumG += g;
      centerSumB += b;

      // Calcular luminosidad y saturación en HSL para detectar fondo
      const rNorm = r / 255;
      const gNorm = g / 255;
      const bNorm = b / 255;

      const max = Math.max(rNorm, gNorm, bNorm);
      const min = Math.min(rNorm, gNorm, bNorm);
      const l = (max + min) / 2;
      const d = max - min;
      const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

      // Ignora píxeles de fondo: muy claros y poco saturados, o muy oscuros y poco saturados
      const isVeryLightBg = l >= 0.8 && s <= 0.25;
      const isVeryDarkBg = l <= 0.15 && s <= 0.25;

      if (isVeryLightBg || isVeryDarkBg) {
        continue;
      }

      // Cuantiza a 4 bits por canal (0..15)
      const rBin = r >> 4;
      const gBin = g >> 4;
      const bBin = b >> 4;
      const key = (rBin << 8) | (gBin << 4) | bBin;

      const bucket = buckets.get(key);
      if (bucket) {
        bucket.count++;
        bucket.sumR += r;
        bucket.sumG += g;
        bucket.sumB += b;
      } else {
        buckets.set(key, { count: 1, sumR: r, sumG: g, sumB: b });
      }
    }
  }

  // Toma el grupo más frecuente
  let maxCount = 0;
  let dominantBucket: Bucket | null = null;

  for (const bucket of buckets.values()) {
    if (bucket.count > maxCount) {
      maxCount = bucket.count;
      dominantBucket = bucket;
    }
  }

  if (dominantBucket && dominantBucket.count > 0) {
    const avgR = dominantBucket.sumR / dominantBucket.count;
    const avgG = dominantBucket.sumG / dominantBucket.count;
    const avgB = dominantBucket.sumB / dominantBucket.count;
    return `#${toHex(avgR)}${toHex(avgG)}${toHex(avgB)}`;
  }

  // Si no queda nada (por ejemplo imagen de un solo color claro/oscuro o solo fondo), promedia todo el centro
  if (centerCount > 0) {
    const avgR = centerSumR / centerCount;
    const avgG = centerSumG / centerCount;
    const avgB = centerSumB / centerCount;
    return `#${toHex(avgR)}${toHex(avgG)}${toHex(avgB)}`;
  }

  return "#000000";
}
