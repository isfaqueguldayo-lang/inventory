# ============================================================================
# Inventory Management System — Windows PowerShell Setup Script
# ============================================================================
# Ye script project folder ke andar PowerShell mein chalayein.
# Pehle "i system" folder mein cd karein, phir:
#     .\setup.ps1
#
# Agar script block ho ("running scripts is disabled"), pehle ye chalayein
# (sirf current PowerShell session ke liye, permanent nahi):
#     Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
# ============================================================================

Write-Host "==> Checking Node.js and npm versions..." -ForegroundColor Cyan
node -v
npm -v

# ----------------------------------------------------------------------------
# 1. Install dependencies
# ----------------------------------------------------------------------------
Write-Host "`n==> Installing npm dependencies..." -ForegroundColor Cyan
npm install

# ----------------------------------------------------------------------------
# 2. Environment file check
# ----------------------------------------------------------------------------
Write-Host "`n==> Checking .env.local..." -ForegroundColor Cyan
if (-Not (Test-Path ".env.local")) {
    Write-Host "WARNING: .env.local not found. Copying from .env..." -ForegroundColor Yellow
    Copy-Item ".env" ".env.local"
}
Write-Host "Make sure DATABASE_URL in .env.local points to your local Postgres." -ForegroundColor Yellow

# ----------------------------------------------------------------------------
# 3. Generate Prisma Client
# ----------------------------------------------------------------------------
Write-Host "`n==> Generating Prisma Client..." -ForegroundColor Cyan
npx prisma generate

# ----------------------------------------------------------------------------
# 4. Push schema to the database (creates all tables)
# ----------------------------------------------------------------------------
# Use `prisma migrate dev` instead of `db push` if you want versioned
# migration files under prisma/migrations (recommended for production).
Write-Host "`n==> Pushing schema to PostgreSQL..." -ForegroundColor Cyan
npx prisma db push

# ----------------------------------------------------------------------------
# 5. Seed the database (roles, admin user, sample data)
# ----------------------------------------------------------------------------
Write-Host "`n==> Seeding the database..." -ForegroundColor Cyan
npm run db:seed

# ----------------------------------------------------------------------------
# 6. Start the dev server
# ----------------------------------------------------------------------------
Write-Host "`n==> Starting dev server on http://localhost:3000 ..." -ForegroundColor Green
npm run dev
