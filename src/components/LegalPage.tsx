import { format } from "@/lib/i18n/format";
import type { LegalSection } from "@/lib/i18n/messages/legal";

interface LegalPageProps {
  title: string;
  intro: string;
  sections: LegalSection[];
  vars: Record<string, string | number>;
}

export function LegalPage({ title, intro, sections, vars }: LegalPageProps) {
  const f = (text: string) => format(text, vars);

  return (
    <article className="mx-auto max-w-2xl space-y-10 pb-16">
      <header className="space-y-3 py-6 text-center sm:py-10">
        <h1 className="font-display text-xl uppercase tracking-widest text-ink sm:text-2xl">
          {title}
        </h1>
        <p className="text-sm text-muted">{f(intro)}</p>
      </header>

      {sections.map((section) => (
        <section key={section.heading} className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {f(section.heading)}
          </h2>
          {section.paragraphs?.map((p) => (
            <p key={p} className="text-sm leading-relaxed text-ink/90">
              {f(p)}
            </p>
          ))}
          {section.bullets && (
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink/90">
              {section.bullets.map((b) => (
                <li key={b}>{f(b)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  );
}
