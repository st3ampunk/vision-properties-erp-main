# Vision Properties ERP

Plot booking and inventory management for Vision Properties: projects and plots, blocking and booking, payments, registration, the sales hierarchy, and the tokens and coupons it earns.

## Features

- **Projects and inventory:** projects, plot categories, bulk import from Excel, and plot release.
- **Plot pricing:** the Guideline Value is the per-sq.ft rate, so plot value = GV × plot sq.ft.
- **Blocking and booking:** holds with expiry windows, advance rules, cancellation and refunds, and plot transfer.
- **Payments:** the payment ledger, receipts (PDF), and bill approval.
- **Registration:** registers a plot against its booking and issues the reward coupons.
- **Tokens and coupons:** cab tokens, plus gold, digital and tools coupons, with desk issue and redeem and a full history.
- **Sales hierarchy:** Senior Director, Director, Business Manager and Business Partner, plus team trees.
- **Service requests:** site visits and cab requests with approval chains, and a public feedback link after a visit.
- **Reports:** monthly reports and Excel exports.
- **Administration:** users and roles, Page Config, and Activity Logs with Excel and CSV download.

## Architecture Diagram

```mermaid
flowchart LR
  Browser["Browser"] --> MW["Middleware<br/>session gate"]
  Public["Customer feedback link"] --> MW
  MW --> Pages["Next.js App Router<br/>server components"]
  MW --> Routes["Route handlers<br/>exports and receipts"]
  Pages --> Actions["Server actions<br/>business rules"]
  Pages --> Lib["src/lib<br/>auth, roles, lifecycle, reports"]
  Actions --> Lib
  Routes --> Lib
  Lib -->|"service role"| DB[("Supabase Postgres")]
  Prisma["Prisma migrations"] -->|"schema only"| DB
```

The browser never talks to the database. All reads and writes run on the server with the service role key, so permissions are enforced in `src/lib/auth.ts` and `src/lib/roles.ts`, not by database policies.

## Screenshots

None have been added yet. Put them in `docs/screenshots/` and link them here. Use test data, because live screens show customer names and phone numbers.

## Setup Guide

You need Node.js, pnpm, and a Supabase project.

```bash
pnpm install
cp .env.local.example .env.local   # fill in the values; each one is explained in the file
pnpm db:deploy                     # apply the schema
pnpm db:seed                       # create the first logins
pnpm dev
```

| Command | Purpose |
|---|---|
| `pnpm build` | Production build |
| `pnpm db:status` | Show which migrations are applied |
| `pnpm db:migrate` | Create a migration (needs `SHADOW_DATABASE_URL`) |

`pnpm db:reset` and `pnpm db:reset:keep-logins` erase business data. Never point them at the live database.

More docs: [error handling](docs/ERROR_HANDLING.md) and [older SQL migrations](supabase/migrations/README.md).

## Future Improvements

- Add a unique database rule so a booking can only have one registration. Today this is checked in the app, so two truly simultaneous saves could still get through.
- Refuse a registration amount above the outstanding balance, so a final payment can't be entered twice.
- Log project rate changes with the old and new values, so a coupon rate change can always be traced.
- Add automated tests for coupon issuing and the expiry sweep.
- Send feedback links once WhatsApp is connected.

## Lessons Learned

- **Records can share a deed number.** One deed can cover several plots, so never match on the register number. Link rows by ID.
- **Snapshot what a deal agreed.** Bookings keep their own value, and coupon rows keep their own amount, so a later rate change doesn't rewrite history.
- **Claim before you issue.** The cab token sweep marks a booking first so parallel page loads can't pay twice, and it must release the claim if issuing fails.
- **Supabase returns 1,000 rows at most per request.** Page through anything you sum or export, or totals come up short with no error.
- **Route handlers skip the app layout.** Each one must check login and Page Config itself. The middleware also skips `.xlsx` paths, so download routes must not end in that extension.
- **Times are stored in UTC but read in IST.** ExcelJS writes dates as UTC, so shift them by 5:30 before writing a sheet.
- **CSV files need care.** Add a BOM so ₹ displays in Excel, and escape cells starting with `=`, `+`, `-` or `@` so they can't run as formulas.
- **A button's condition must match every state its action allows.** Approving a blocking leaves it `confirmed`, but Convert to Booking only showed while it was `pending`, so approved blockings had no way forward. Server actions should also report a failed write instead of returning silently.
