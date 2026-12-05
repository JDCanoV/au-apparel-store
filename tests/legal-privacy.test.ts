import { describe, expect, it } from "vitest";

import { privacyMessages } from "../src/lib/i18n/messages/legal-privacy";
import type { LegalSection } from "../src/lib/i18n/messages/legal";

function collectPolicyStrings(policy: {
  metaTitle: string;
  title: string;
  intro: string;
  sections: LegalSection[];
}): string[] {
  const strings = [policy.metaTitle, policy.title, policy.intro];
  for (const section of policy.sections) {
    strings.push(section.heading);
    if (section.paragraphs) strings.push(...section.paragraphs);
    if (section.bullets) strings.push(...section.bullets);
  }
  return strings;
}

describe("privacyMessages", () => {
  it("states Malaysia, Singapore, Hostinger and Supabase in section 7 (EN)", () => {
    const section7 = privacyMessages.en.sections.find((s) => s.heading.startsWith("7."));
    expect(section7).toBeDefined();
    const text = (section7!.paragraphs ?? []).join(" ");
    expect(text).toContain("Malaysia");
    expect(text).toContain("Singapore");
    expect(text).toContain("Hostinger");
    expect(text).toContain("Supabase");
  });

  it("states Malasia, Singapur, Hostinger and Supabase in section 7 (ES)", () => {
    const section7 = privacyMessages.es.sections.find((s) => s.heading.startsWith("7."));
    expect(section7).toBeDefined();
    const text = (section7!.paragraphs ?? []).join(" ");
    expect(text).toContain("Malasia");
    expect(text).toContain("Singapur");
    expect(text).toContain("Hostinger");
    expect(text).toContain("Supabase");
  });

  it("does not mention Sydney, Sídney or Vercel anywhere in EN or ES policy", () => {
    for (const locale of ["en", "es"] as const) {
      for (const text of collectPolicyStrings(privacyMessages[locale])) {
        expect(text).not.toMatch(/s[ií]dney/i);
        expect(text).not.toMatch(/sydney/i);
        expect(text).not.toMatch(/vercel/i);
      }
    }
  });
});
