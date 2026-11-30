# Panduan Konfigurasi Firebase — SIPPS

Aplikasi **Sistem Informasi Poin Pelanggaran Siswa (SIPPS)** telah terhubung dengan konfigurasi Firebase pada berkas `firebase-applet-config.json` serta skema keamanan pada `firestore.rules` dan `firebase-blueprint.json`.

## 1. Struktur Konfigurasi
- **Konfigurasi SDK**: `firebase-applet-config.json` (dibaca oleh `src/lib/firebase.ts`).
- **Autentikasi**: Firebase Authentication (Google Sign-In).
- **Database**: Cloud Firestore (`ai-studio-12152eea-a938-4fb3-82b5-39cd15067508`).
- **Penyimpanan Berkas**: Firebase Storage untuk unggahan logo sekolah dan bukti pendukung pelanggaran.
- **Aturan Keamanan**: `firestore.rules` (mengatur RBAC `super_admin`, `admin_kesiswaan`, `guru`, `wali_kelas` serta proteksi append-only untuk `auditLogs`).

## 2. Langkah Menjalankan di Lingkungan Sekolah
1. **Login Super Admin Pertama**: Masuk menggunakan akun Google utama (`iwan873@guru.sma.belajar.id`) yang otomatis terotorisasi sebagai `super_admin`.
2. **Inisialisasi Data Awal**: Jika database masih kosong, klik tombol **Muat Data Awal Sekolah** di Dashboard atau menu *Pengaturan → Identitas Sekolah*.
3. **Menambahkan Akun Guru & Wali Kelas**: Buka *Pengaturan → Pengguna dan Hak Akses*, masukkan email Google sekolah masing-masing guru, pilih perannya (`admin_kesiswaan`, `guru`, atau `wali_kelas`), lalu simpan. Saat guru tersebut masuk dengan Google, perannya otomatis diterapkan.
4. **Mode Pengujian Lokal (Simulasi)**: Tersedia secara terpisah di halaman login untuk menguji seluruh alur 4 peran tanpa mengubah data produksi Firestore.
