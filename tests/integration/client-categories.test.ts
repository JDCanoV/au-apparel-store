import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/0009_client_categories.sql",
);

const EXPECTED_CATEGORIES = [
  { position: 0, slug: "new-arrivals", name: "New Arrivals", name_es: "Lo nuevo" },
  { position: 1, slug: "bodys", name: "Bodysuits", name_es: "Bodys" },
  { position: 2, slug: "tops-blouses", name: "Blouses", name_es: "Blusas" },
  { position: 3, slug: "corsets", name: "Corsets", name_es: "Corset" },
  { position: 4, slug: "skirts-shorts", name: "Skirts & Shorts", name_es: "Faldas y Shorts" },
  { position: 5, slug: "colombia", name: "Colombia", name_es: "Colombia" },
  { position: 6, slug: "jeans", name: "Jeans & Pants", name_es: "Jeans y pantalones" },
];

describe.skipIf(!url)(
  url
    ? "0009_client_categories migration"
    : "0009_client_categories migration (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
  () => {
    const sql = postgres(url ?? "", { max: 1, onnotice: () => {} });
    afterAll(() => sql.end());

    async function inTx(fn: (tx: Tx) => Promise<void>) {
      try {
        await sql.begin(async (tx) => {
          await fn(tx);
          throw ROLLBACK;
        });
      } catch (err) {
        if (err !== ROLLBACK) throw err;
      }
    }

    function readMigrationSql() {
      return readFileSync(migrationPath, "utf8");
    }

    it("inserts the 7 client categories in position order from an empty table", () =>
      inTx(async (tx) => {
        await tx`delete from categories`;
        await tx.unsafe(readMigrationSql());

        const rows = await tx<
          { position: number; slug: string; name: string; name_es: string | null; is_active: boolean }[]
        >`
          select position, slug, name, name_es, is_active
          from categories
          order by position asc
        `;

        expect(rows).toEqual(
          EXPECTED_CATEGORIES.map((cat) => ({ ...cat, is_active: true })),
        );
      }));

    it("is idempotent when executed a second time", () =>
      inTx(async (tx) => {
        const migrationSql = readMigrationSql();
        await tx`delete from categories`;
        await tx.unsafe(migrationSql);
        await tx.unsafe(migrationSql);

        const rows = await tx<
          { position: number; slug: string; name: string; name_es: string | null }[]
        >`
          select position, slug, name, name_es
          from categories
          order by position asc
        `;

        expect(rows).toHaveLength(7);
        expect(rows).toEqual(EXPECTED_CATEGORIES);
      }));

    it("updates pre-existing jeans names and position while preserving its id and custom categories", () =>
      inTx(async (tx) => {
        await tx`delete from categories`;

        const [existingJeans] = await tx<{ id: string }[]>`
          insert into categories (slug, name, name_es, position, is_active)
          values ('jeans', 'Jeans', 'Jeans', 4, false)
          returning id
        `;
        await tx`
          insert into categories (slug, name, name_es, position, is_active)
          values ('custom-admin', 'Custom', 'Personalizada', 99, true)
        `;

        await tx.unsafe(readMigrationSql());

        const [updatedJeans] = await tx<
          { id: string; slug: string; name: string; name_es: string | null; position: number; is_active: boolean }[]
        >`
          select id, slug, name, name_es, position, is_active
          from categories
          where slug = 'jeans'
        `;

        expect(updatedJeans).toEqual({
          id: existingJeans.id,
          slug: "jeans",
          name: "Jeans & Pants",
          name_es: "Jeans y pantalones",
          position: 6,
          is_active: true,
        });

        const [custom] = await tx<{ slug: string; is_active: boolean }[]>`
          select slug, is_active from categories where slug = 'custom-admin'
        `;
        expect(custom).toEqual({ slug: "custom-admin", is_active: true });
      }));
  },
);
