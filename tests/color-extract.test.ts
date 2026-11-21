import { describe, expect, it } from "vitest";
import { extractDominantColor } from "../src/lib/color-extract";

function createSyntheticImage(
  width: number,
  height: number,
  fillColor: [number, number, number, number],
  garmentArea?: {
    x: number;
    y: number;
    w: number;
    h: number;
    color: [number, number, number, number];
  },
): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = fillColor[0];
    pixels[i * 4 + 1] = fillColor[1];
    pixels[i * 4 + 2] = fillColor[2];
    pixels[i * 4 + 3] = fillColor[3];
  }

  if (garmentArea) {
    const { x, y, w, h, color } = garmentArea;
    for (let row = y; row < y + h && row < height; row++) {
      for (let col = x; col < x + w && col < width; col++) {
        const idx = (row * width + col) * 4;
        pixels[idx] = color[0];
        pixels[idx + 1] = color[1];
        pixels[idx + 2] = color[2];
        pixels[idx + 3] = color[3];
      }
    }
  }

  return pixels;
}

describe("extractDominantColor", () => {
  it("extrae color rojo de prenda roja sobre fondo blanco", () => {
    // 100x100: fondo blanco (255, 255, 255, 255), prenda roja en el centro (x:30..70, y:30..70)
    const red: [number, number, number, number] = [220, 20, 30, 255];
    const white: [number, number, number, number] = [255, 255, 255, 255];
    const pixels = createSyntheticImage(100, 100, white, {
      x: 30,
      y: 30,
      w: 40,
      h: 40,
      color: red,
    });

    const dominant = extractDominantColor(pixels, 100, 100);
    expect(dominant).toBe("#DC141E");
  });

  it("extrae color azul marino de prenda sobre fondo gris claro", () => {
    // Fondo gris claro (225, 225, 225, 255), prenda azul marino (27, 42, 74, 255)
    const navy: [number, number, number, number] = [27, 42, 74, 255];
    const lightGray: [number, number, number, number] = [225, 225, 225, 255];
    const pixels = createSyntheticImage(100, 100, lightGray, {
      x: 30,
      y: 30,
      w: 40,
      h: 40,
      color: navy,
    });

    const dominant = extractDominantColor(pixels, 100, 100);
    expect(dominant).toBe("#1B2A4A");
  });

  it("extrae correctamente el color de una imagen de un solo color", () => {
    // Imagen verde oliva uniforme (85, 107, 47, 255) -> #556B2F
    const olive: [number, number, number, number] = [85, 107, 47, 255];
    const pixels = createSyntheticImage(50, 50, olive);

    const dominant = extractDominantColor(pixels, 50, 50);
    expect(dominant).toBe("#556B2F");
  });

  it("promedia el centro si todo el contenido es clasificado como fondo blanco", () => {
    // Todo blanco (255, 255, 255)
    const pixels = createSyntheticImage(40, 40, [255, 255, 255, 255]);
    const dominant = extractDominantColor(pixels, 40, 40);
    expect(dominant).toBe("#FFFFFF");
  });

  it("promedia el centro si todo el contenido es clasificado como fondo negro", () => {
    // Todo negro (0, 0, 0)
    const pixels = createSyntheticImage(40, 40, [0, 0, 0, 255]);
    const dominant = extractDominantColor(pixels, 40, 40);
    expect(dominant).toBe("#000000");
  });

  it("ignora pixeles transparentes", () => {
    // Centro con píxeles transparentes y prenda violeta (138, 43, 226)
    const violet: [number, number, number, number] = [138, 43, 226, 255];
    const transparent: [number, number, number, number] = [0, 0, 0, 0];
    const pixels = createSyntheticImage(50, 50, transparent, {
      x: 20,
      y: 20,
      w: 15,
      h: 15,
      color: violet,
    });

    const dominant = extractDominantColor(pixels, 50, 50);
    expect(dominant).toBe("#8A2BE2");
  });
});
