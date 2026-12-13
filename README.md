This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Local SQLite and Windows desktop app

The application uses SQLite locally. Set `DATABASE_URL="file:./inventory.db"` in
`.env.local` (the Prisma URL is relative to `prisma/schema.prisma`), then prepare
the schema and generated client:

```powershell
npx prisma db push
npx prisma generate
npm run dev
```

For Electron development, run `npm run electron:dev`. To create the Windows
NSIS installer, run `npm run electron:build`; the installer is written to
`dist/`. The build creates a standalone Next.js server and packages it with
Electron. As part of the build, it creates a clean SQLite template containing
the default roles and an inactive activation record. On first launch, Electron
copies that template to the user's data directory; Prisma CLI is not required
at runtime. The database, authentication secret, and uploaded images are stored under
`%APPDATA%\IshfaqInventory`, so application updates do not replace user data.
The installer does not run the demo seed script; clients create the first
administrator through `/setup`.

Initialize the signing keypair once on the developer machine:

```powershell
npx tsx scripts/init-keys.ts
```

Generate a customer's activation key using the Machine ID shown on `/setup`:

```powershell
npx tsx scripts/generate-key.ts PC-1234-5678-90AB
```

Run `init-keys.ts` once on the developer machine. It creates the local,
gitignored `.license-private.pem` signing key and embeds only the public key in
the application. Back up the private key securely; never send it to clients or
include it in a build. The generator signs keys offline and does not connect to
the database. Switching from PostgreSQL to SQLite does not copy existing
PostgreSQL records; the original database is left untouched.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
