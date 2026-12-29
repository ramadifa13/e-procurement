# Manual Book / User Guide E-Procurement

## Ringkasan

E-Procurement membantu tim mengelola perencanaan, permintaan, sourcing, tender, evaluasi, kontrak, penerimaan, invoice, dan kinerja vendor dalam satu workspace. Login menggunakan email dan password yang dibuat untuk akun tersebut. Menu yang tampil mengikuti role dan izin akun.

## Login dan navigasi

1. Buka `/login`, masukkan email dan password, lalu pilih **Sign in**.
2. Setelah login, buka Dashboard untuk melihat ringkasan dan item yang memerlukan perhatian.
3. Gunakan sidebar untuk membuka modul. Pada desktop, pencarian navigasi dapat dibuka dengan `Ctrl+K` atau `Cmd+K`.
4. Ikon lonceng membuka Notifications. Pilih Sign out untuk mengakhiri sesi.

## Menu utama

| Menu | Kegunaan |
| --- | --- |
| Dashboard | Ringkasan aktivitas dan item yang menunggu tindakan sesuai role. |
| Procurement Planning | Melihat alokasi anggaran, rencana, komitmen, realisasi, dan sisa anggaran per tahun/divisi/sumber dana. |
| Purchase Requisitions | Membuat dan menindaklanjuti permintaan pengadaan; status dan persetujuan mengikuti konfigurasi workflow. |
| E-Sourcing & RFQ | Menyiapkan permintaan penawaran dan mengelola proses sourcing. |
| E-Tendering | Menyiapkan dan memantau proses tender dan dokumen terkait. |
| Bid Evaluation | Memeriksa serta menilai penawaran sesuai akses panitia/evaluator. |
| Purchase Orders | Menindaklanjuti pesanan pembelian yang disetujui. |
| Contracts | Mengelola data kontrak dan dokumen legal yang terkait. |
| Goods & Service Receipt | Mencatat penerimaan barang atau jasa terhadap pesanan. |
| Invoices | Memeriksa invoice, pencocokan terhadap proses pengadaan, dan tindak lanjut pembayaran sesuai hak Finance. |
| Vendor Performance | Mencatat penilaian performa pemasok berdasarkan dimensi penilaian dan bobot yang tersedia. |
| Vendors | Melihat, mendaftarkan, dan mengelola data vendor sesuai role. |
| Reports | Melihat laporan sesuai hak akses. |
| Administration | Mengelola konfigurasi aplikasi, user, dan data referensi sesuai izin. |
| Notifications | Melihat pemberitahuan dalam aplikasi. |

## Alur kerja contoh

### 1. Permintaan sampai persetujuan

1. Requester membuka **Purchase Requisitions**, membuat permintaan, mengisi divisi/kategori, rincian kebutuhan, dan dokumen pendukung yang diminta.
2. Simpan draft jika belum siap, lalu submit untuk masuk ke alur review.
3. Approver yang ditunjuk membuka item pada Dashboard atau modul terkait, memeriksa detail/dokumen, lalu memilih tindakan yang tersedia: approve, reject, atau meminta revisi.
4. Pemilik permintaan menindaklanjuti revisi sampai status berubah sesuai workflow.

### 2. RFQ, tender, dan evaluasi

1. Procurement Officer menyiapkan proses sourcing/RFQ dari kebutuhan yang akan dibeli.
2. Lengkapi spesifikasi, tanggal, persyaratan, undangan/vendor sasaran, dan berkas pendukung sebelum publikasi.
3. Vendor dengan akun yang berhak mengirimkan penawaran pada proses yang tersedia.
4. Tender Committee/role evaluator memeriksa penawaran dan mengisi evaluasi.
5. Procurement Manager/approver menindaklanjuti hasil sesuai konfigurasi persetujuan.

### 3. Pesanan, kontrak, penerimaan, dan invoice

1. Setelah pemilihan disetujui, buat atau tindak lanjuti Purchase Order.
2. Legal menambahkan dan memeriksa dokumen kontrak sesuai hak akses.
3. Warehouse mencatat penerimaan barang/jasa terhadap pesanan dan melaporkan selisih bila ada.
4. Finance memeriksa invoice dan data pendukung; penyelesaian pembayaran mengikuti status dan kewenangan Finance.
5. Penilaian Vendor Performance dapat dibuat setelah ada transaksi yang layak dinilai.

## Ringkasan role

Hak akses tepatnya ditentukan oleh aplikasi dan konfigurasi akun. Secara umum:

- **Super Admin:** akses administrasi tertinggi, konfigurasi, dan pengelolaan akun.
- **Requester:** membuat dan melihat permintaan miliknya/divisinya.
- **Procurement Officer:** menangani perencanaan/pengadaan, sourcing, dan proses vendor sesuai izin.
- **Procurement Manager:** meninjau proses dan persetujuan serta melihat laporan yang diizinkan.
- **Tender Committee:** memeriksa dan mengevaluasi proses tender.
- **Finance:** menangani invoice, realisasi, dan tugas keuangan yang tersedia.
- **Warehouse:** memproses penerimaan barang/jasa.
- **Legal:** menangani dokumen kontrak/legal.
- **Management:** memantau ringkasan/laporan yang diizinkan.
- **Auditor:** membaca data dan laporan audit sesuai kebijakan akses.
- **Vendor:** mengelola profil perusahaan dan mengikuti kesempatan sourcing/tender yang diundang atau tersedia.

## Lampiran dokumen dan data demo

Ikuti format serta batas file yang diterima aplikasi. Bucket dokumen production harus private; unduh/unggah file dilakukan melalui link bertanda tangan. Akun demo adalah akun bersama untuk evaluasi produk, sehingga data yang dimasukkan dapat dilihat atau diubah oleh pengguna demo lain. Jangan memasukkan data asli.

## Bantuan

Untuk masalah instalasi atau bug aplikasi, kirim deskripsi langkah untuk mengulang masalah, role yang digunakan, halaman terkait, waktu kejadian, dan screenshot yang tidak memuat password/token. Kontak penjual: `ramadifa.putra@gmail.com`.
