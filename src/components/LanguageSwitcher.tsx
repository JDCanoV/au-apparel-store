import { setLocaleAction } from "@/actions/locale";
import type { Locale } from "@/lib/i18n/config";

interface LanguageSwitcherProps {
  currentLocale: Locale;
}

export function LanguageSwitcher({ currentLocale }: LanguageSwitcherProps) {
  const isEn = currentLocale === "en";
  const isEs = currentLocale === "es";

  return (
    <form action={setLocaleAction} className="inline-flex items-center gap-1 text-xs">
      <button
        type="submit"
        name="locale"
        value="en"
        aria-pressed={isEn}
        aria-label="Switch to English"
        className={`px-1.5 py-0.5 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer ${
          isEn
            ? "font-semibold text-brand underline underline-offset-4"
            : "text-muted hover:text-ink font-normal"
        }`}
      >
        EN
      </button>
      <span className="text-line select-none text-[11px]" aria-hidden="true">
        /
      </span>
      <button
        type="submit"
        name="locale"
        value="es"
        aria-pressed={isEs}
        aria-label="Cambiar a Español"
        className={`px-1.5 py-0.5 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer ${
          isEs
            ? "font-semibold text-brand underline underline-offset-4"
            : "text-muted hover:text-ink font-normal"
        }`}
      >
        ES
      </button>
    </form>
  );
}
