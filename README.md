# MyMedicine — Sistem Informasi Apotek Berbasis Web

Aplikasi web manajemen apotek dan layanan pemesanan obat online berbasis **Next.js (App Router)**, **Prisma ORM (MySQL / TiDB Cloud Serverless)**, **Better Auth**, dan **Cloudinary**.

## Fitur Utama

- **Pelanggan**: Katalog obat & kategori keluhan, keranjang & checkout, upload foto resep dokter, pembayaran & upload bukti transfer/QRIS, pelacakan status pesanan, dan riwayat transaksi.
- **Apoteker**: Verifikasi resep dokter online dan validasi kelayakan obat keras.
- **Kasir (POS)**: Transaksi penjualan tatap muka (Walk-in / Resep Fisik), konfirmasi pesanan online, dan riwayat penjualan kasir.
- **Admin Gudang**: Master data (obat, kategori, supplier, pengguna), Purchase Order (PO), penerimaan barang & batch FEFO, kartu stok, retur, dan stok opname.
- **Laporan**: Rekap penjualan, persediaan, dan ekspor CSV.

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env` lalu lengkapi nilainya:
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

## Deploy ke Vercel

1. Pastikan repository terhubung ke Vercel (jika push dari folder root monorepo, atur **Root Directory** ke `web`).
2. Isi seluruh Environment Variables pada Vercel Project Settings sesuai `.env.example`:
   - `DATABASE_URL` harus mengarah ke database MySQL online (mis. TiDB Cloud Serverless), bukan `localhost`.
   - `BETTER_AUTH_URL` dan `NEXT_PUBLIC_APP_URL` diisi dengan URL domain Vercel Anda (mis. `https://nama-project.vercel.app`).
   - `CLOUDINARY_*` wajib diisi untuk upload resep & bukti pembayaran di mode produksi.
3. Build command default (`npm run build`) akan otomatis didahului `postinstall` (`prisma generate`).
4. Jika menggunakan Google OAuth, tambahkan `https://<domain-vercel-anda>/api/auth/callback/google` ke **Authorized redirect URIs** di Google Cloud Console.
