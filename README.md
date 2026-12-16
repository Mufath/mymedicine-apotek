# MyMedicine — Web-Based Pharmacy Information System

<p>
  <strong>English</strong> · <a href="./README.id.md">Bahasa Indonesia</a>
</p>

<p>
  <a href="https://mymedicine-apotek.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-mymedicine--apotek.vercel.app-0F172A?logo=vercel&logoColor=white" alt="Live Demo" /></a>
  <a href="https://github.com/Mufath/mymedicine-apotek/actions/workflows/ci.yml"><img src="https://github.com/Mufath/mymedicine-apotek/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Next.js-App%20Router-black?logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/Prisma-MySQL%20%2F%20TiDB-2D3748?logo=prisma&logoColor=white" alt="Prisma" />
</p>

**MyMedicine** is a full-stack pharmacy management and online medicine ordering platform built with **Next.js (App Router)**, **Prisma ORM (MySQL / TiDB Cloud Serverless)**, **Better Auth**, and **Cloudinary**. It covers end-to-end pharmacy workflows — from customer online checkout and pharmacist prescription verification to walk-in POS, FEFO batch inventory management, and executive sales/inventory reporting.

---

## Key Features by Role

- **Customer (`pelanggan`):** Browse medicine catalog & symptom categories, shopping cart & checkout, upload doctor prescriptions, submit bank transfer / QRIS payment proofs, track real-time order statuses, and view transaction history.
- **Pharmacist (`apoteker`):** Review uploaded doctor prescriptions online and approve or reject controlled/prescription-only medicines.
- **Cashier / POS (`kasir`):** Handle walk-in sales (OTC & physical prescriptions), confirm online customer orders, and review cashier transaction history.
- **Warehouse Admin (`admin_gudang`):** Manage master data (medicines, categories, suppliers, users), create Purchase Orders (PO), receive stock with **FEFO (First Expired, First Out)** batch tracking, inspect stock cards, handle supplier returns, and run stock opname.
- **Owner / Reporting (`pemilik`):** Access sales summaries, stock valuation & expiry insights, and CSV data export.

---

## Order & Prescription Workflow

```mermaid
flowchart LR
    C["Customer\nBrowse & Checkout"] -->|"Upload Prescription\n(Cloudinary)"| P["Pharmacist\nVerify Prescription"]
    P -->|"Approved"| K["Cashier / POS\nConfirm Payment & Fulfill"]
    K -->|"Deduct FEFO Batch"| W["Warehouse Inventory\n(20-Table Prisma PDM)"]
    W --> R["Reports & CSV Export"]
```

---

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript
- **Styling:** Tailwind CSS
- **Database & ORM:** Prisma ORM on MySQL / TiDB Cloud Serverless (20-table Physical Data Model)
- **Authentication:** Better Auth (Email/Password + optional Google OAuth)
- **Media Storage:** Cloudinary (prescription & payment proof uploads)
- **Testing:** Built-in `node:test` (`tests/core.test.mjs`)

---

## Getting Started

### Prerequisites
- **Node.js** `20+`
- MySQL database (local MySQL or free serverless MySQL such as **TiDB Cloud Serverless**)
- **Cloudinary** account (for image uploads)

### Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/Mufath/mymedicine-apotek.git
cd mymedicine-apotek

# 2. Copy environment template and fill in credentials
cp .env.example .env

# 3. Install dependencies (automatically runs `prisma generate`)
npm install

# 4. Push schema and seed initial data
npx prisma db push
npm run db:seed

# 5. Start development server
npm run dev
```

Required environment variables (see [`.env.example`](./.env.example)):
- `DATABASE_URL` — MySQL / TiDB Cloud Serverless connection string
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`

### Default Seeded Accounts (`prisma/seed.mjs`)

All seeded accounts use the default local password **`apotek123`**:

| Role | Email |
| :--- | :--- |
| **Warehouse Admin** | `gudang@apotek-apsi.local` |
| **Pharmacist** | `apoteker@apotek-apsi.local` |
| **Cashier** | `kasir@apotek-apsi.local` |
| **Owner** | `pemilik@apotek-apsi.local` |
| **Customer** | `pelanggan@apotek-apsi.local` |

---

## Testing & Quality Checks

```bash
# Run core unit tests
npm test

# Run ESLint
npm run lint
```

---

## Deployment (Vercel)

1. Import this repository into **Vercel** (if deploying from a monorepo root, set **Root Directory** to `web`).
2. Configure all environment variables from `.env.example` in Vercel Project Settings:
   - Point `DATABASE_URL` to a hosted MySQL database (e.g., TiDB Cloud Serverless).
   - Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to your deployed Vercel domain.
   - Set `CLOUDINARY_*` credentials for prescription and payment proof uploads.
3. The default `npm run build` automatically benefits from `postinstall` (`prisma generate`).
4. If using Google OAuth, register `https://<your-vercel-domain>/api/auth/callback/google` in Google Cloud Console.

---

## License

Licensed under the [MIT License](./LICENSE).
