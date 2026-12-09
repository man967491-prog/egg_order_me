# Yolk’s On You

Yolk’s On You makes egg tracking easy for college students. Keep up with your egg balance, usage, requests, and payments in one place. MongoDB Atlas is the source of truth; balances come from the transaction ledger.

## Stack

- Next.js App Router, React, and TypeScript
- MongoDB Atlas with Mongoose
- CSS design tokens and Recharts

## Local setup

1. Create or select a MongoDB Atlas cluster, add a database user, allow the development machine's IP in Network Access, and copy the Node.js connection string. Atlas supports the replica-set transactions used for ledger updates.
2. In your local `.env`, set `MONGODB_URI` to the connection string with the database path `eggtrack`. Keep credentials local and URL-encode reserved characters in the database password. Set `ADMIN_PASSWORD` to a password of at least 12 characters and `ADMIN_USERNAME` (defaults to `admin`). Set `SESSION_SECRET` to a random secret of at least 32 bytes. `SESSION_DURATION_DAYS` defaults to `30`; `SESSION_IDLE_HOURS` defaults to `24`. Do not replace other local secrets.
3. Create the collections and indexes, seed the administrator, and start the app:

   ```sh
   npm install
   npm run db:deploy
   npm run db:seed
   npm run db:verify
   npm run dev
   ```

4. Open `http://localhost:3000/login` and sign in with your configured admin username and password. Admins can create student accounts from **Users**; public registration is disabled.

MongoDB uses collections and indexes rather than Prisma SQL migrations. `db:deploy` creates indexes without dropping existing records. The previous MySQL Prisma schema and migration files remain as legacy references and are not used by the app. The database name `eggtrack`, existing API routes, model names, environment keys, and session cookie name are retained as technical identifiers.

## Sessions and security

- Sign-in uses one opaque server-side session. The browser receives a random ID and secret in an HttpOnly, SameSite=Strict cookie; only the HMAC-SHA256 hash of the secret is stored in Atlas and compared in constant time.
- “Keep me signed in” is on by default. Remembered sessions last up to `SESSION_DURATION_DAYS` (30 by default), with a 24-hour idle timeout that slides during activity. Unchecked sessions use a browser-session cookie and expire after the configured idle window. The absolute session lifetime is not extended by silent refresh.
- Each session stores creation time, last use, expiry, browser/device information, and IP address. Students can review active sign-ins and revoke one or all from **My Profile**. Password changes revoke all sessions.
- Same-origin checks protect writes. Login and refresh requests are rate-limited. Passwords use bcrypt hashes; production cookies use the Secure flag and require HTTPS.
- Egg counts are integers. Monetary values use MongoDB Decimal128. Multi-record ledger writes use Atlas transactions and a per-student write guard.

## App features

- Admin and student workspaces with role and ownership checks
- Allocation, consumption, correction, request, approval, payment, price, and audit ledgers
- Student dashboard, usage charts, payment summaries, and CSV reports
- Responsive warm light/dark themes, egg balance visuals, quick logging, and low-stock prompts
- Persistent sign-in, active-session management, password changes, and logout

## Allocation pricing and payment review

- Each new egg allocation saves its own `pricePerEgg`. Changing the current price affects later allocations only. Historical consumption values remain available for usage history but do not determine the amount owed.
- Outstanding amount is the sum of allocation quantities multiplied by their saved prices, less verified payments. Consumption changes only the egg balance.
- Student payment notices are stored as `PENDING`. They count toward the verified paid total only after an administrator approves them. Rejected and pending notices do not reduce the balance. Direct admin-entered receipts are marked verified and audited at entry.
- For existing allocations, `db:backfill-allocation-prices` fills only missing price fields using the price history effective on each allocation date. It never changes existing prices or other ledger rows. If an allocation has no matching historical price, the command reports the unresolved count and stops; review the historical price records before assigning a value.
- After deploying the code, run `npm run db:deploy` to create the additive indexes, then `npm run db:backfill-allocation-prices` against the intended Atlas database. The backfill is idempotent. No collections or records are dropped.

## Verification

Run `npm run typecheck`, `npm run lint`, and `npm run ledger:verify` for local checks. Run `npm run db:deploy` and the price backfill when ready to update the configured Atlas database. With the development server running, `npm run auth:verify` checks login, cookie/session persistence, dashboard access, read APIs, and logout. Use a non-production Atlas database to verify ledger mutations and payment approvals.
