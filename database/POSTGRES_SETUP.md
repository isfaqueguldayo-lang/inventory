# PostgreSQL Local Setup — PowerShell Commands

Ye commands PowerShell (as Administrator jaha zaroori ho) mein chalayein.

## 1. PostgreSQL install karna (agar already installed nahi hai)

Chocolatey use kar rahe hain (agar Chocolatey nahi hai, pehle wo install karein
from https://chocolatey.org/install):

```powershell
choco install postgresql --version=16.0 -y
```

Ya phir manually installer download karein: https://www.postgresql.org/download/windows/

Install ke baad `psql` PATH mein add karna pad sakta hai:

```powershell
$env:Path += ";C:\Program Files\PostgreSQL\16\bin"
```

## 2. PostgreSQL service check karna

```powershell
Get-Service -Name postgresql*
```

Agar service stopped hai to start karein:

```powershell
Start-Service postgresql-x64-16
```

## 3. Database banana

```powershell
psql -U postgres -c "CREATE DATABASE inventory_management;"
```

Password puchega — wahi password dalein jo installation ke waqt set kiya tha.

## 4. Schema + seed queries apply karna (optional — Prisma khud bhi kar sakta hai)

Agar aap chahte hain ke `database/schema_and_queries.sql` file se manually
tables banayein (Prisma ke bagair):

```powershell
psql -U postgres -d inventory_management -f "database\schema_and_queries.sql"
```

## 5. .env.local mein DATABASE_URL set karna

`.env.local` file kholein aur ye line update karein (password apna dalein):

```
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/inventory_management"
```

## 6. Connection test karna

```powershell
psql -U postgres -d inventory_management -c "\dt"
```

Ye sab tables ki list dikha dega agar sab sahi setup hua hai.

## 7. Ab app setup karein

Project root ("i system" folder) mein wapas jaake:

```powershell
.\setup.ps1
```

Ye Prisma generate/push/seed karke dev server start kar dega
(`npm run dev` → http://localhost:3000).

---

### Quick reference — sab commands ek jagah

```powershell
# 1. Install postgres (agar zaroorat ho)
choco install postgresql --version=16.0 -y

# 2. Database banayein
psql -U postgres -c "CREATE DATABASE inventory_management;"

# 3. .env.local update karein (manually)

# 4. Project dependencies install + Prisma setup + dev server
cd "i system"
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```
