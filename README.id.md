# MyMedicine — Sistem Informasi Apotek Berbasis Web

<p>
  <a href="./README.md">English</a> · <strong>Bahasa Indonesia</strong>
</p>

<p>
  <a href="https://mymedicine-apotek.vercel.app"><img src="https://img.shields.io/badge/Demo%20Langsung-mymedicine--apotek.vercel.app-0F172A?logo=vercel&logoColor=white" alt="Live Demo" /></a>
  <a href="https://github.com/Mufath/mymedicine-apotek/actions/workflows/ci.yml"><img src="https://github.com/Mufath/mymedicine-apotek/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Next.js-App%20Router-black?logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/Prisma-MySQL%20%2F%20TiDB-2D3748?logo=prisma&logoColor=white" alt="Prisma" />
</p>

Aplikasi web manajemen apotek dan layanan pemesanan obat online berbasis **Next.js (App Router)**, **Prisma ORM (MySQL / TiDB Cloud Serverless)**, **Better Auth**, dan **Cloudinary**.

---

## Fitur Utama Berdasarkan Peran

- **Pelanggan (`pelanggan`):** Katalog obat & kategori keluhan, keranjang & checkout, unggah foto resep dokter, pembayaran & unggah bukti transfer/QRIS, pelacakan status pesanan, dan riwayat transaksi.
- **Apoteker (`apoteker`):** Verifikasi resep dokter secara online dan validasi kelayakan obat keras/resep.
- **Kasir / POS (`kasir`):** Transaksi penjualan tatap muka (Walk-in / Resep Fisik), konfirmasi pesanan online, dan riwayat penjualan kasir.
- **Admin Gudang (`admin_gudang`):** Master data (obat, kategori, supplier, pengguna), Purchase Order (PO), penerimaan barang & pelacakan batch **FEFO (First Expired, First Out)**, kartu stok, retur, dan stok opname.
- **Pemilik & Laporan (`pemilik`):** Rekap penjualan, persediaan, dan ekspor data ke CSV.

---

## Alur Pesanan & Verifikasi Resep

```mermaid
flowchart LR
    C["Pelanggan\nKatalog & Checkout"] -->|"Unggah Resep\n(Cloudinary)"| P["Apoteker\nVerifikasi Resep"]
    P -->|"Disetujui"| K["Kasir / POS\nKonfirmasi & Proses"]
    K -->|"Potong Batch FEFO"| W["Inventaris Gudang\n(20 Tabel PDM Prisma)"]
    W --> R["Laporan & Ekspor CSV"]
```

---

## Menjalankan Secara Lokal

1. Salin [`.env.example`](./.env.example) menjadi `.env`, lalu lengkapi nilainya:
   - `DATABASE_URL` (MySQL / TiDB Cloud Serverless)
   - `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - Opsional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
2. Instal dependensi & sinkronkan database:
   ```bash
   npm install
   npx prisma db push
   npm run db:seed
   ```
3. Jalankan server development:
   ```bash
   npm run dev
   ```

### Akun Demo Hasil Seeding (`prisma/seed.mjs`)

Semua akun demo menggunakan kata sandi bawaan **`apotek123`**:

| Peran | Email |
| :--- | :--- |
| **Admin Gudang** | `gudang@apotek-apsi.local` |
| **Apoteker** | `apoteker@apotek-apsi.local` |
| **Kasir** | `kasir@apotek-apsi.local` |
| **Pemilik Apotek** | `pemilik@apotek-apsi.local` |
| **Pelanggan** | `pelanggan@apotek-apsi.local` |

---

## Pengujian & Pemeriksaan Kode

```bash
npm test
npm run lint
```

---

## Deploy ke Vercel

1. Pastikan repositori terhubung ke Vercel (jika push dari root monorepo, atur **Root Directory** ke `web`).
2. Isi seluruh Environment Variables pada Vercel Project Settings sesuai `.env.example`:
   - `DATABASE_URL` harus mengarah ke database MySQL online (mis. TiDB Cloud Serverless), bukan `localhost`.
   - `BETTER_AUTH_URL` dan `NEXT_PUBLIC_APP_URL` diisi dengan URL domain Vercel Anda.
   - `CLOUDINARY_*` wajib diisi untuk unggah resep & bukti pembayaran di mode produksi.
3. Build command default (`npm run build`) akan otomatis didahului `postinstall` (`prisma generate`).
4. Jika menggunakan Google OAuth, tambahkan `https://<domain-vercel-anda>/api/auth/callback/google` ke **Authorized redirect URIs** di Google Cloud Console.

---

## Lisensi

Dirilis di bawah [Lisensi MIT](./LICENSE).
