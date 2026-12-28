# Audit aplikasi e-procurement

## Cakupan dan hasil terverifikasi

- Struktur yang diperiksa: Next.js web, NestJS API, Prisma/PostgreSQL, 10 modul (`planning`, `requisitions`, `rfqs`, `tenders`, `evaluations`, `orders`, `contracts`, `receipts`, `invoices`, `performance`) dan 11 role.
- Build produksi web dan build API berhasil. Pemeriksaan TypeScript untuk API dan web berhasil. Seluruh 11 unit test yang tersedia lulus.
- Keempat belas migrasi Prisma berhasil diterapkan pada PostgreSQL sementara. Semua 27 tabel publik yang terbentuk memiliki RLS aktif.
- Pemeriksaan API lokal lulus untuk 110 kombinasi baca role/modul dan 220 keputusan capability baca/tulis, isolasi vendor pada receipt dan invoice, serta alur receipt, verifikasi invoice, approval, pembayaran, dan audit log.
- Pemeriksaan regresi tambahan membuktikan role approver dengan izin baca dapat mendelegasikan approval, approver lama tidak dapat memutuskan setelah delegasi, dan delegasi dapat memutuskan.
- Pemeriksaan regresi vendor membuktikan order sebelum dispatch tidak muncul pada daftar/detail, dashboard, receipt, atau dokumen. Setelah dispatch, vendor terkait dapat mengakses order dan dokumennya. Draf kontrak tidak dapat dibaca vendor.
- Pemeriksaan regresi sourcing membuktikan vendor tidak dapat membaca RFQ atau tender berstatus draf melalui detail maupun dokumen meskipun `vendorId` terisi.
- Pemeriksaan regresi bid membuktikan vendor hanya melihat bid dan dokumennya sendiri; staf baru dapat melihat seluruh bid dan dokumen bid setelah tenggat.

## Perbaikan

1. Endpoint delegasi approval memakai izin baca modul, sama dengan endpoint keputusan approval. Hak delegasi tetap dibatasi pada approver aktif atau Super Admin.
2. Login dan registrasi menangani kegagalan permintaan Supabase dan selalu memulihkan status tombol.
3. Skrip pemeriksaan API mencakup regresi delegasi approval.
4. Akses vendor pada purchase order dan kontrak dibatasi ke status aktif/selesai, termasuk endpoint fulfillment, invoice, dokumen, dan dashboard.
5. Akses vendor pada RFQ dan tender membutuhkan status yang telah dipublikasikan, termasuk pada endpoint dokumen.

## Uji yang masih memerlukan staging

Audit lokal tidak membuktikan bahwa produksi bebas bug. Untuk menyelesaikan penerimaan operasional, jalankan pada project Supabase staging terpisah dengan akun uji semua role:

1. Jalankan E2E login, review vendor dan profil vendor pada desktop serta mobile (`apps/web/tests`).
2. Uji seluruh alur create/edit/approve/publish/bid/order/receipt/invoice/payment/contract/performance lewat browser sesuai role, termasuk penolakan lintas vendor.
3. Uji upload dan download dokumen pada bucket privat, tautan bertanda tangan, kedaluwarsa, serta verifikasi dokumen.
4. Periksa pengiriman email, cron, backup dan pemulihan PostgreSQL bersama Storage.
5. Uji beban dengan data dan volume yang mewakili produksi, lalu ukur latensi halaman serta endpoint utama.

Jangan gunakan database atau kredensial produksi untuk pengujian destruktif.

## Pemeriksaan koneksi Supabase dan deployment

- Project Supabase terhubung bernama `eprocurement` berisi 11 profil akun uji. Pemeriksaan baca saja menunjukkan 27 tabel publik memakai RLS dan role `anon` serta `authenticated` tidak punya hak SELECT pada tabel tersebut. Bucket `procurement-documents` bersifat privat dan memiliki batas ukuran 20 MB. Tidak ada policy langsung pada `storage.objects`.
- Peringatan keamanan Supabase: [Leaked Password Protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) belum diaktifkan. Pengaturan ini perlu diaktifkan di Supabase Auth.
- Advisor melaporkan 17 foreign key tanpa indeks penutup. Data saat ini kecil; tambah indeks hanya untuk jalur query yang terbukti lambat agar biaya tulis tidak bertambah tanpa manfaat. Advisor juga menandai 10 indeks belum dipakai; jangan hapus berdasarkan statistik singkat saja.
- Advisor mencatat 27 tabel tanpa policy RLS. Ini sesuai arsitektur API saja: akses tabel browser dicabut dan NestJS memakai koneksi backend. Jangan menambah policy publik hanya untuk menghilangkan pemberitahuan tersebut.
- Migrasi `20261227120000_api_only_tables` ada di repository dan efek keamanannya terlihat pada database terhubung, tetapi belum tercatat di `_prisma_migrations` (13 dari 14 migrasi). Jalankan `prisma migrate deploy` dengan koneksi pemilik tabel dalam jadwal rilis untuk menyelaraskan riwayat; jangan memakai seed pada project aktif.
- Deployment Vercel terbaru berstatus `READY`. Pemeriksaan endpoint deployment: `/api/health` menghasilkan 200, `/api/docs` 404, `/api/records/requisitions` tanpa token 401, dan `/login` 200. Ini memeriksa deployment yang sudah ada, bukan perubahan lokal dalam laporan ini.
- Draft PR audit memiliki preview Vercel berstatus `READY`. Pada preview tersebut `/api/health` menghasilkan 200, `/api/docs` 404, dan `/api/records/orders` tanpa token 401. Pengujian role yang login masih memerlukan kata sandi akun uji yang tidak tersedia dalam koneksi ini.
