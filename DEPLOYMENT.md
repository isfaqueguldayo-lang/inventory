# Deployment (Vercel + PostgreSQL)

## 1. Database
Create a PostgreSQL database (Neon, Supabase or AWS RDS) and copy the connection string.

## 2. Environment variables
Set these in **Vercel -> Project -> Settings -> Environment Variables** (do NOT commit them and do NOT put them in vercel.json). See `.env.example` for the full list.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXTAUTH_SECRET` | `openssl rand -base64 32` |
| `NEXTAUTH_URL` | `https://your-domain.com` |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | first admin account (seed refuses to run in production without a password) |
| `ALLOW_REGISTRATION` | leave unset/`false` so strangers cannot sign up |
| `RESEND_API_KEY` / `EMAIL_FROM` | password-reset emails |
| `BLOB_READ_WRITE_TOKEN` | product image uploads (Vercel Blob store) |

## 3. Create tables and the first admin
Run locally against the production DATABASE_URL (or from CI):

```bash
npx prisma migrate deploy      # or: npx prisma db push   (if you have no migrations yet)
NODE_ENV=production SEED_ADMIN_PASSWORD='choose-a-strong-one' npm run db:seed
```

## 4. Deploy
Push to Git and import the repo in Vercel. The build command is `prisma generate && next build`.

## 5. After deploy checklist
- Log in as the admin and change the password in Settings.
- If the database was ever seeded with the old default (`admin@example.com` / `admin123`), change that password NOW.
- Rotate any secret that was ever shared in a zip, chat or repo.

## Speed (important if your users are in Pakistan)
The biggest cost per click is the distance between the app server, the database and the user.
- Neon project in **us-east-1** + a user in Pakistan = roughly 250-350 ms for EVERY database query, and a page often needs several.
- Fix: create the Neon project in **AWS Singapore (ap-southeast-1)**, restore your data (`pg_dump` then `psql`/`pg_restore`), put the new URL in `DATABASE_URL`, and set `"regions": ["sin1"]` in `vercel.json`. App and DB must be in the SAME region.
- Neon free plan pauses the database after ~5 min idle; the first request after that takes 1-3 s. Turn off auto-suspend on a paid plan if that matters.
- Never judge speed with `npm run dev`. Use `npm run build && npm start` (or the Vercel deployment).

## Bill / receipt printing
Orders -> open an order (eye icon) -> "Print receipt" or "Save PDF". The printer icon in the table row prints directly.
In the browser print dialog: choose the thermal printer, Margins = None, Headers and footers = off, Scale = 100%.
Set the shop name, address, phone and currency with the `NEXT_PUBLIC_*` variables in `.env.example`.
