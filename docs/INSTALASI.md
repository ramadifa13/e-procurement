# Panduan Instalasi E-Procurement

Dokumen ini menjelaskan cara memasang aplikasi pada komputer pengembang dan men-deploy-nya ke Vercel. Jalankan instalasi produksi dengan project Supabase terpisah dari project demo.

## 1. Persyaratan

- Node.js 22 atau lebih baru.
- pnpm 10.
- Akun Supabase untuk PostgreSQL, Auth, dan Storage.
- Akun Vercel untuk deployment web/API.
- Git untuk mengambil source code.
- Akun Resend hanya jika email notifikasi ingin dikirim melalui email.

## 2. Ambil source code dan pasang dependensi

```bash
git clone https://github.com/ramadifa13/e-procurement.git
cd e-procurement
pnpm install
```

Salin `.env.example` menjadi `.env`, lalu isi nilai environment untuk lingkungan yang sedang dipasang. Jangan commit `.env` atau membagikan `SUPABASE_SERVICE_ROLE_KEY`, password database, atau `CRON_SECRET`.

## 3. Siapkan Supabase

1. Buat project Supabase khusus untuk instalasi ini.
2. Catat Project URL, anon/public key, dan service-role key dari pengaturan API project.
3. Buat bucket Storage bernama `procurement-documents` dan set sebagai **private**.
4. Ambil URL PostgreSQL untuk `DATABASE_URL` dan `DIRECT_URL`. Untuk Vercel, gunakan Transaction Pooler port `6543` pada `DATABASE_URL`; gunakan URL direct untuk `DIRECT_URL` dan proses migrasi.
5. Isi variabel berikut di `.env`:

```dotenv
DATABASE_URL=postgresql://...transaction-pooler...:6543/postgres?pgbouncer=true&connection_limit=1
DIRECT_URL=postgresql://...direct-connection...:5432/postgres
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=server-only-service-role-key
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=public-anon-key
WEB_ORIGIN=http://localhost:3000
CRON_SECRET=generate-a-long-random-secret
SEED_TEST_DATA=NO
```

`DATABASE_URL` di atas hanya contoh format. Ambil hostname, username, password, dan parameter koneksi dari halaman **Connect** pada project Supabase yang benar; jangan menebak hostname pooler.

## 4. Migrasikan database

Dari direktori root repository, jalankan:

```bash
pnpm --filter @eproc/database generate
pnpm --filter @eproc/database migrate:deploy
```

Perintah migrasi membuat tabel dan kebijakan database yang dibutuhkan aplikasi. Jalankan terhadap database baru atau project yang memang disiapkan untuk aplikasi ini.

## 5. Buat akun Super Admin pertama

1. Buat user melalui **Supabase → Authentication → Users → Add user**.
2. Simpan UUID user tersebut.
3. Buat satu baris `UserProfile` yang memakai UUID yang sama, email yang sama, nama pemilik, role `SUPER_ADMIN`, dan `active = true`.
4. Untuk operasi database administratif, gunakan SQL Editor Supabase atau koneksi server tepercaya. Jangan pernah menaruh service-role key di browser.

Contoh SQL setelah mengganti placeholder dengan data sendiri:

```sql
INSERT INTO public."UserProfile"
  ("id", "email", "name", "role", "active", "createdAt", "updatedAt")
VALUES
  ('UUID_DARI_SUPABASE_AUTH'::uuid, 'admin@contoh.id', 'Administrator', 'SUPER_ADMIN', true, NOW(), NOW());
```

Setelah login, Super Admin dapat membuat user staff dan mengelola konfigurasi yang tersedia di menu Administration.

## 6. Jalankan secara lokal

```bash
pnpm dev
```

Web tersedia di `http://localhost:3000`, API pada origin yang sama melalui `/api`, dan pemeriksaan koneksi ada di `GET /api/health`. Login pertama memakai akun Super Admin yang dibuat pada langkah sebelumnya.

## 7. Siapkan data demo terisolasi

Untuk demo publik atau pengembangan, gunakan **project Supabase terpisah** yang hanya berisi data sintetis. Jangan seed atau menghubungkan akun demo ke database produksi.

```dotenv
SEED_TEST_DATA=YES
SEED_TEST_PASSWORD=replace-with-a-strong-demo-password
SEED_TEST_EMAIL_DOMAIN=example.test
```

Setelah database demo dimigrasikan dan dependensi Prisma dibuat, jalankan:

```bash
pnpm --filter @eproc/database seed:test
```

Seed hanya untuk lingkungan uji; script menolak berjalan bila `NODE_ENV=production`. Akun demo memiliki password bersama yang diketahui publik. Jangan masukkan dokumen, email, nominal, atau data pribadi sungguhan ke demo.

## 8. Deploy ke Vercel

1. Import repository GitHub ke Vercel.
2. Pilih framework Next.js dan set **Root Directory** ke `apps/web`.
3. Tambahkan environment variable production di Vercel untuk semua environment yang digunakan. Gunakan project Supabase production sendiri dan `SEED_TEST_DATA=NO`.
4. Set `DATABASE_URL` ke Transaction Pooler Supabase port `6543`, dengan `pgbouncer=true&connection_limit=1`; set `DIRECT_URL` ke koneksi direct untuk migrasi.
5. Jalankan migrasi sebelum menerima traffic production. Jangan menjalankan seed demo pada database production.
6. Deploy dan periksa `https://DOMAIN/api/health` serta `/login`.

Build web menjalankan build package database dan API lebih dulu. Environment email opsional: `RESEND_API_KEY` dan `EMAIL_FROM`. Cron harian menggunakan `CRON_SECRET` untuk memproses notifikasi email yang tertunda.

## 9. Pemeriksaan setelah instalasi

- Login dengan akun Super Admin dan pastikan role terbaca.
- Pastikan menu yang terlihat sesuai hak akses akun.
- Periksa dashboard, notifikasi, dan satu alur data pada lingkungan uji.
- Pastikan file tersimpan pada bucket private dan URL file yang diberikan bersifat signed/berjangka.
- Periksa endpoint `/api/health`.
- Di production, pastikan Swagger `/api/docs` tidak aktif, akun demo tidak ada, dan data uji tidak dipakai.

## 10. Backup dan pemulihan

Backup PostgreSQL dan bucket Storage bersama-sama. Uji pemulihan di project terisolasi sebelum mengandalkan backup untuk produksi. Jangan memasukkan secret atau data pelanggan ke arsip penjualan source code.
