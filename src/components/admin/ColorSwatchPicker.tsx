"use client";

import { useEffect, useId, useRef, useState } from "react";

import { extractDominantColor } from "@/lib/color-extract";
import type { Locale } from "@/lib/i18n/config";
import { normalizeHex } from "@/lib/product-colors";

export interface ClothingPaletteItem {
  name: { es: string; en: string };
  hex: string;
}

export const CLOTHING_PALETTE: ClothingPaletteItem[] = [
  { name: { es: "Negro", en: "Black" }, hex: "#000000" },
  { name: { es: "Blanco", en: "White" }, hex: "#FFFFFF" },
  { name: { es: "Crudo", en: "Off-white" }, hex: "#F5F2EB" },
  { name: { es: "Beige", en: "Beige" }, hex: "#E2D3B8" },
  { name: { es: "Camel", en: "Camel" }, hex: "#C19A6B" },
  { name: { es: "Café", en: "Brown" }, hex: "#5C3D2E" },
  { name: { es: "Gris", en: "Grey" }, hex: "#808080" },
  { name: { es: "Azul marino", en: "Navy" }, hex: "#1B2A4A" },
  { name: { es: "Azul", en: "Blue" }, hex: "#2563EB" },
  { name: { es: "Celeste", en: "Light blue" }, hex: "#7DD3FC" },
  { name: { es: "Verde oliva", en: "Olive green" }, hex: "#606C38" },
  { name: { es: "Verde", en: "Green" }, hex: "#15803D" },
  { name: { es: "Rojo", en: "Red" }, hex: "#DC2626" },
  { name: { es: "Vino", en: "Burgundy" }, hex: "#722F37" },
  { name: { es: "Rosa", en: "Pink" }, hex: "#F472B6" },
  { name: { es: "Amarillo mostaza", en: "Mustard yellow" }, hex: "#D97706" },
];

export interface ColorSwatchPickerProps {
  value: string;
  onChange: (hex: string) => void;
  sourceFile?: File | null;
  sourceUrl?: string | null;
  disabled?: boolean;
  id?: string;
  locale?: Locale;
  t?: {
    suggestedFromPhoto?: string;
    returnToSuggested?: string;
    customColor?: string;
    colorInputLabel?: string;
    hexInputLabel?: string;
    previewAria?: string;
    paletteTitle?: string;
  };
}

export function ColorSwatchPicker({
  value,
  onChange,
  sourceFile,
  sourceUrl,
  disabled = false,
  id,
  locale = "es",
  t,
}: ColorSwatchPickerProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const colorInputId = `${baseId}-native-color`;
  const textInputId = `${baseId}-hex-text`;

  const normValue = normalizeHex(value) ?? "#000000";
  const [textInput, setTextInput] = useState(normValue);
  const [suggestedColor, setSuggestedColor] = useState<string | null>(null);

  const hasManuallyChosenRef = useRef(false);

  // Sincronizar input de texto cuando cambie el valor externo
  useEffect(() => {
    setTextInput(normValue);
  }, [normValue]);

  // Extraer color dominante cuando cambie sourceFile o sourceUrl
  useEffect(() => {
    let isCurrent = true;
    let objectUrl: string | null = null;

    if (!sourceFile && !sourceUrl) {
      setSuggestedColor(null);
      return;
    }

    const imageSrc = sourceFile ? (objectUrl = URL.createObjectURL(sourceFile)) : sourceUrl;
    if (!imageSrc) return;

    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      if (!isCurrent) return;

      const maxDimension = 200;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (!width || !height) return;

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, width, height);
        const imgData = ctx.getImageData(0, 0, width, height);
        const dominant = extractDominantColor(imgData.data, width, height);

        if (isCurrent && dominant) {
          setSuggestedColor(dominant);
          // Si el usuario no ha escogido explícitamente un color, sugerir y predeterminar
          if (!hasManuallyChosenRef.current) {
            onChange(dominant);
          }
        }
      } catch (err) {
        console.error("No se pudo extraer el color dominante de la imagen:", err);
      }
    };

    img.src = imageSrc;

    return () => {
      isCurrent = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [sourceFile, sourceUrl, onChange]);

  const handleSelectHex = (hex: string, isManual = true) => {
    const normalized = normalizeHex(hex);
    if (normalized) {
      if (isManual) {
        hasManuallyChosenRef.current = true;
      }
      onChange(normalized);
      setTextInput(normalized);
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setTextInput(raw);
    const validHex = normalizeHex(raw);
    if (validHex) {
      hasManuallyChosenRef.current = true;
      onChange(validHex);
    }
  };

  const handleTextBlur = () => {
    const validHex = normalizeHex(textInput);
    if (validHex) {
      setTextInput(validHex);
    } else {
      setTextInput(normValue);
    }
  };

  const texts = {
    suggestedFromPhoto: t?.suggestedFromPhoto ?? (locale === "en" ? "Suggested from photo" : "Sugerido desde la foto"),
    returnToSuggested: t?.returnToSuggested ?? (locale === "en" ? "Return to suggestion" : "Volver a la sugerencia"),
    customColor: t?.customColor ?? (locale === "en" ? "Custom" : "Personalizado"),
    colorInputLabel: t?.colorInputLabel ?? (locale === "en" ? "Color picker" : "Selector visual de color"),
    hexInputLabel: t?.hexInputLabel ?? (locale === "en" ? "HEX code" : "Código HEX"),
    previewAria: t?.previewAria ?? (locale === "en" ? `Selected color ${normValue}` : `Color seleccionado ${normValue}`),
    paletteTitle: t?.paletteTitle ?? (locale === "en" ? "Common clothing colors" : "Colores comunes de ropa"),
  };

  return (
    <div className="space-y-3">
      {/* Selector principal: círculo actual, input color y texto hex */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Círculo grande con el color actual */}
        <div
          role="img"
          aria-label={texts.previewAria}
          className="h-11 w-11 shrink-0 rounded-full border-2 border-line shadow-xs transition-colors"
          style={{ backgroundColor: normValue }}
        />

        {/* Botón e input type="color" nativo */}
        <div className="relative">
          <label htmlFor={colorInputId} className="sr-only">
            {texts.colorInputLabel}
          </label>
          <input
            type="color"
            id={colorInputId}
            value={normValue}
            disabled={disabled}
            onChange={(e) => handleSelectHex(e.target.value)}
            className="h-10 w-10 cursor-pointer rounded-md border border-line bg-white p-1 hover:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-50"
            title={texts.colorInputLabel}
          />
        </div>

        {/* Input de texto HEX */}
        <div className="w-28">
          <label htmlFor={textInputId} className="sr-only">
            {texts.hexInputLabel}
          </label>
          <div className="relative">
            <input
              type="text"
              id={textInputId}
              value={textInput}
              disabled={disabled}
              maxLength={7}
              placeholder="#000000"
              onChange={handleTextChange}
              onBlur={handleTextBlur}
              className="w-full min-h-[40px] rounded-md border border-line bg-white px-2.5 py-1.5 font-mono text-xs uppercase text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
        </div>
      </div>

      {/* Sugerencia de color extraída de la foto */}
      {suggestedColor && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">{texts.suggestedFromPhoto}:</span>
          <span
            className="inline-block h-4 w-4 rounded-full border border-line"
            style={{ backgroundColor: suggestedColor }}
            aria-hidden="true"
          />
          <span className="font-mono text-muted">{suggestedColor}</span>
          {normValue !== suggestedColor && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSelectHex(suggestedColor, false)}
              className="ml-1 inline-flex items-center text-xs font-semibold text-brand hover:underline cursor-pointer"
            >
              ({texts.returnToSuggested})
            </button>
          )}
        </div>
      )}

      {/* Paleta de ~16 colores comunes de ropa */}
      <div className="space-y-1.5 pt-1">
        <span className="block text-[11px] font-medium text-muted">
          {texts.paletteTitle}
        </span>
        <div
          role="group"
          aria-label={texts.paletteTitle}
          className="flex flex-wrap items-center gap-2"
        >
          {CLOTHING_PALETTE.map((item) => {
            const isSelected = normValue.toLowerCase() === item.hex.toLowerCase();
            const colorName = item.name[locale] ?? item.name.es;
            return (
              <button
                key={item.hex}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectHex(item.hex)}
                aria-label={colorName}
                title={`${colorName} (${item.hex})`}
                className={`h-7 w-7 rounded-full border transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                  isSelected
                    ? "border-brand ring-2 ring-brand ring-offset-1 scale-105"
                    : "border-line"
                }`}
                style={{ backgroundColor: item.hex }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
