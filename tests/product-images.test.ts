import { describe, expect, it } from "vitest";

import {
  buildImagePath,
  MAX_IMAGE_SIZE_BYTES,
  publicImageUrl,
  validateImageFile,
} from "../src/lib/product-images";

describe("validateImageFile", () => {
  it("acepta tipos de imagen válidos dentro del límite de 5 MB", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateImageFile({ type: "image/png", size: 2 * 1024 * 1024 })).toBeNull();
    expect(validateImageFile({ type: "image/webp", size: MAX_IMAGE_SIZE_BYTES })).toBeNull();
  });

  it("rechaza tipos MIME no permitidos", () => {
    expect(validateImageFile({ type: "text/plain", size: 500 })).toBeTruthy();
    expect(validateImageFile({ type: "image/gif", size: 1024 })).toBeTruthy();
    expect(validateImageFile({ type: "image/svg+xml", size: 1024 })).toBeTruthy();
    expect(validateImageFile({ type: "application/pdf", size: 1024 })).toBeTruthy();
    expect(validateImageFile({ type: "", size: 1024 })).toBeTruthy();
  });

  it("rechaza archivos que superen los 5 MB", () => {
    const error = validateImageFile({
      type: "image/png",
      size: MAX_IMAGE_SIZE_BYTES + 1,
    });
    expect(error).toBe("SIZE_EXCEEDED");
  });

  it("rechaza archivos vacíos", () => {
    const error = validateImageFile({
      type: "image/png",
      size: 0,
    });
    expect(error).toBeTruthy();
  });
});

describe("buildImagePath", () => {
  const productId = "c9d25f16-3f10-4f70-abe5-2b826944d32a";

  it("genera la ruta con extensión jpg para image/jpeg", () => {
    const path = buildImagePath(productId, "image/jpeg", "fixed-uuid-123");
    expect(path).toBe(`${productId}/fixed-uuid-123.jpg`);
  });

  it("genera la ruta con extensión png para image/png", () => {
    const path = buildImagePath(productId, "image/png", "fixed-uuid-456");
    expect(path).toBe(`${productId}/fixed-uuid-456.png`);
  });

  it("genera la ruta con extensión webp para image/webp", () => {
    const path = buildImagePath(productId, "image/webp", "fixed-uuid-789");
    expect(path).toBe(`${productId}/fixed-uuid-789.webp`);
  });

  it("genera un UUID válido por defecto si no se especifica", () => {
    const path = buildImagePath(productId, "image/png");
    const regex = new RegExp(`^${productId}/[0-9a-f-]{36}\\.png$`);
    expect(regex.test(path)).toBe(true);
  });

  it("lanza un error para tipos MIME desconocidos", () => {
    expect(() => buildImagePath(productId, "image/gif")).toThrow();
  });
});

describe("publicImageUrl", () => {
  const storagePath = "c9d25f16-3f10-4f70-abe5-2b826944d32a/test.png";

  it("construye la URL pública a partir del baseUrl", () => {
    const url = publicImageUrl(storagePath, "http://127.0.0.1:55321");
    expect(url).toBe(
      `http://127.0.0.1:55321/storage/v1/object/public/product-images/${storagePath}`,
    );
  });

  it("normaliza barras diagonales al final de baseUrl y al inicio de storagePath", () => {
    const url = publicImageUrl(`/${storagePath}`, "http://127.0.0.1:55321/");
    expect(url).toBe(
      `http://127.0.0.1:55321/storage/v1/object/public/product-images/${storagePath}`,
    );
  });

  it("utiliza NEXT_PUBLIC_SUPABASE_URL del entorno por defecto", () => {
    const originalEnv = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://my-project.supabase.co";
    try {
      const url = publicImageUrl(storagePath);
      expect(url).toBe(
        `https://my-project.supabase.co/storage/v1/object/public/product-images/${storagePath}`,
      );
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalEnv;
    }
  });
});
