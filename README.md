# Mr. Darcy Capital

A household finance app for couples and families. It installs on a phone from the browser, keeps everyone's data in sync, and handles the parts most budget apps skip: credit card installments, loan interest and insurance.

Named after my cat, who has strong opinions about money.

[Versión en español](README.es.md)

> The interface is in Spanish and amounts are in Colombian pesos (COP), without decimals.

## What it does

- **Monthly balance.** Shows what is left of the month after spending, debt payments and savings.
- **Budgets.** Monthly limit per category, including credit card purchases.
- **Credit cards.** Purchases in installments, with the amount due each month.
- **Loans.** Principal, interest accrued to date, next payment breakdown and estimated payoff date.
- **Savings goals.** Suggested monthly contribution to reach a target on time.
- **Shared households.** Each person has their own account and joins with a single-use invite code.
- **CSV export** of all transactions.

## Tech stack

| Layer | Choice |
|---|---|
| Interface | React, TypeScript, Vite, plain CSS |
| Install and offline shell | PWA (`vite-plugin-pwa`) |
| Database and authentication | Supabase (PostgreSQL, Row Level Security) |
| Tests | Vitest and PGlite (embedded PostgreSQL) |
| Hosting | Vercel, static files only |

## Architecture

```mermaid
flowchart LR
  UI[React screens and forms] --> CALC[finance.ts<br/>pure calculations]
  UI --> API[Api interface]
  API --> DEMO[demo.ts<br/>sample data]
  API --> CLOUD[supabase.ts]
  CLOUD -->|HTTPS + JWT| SB[Supabase API]
  SB --> DB[(PostgreSQL<br/>RLS, constraints, triggers)]
```

There is no custom backend. The browser talks to Supabase directly, so every permission is enforced in the database rather than in the interface.

## Technical decisions

**Row Level Security as the only gatekeeper.** Every table has RLS filtered by household, plus explicit column-level grants. Fields such as the author of a transaction or a member's role cannot be written from the client. Composite foreign keys that include `household_id` prevent linking a record to another household's data.

**Tests run the real SQL.** The migrations are applied, in order, to an embedded PostgreSQL. The tests then act as different users to check that one household cannot read or change another's data.

**Card purchases are not counted twice.** A card purchase uses budget and increases the debt on the day it happens. It only reduces available cash when the card is paid.

**One amortization function.** Payment history, the next payment breakdown and the payoff estimate share the same code, so they cannot disagree.

**Demo mode shares the interface.** Sample data and Supabase implement the same `Api` type, so the app can be tried without creating an account.

## How it calculates

- **Left this month** = income − cash spending − debt payments − net savings. The balance does not carry over to the next month.
- **Card installments** start the month after the purchase. Card interest and fees are not calculated.
- **Loan interest** = principal × monthly rate × days ÷ 30, using a 30/360 calendar.
- **Monthly rate:** for an effective annual rate (E.A.), `(1 + rate)^(1/12) − 1`. For a nominal rate compounded monthly (N.M.V.), `rate ÷ 12`.
- **Each loan payment** covers insurance once a month, then interest, then principal. Unpaid interest stays pending and does not earn interest.

All figures are estimates. They do not replace your bank statement and are not financial advice.

## Try it locally

You need [Node.js](https://nodejs.org) 22 or later.

```bash
git clone https://github.com/AngelicaR-25/mr-darcy-capital.git
cd mr-darcy-capital
npm install
npm run dev
```

Open `http://localhost:5173` and choose **Ver con datos de ejemplo** (view with sample data). No account is needed.

## Set up your own copy

Your copy uses your own Supabase project. Nobody else can see your data, and you are responsible for it.

### 1. Create the database

1. Create a project at [supabase.com](https://supabase.com/dashboard). Keep the Data API enabled.
2. Open **SQL Editor** and run each file in `supabase/migrations/` **once, in order**:

   | Order | File | Purpose |
   |---|---|---|
   | 1 | `0001_init.sql` | Tables, permissions and household functions |
   | 2 | `0002_integridad.sql` | Integrity rules and amount limits |
   | 3 | `0003_intereses.sql` | Rate type, insurance and last payment date for loans |
   | 4 | `0004_proteger_hogar.sql` | Prevents the last member from leaving and losing the data |

   Each one should finish with `Success. No rows returned`.
3. In **Authentication**, set the minimum password length to 12 and keep email confirmation on.

### 2. Connect the app

Copy `.env.example` to `.env.local` and add your project URL and **publishable** key:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

The publishable key is designed to be used in a browser. **Never put the secret key in this app, in Vercel or in the repository:** it bypasses every permission.

### 3. Publish it

1. Import your repository into [Vercel](https://vercel.com/new), which detects Vite automatically.
2. Add the two environment variables above and deploy.
3. In Supabase, open **Authentication > URL Configuration**. Set **Site URL** to your Vercel address, and add it to **Redirect URLs** together with `http://localhost:5173`.
4. In `vercel.json`, replace `https://*.supabase.co` with your exact project URL. This limits which servers the app can contact.

### 4. Install and invite

- **Android:** open the address in Chrome, then menu > Install app.
- **iPhone:** open it in Safari, then Share > Add to Home Screen.
- To add someone, share the code found in **Ajustes > Invitar a alguien** (Settings > Invite someone). Everyone in a household can see and edit everything.
- Once everyone has an account, turn off new sign-ups in Supabase.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app locally |
| `npm test` | Runs calculation, permission and migration tests |
| `npm run build` | Type-checks and builds to `dist/` |

## Known limits

- It does not connect to banks. Transactions and balances are entered by hand.
- It needs an internet connection to load and save data.
- It does not send reminders or create recurring transactions.
- Household members all have the same access to financial data. There is no read-only role.
- The CSV export includes transactions, but not debt balances or goals.
- On Supabase's free plan, projects with little activity are paused and must be resumed from the dashboard.

## How it was built

This is a personal project that I led from idea to production, drawing on my experience as an integration developer and on previous personal projects.

**My role**

- Defined the product: who it is for, what it had to solve and how a household shares its finances.
- Set the direction of the solution: an installable web app, cloud data, individual accounts and shared households.
- Set the business rules that mattered to me, such as showing interest and insurance separately from principal.
- Requested security and architecture reviews, and decided which improvements to make.
- Chose the name and the visual identity.
- Set up the database, deployment and environments, and checked the loan calculation against a real bank statement.

**Role of AI**

I used AI assistants to propose the technical design, write most of the code and tests, and review the result. I directed that work and made the final decisions.

## License

[MIT](LICENSE)
