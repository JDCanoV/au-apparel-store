# AU Apparel Store

Online apparel store for the Australian market. Prices are in AUD with GST included, and orders ship
internationally.

## Stack

- **Next.js** (App Router), **TypeScript** (strict), **Tailwind CSS v4**
- **Supabase** (Postgres, Auth, Storage) with **Drizzle ORM** over `postgres.js`
- **Vercel** (`syd1`) and **Supabase** (Sydney region)

## Payments

- **Bank transfer (AUD):** the default method. The customer places the order, transfers the total and
  sends the receipt via WhatsApp. An admin confirms the payment manually.
- **Stripe Checkout** (card, Apple Pay, Google Pay, Link, Afterpay, Zip): implemented but disabled
  until launch.

Prices in USD and COP are displayed as approximate references only. Every charge and every stored
total is in AUD.

## Getting started

Requirements: Node.js 22+, Docker Desktop.

```bash
npm install
npx supabase start          # local Postgres + Auth + Storage, applies supabase/migrations
cp .env.example .env.local  # fill in the values printed by `npx supabase status`
npm run db:seed             # sample catalog
npm run dev                 # http://localhost:3000
```

Local services use ports `553xx` (API `55321`, Postgres `55322`, Studio `55323`).

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | E2E tests (Playwright; needs local Supabase running, not in CI yet) |
| `npm run db:seed` | Load the sample catalog (idempotent) |
| `npm run db:studio` | Drizzle Studio |
| `npm run stripe:listen` | Forward Stripe webhooks to localhost |

## Project structure

```
src/
  actions/            server actions (cart, checkout)
  app/                routes (shop, cart, checkout, admin, Stripe webhook)
  components/         UI components
  lib/                money (cents + GST), cart, orders, env, Supabase and Stripe clients
  lib/db/schema.ts    Drizzle mirror of the SQL schema
supabase/migrations/  SQL migrations (source of truth: tables, stock functions, RLS)
scripts/seed.ts       sample data
tests/                unit tests
```

## Engineering rules

- **Money** is stored as integer AUD cents and never as floats. Sale prices include GST, so the GST of
  a total is `total / 11`.
- **Prices and totals** are always computed on the server from the database. The client only sends
  `variant_id` and a quantity.
- **Stock** changes only through the SQL functions `reserve_stock`, `commit_stock`, `release_stock`
  and `adjust_stock`. Unpaid orders hold their reservation for 24 hours, and then
  `expire_unpaid_orders` releases it.
- **Admin** access requires `app_metadata.role = 'admin'` and is checked on the server in every admin
  action.
- **RLS** is enabled on every table. Writes go through server actions using the service role.
- **Input validation** uses zod at every boundary.
- Products with sales are archived, never deleted.
- Never edit an applied migration. Add a new one instead.

## Contributing

- Branch from `main` using `feat/…`, `fix/…` or `chore/…` names. Open a pull request, and keep it small
  and on a single topic.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
- CI runs typecheck, tests and build on every pull request. `main` only accepts squash merges of green PRs.
