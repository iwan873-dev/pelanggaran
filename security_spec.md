# Spesifikasi Keamanan Firestore — SIPPS

## 1. Invarian Data Utama (Data Invariants)
1. **Identitas Pengguna & Anti-Eskalasi Hak**: Pengguna biasa tidak pernah dapat mengubah field `role`, `isActive`, atau `uid` pada dokumen `/users/{userId}` miliknya sendiri. Hanya `super_admin` (termasuk bootstrap admin `iwan873@guru.sma.belajar.id` yang terverifikasi) yang berhak mengelola peran dan status akun.
2. **Isolasi PII Siswa**: Data siswa (`/students/{studentId}`) dan pembinaan (`/coachingRecords/{coachingId}`) hanya boleh dibaca oleh staf sekolah terautentikasi dan terverifikasi (`super_admin`, `admin_kesiswaan`, `guru`, atau `wali_kelas` kelas bersangkutan). Wali kelas dibatasi hanya pada siswa di kelas tanggung jawabnya.
3. **Integritas Master Pelanggaran**: `guru` dan `wali_kelas` dilarang membuat, mengubah, atau menghapus `/violationsMaster`. Hanya `super_admin` yang mengelola tata tertib master.
4. **Snapshot Pelanggaran & Kepemilikan Pencatat**: Transaksi `/violationRecords/{recordId}` harus memiliki `recorderUserId == request.auth.uid` saat dibuat (kecuali `super_admin`/`admin_kesiswaan`), `pointsSnapshot >= 0`, dan `createdAt == request.time`.
5. **Audit Log Append-Only**: Koleksi `/auditLogs/{logId}` hanya mengizinkan `create` oleh pengguna terautentikasi dengan `actorUserId == request.auth.uid`. Operasi `update` dan `delete` diblokir secara mutlak untuk semua peran.
6. **Validasi ID & Ukuran String**: Seluruh parameter path ID divalidasi dengan `isValidId()` (`^[a-zA-Z0-9_\-]+$`, maks 128 karakter) dan setiap string memiliki batas `.size()` eksplisit untuk mencegah resource poisoning.

## 2. "Dirty Dozen" Payloads (Uji Penetrasi Keamanan)
1. **Privilege Escalation on User Create**: `{ uid: "attacker", email: "a@school.id", role: "super_admin", ... }` oleh non-admin → `PERMISSION_DENIED`.
2. **Shadow Update / Ghost Field on Student**: Update siswa dengan tambahan field tersembunyi `{ ..., isAdminBypass: true }` → `PERMISSION_DENIED` (`hasOnly` & `isValidStudent` menolak).
3. **Email Spoofing (`email_verified: false`)**: Token dengan email `iwan873@guru.sma.belajar.id` namun `email_verified: false` mencoba akses admin → `PERMISSION_DENIED`.
4. **Master Violation Tampering by Guru**: User dengan peran `guru` mencoba `update` bobot poin pada `/violationsMaster/v1` → `PERMISSION_DENIED`.
5. **Audit Log Forgery**: User mencoba `update` atau `delete` pada `/auditLogs/log1` untuk menghapus jejak → `PERMISSION_DENIED`.
6. **Audit Log Actor Spoofing**: User A mencoba `create` audit log dengan `actorUserId: "user_B"` → `PERMISSION_DENIED`.
7. **Violation Recorder Spoofing**: `guru` mencoba membuat `violationRecords` dengan `recorderUserId: "guru_lain"` → `PERMISSION_DENIED`.
8. **Negative / Poisoned Point Snapshot**: Mencatat pelanggaran dengan `pointsSnapshot: -50` atau `pointsSnapshot: 999999` → `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Mengirim `createdAt: "2020-01-01"` alih-alih `request.time` → `PERMISSION_DENIED`.
10. **Path ID Poisoning**: Menulis ke `/students/..invalid..id..` atau ID sepanjang 1500 karakter → `PERMISSION_DENIED`.
11. **Terminal State Bypass on Promotion**: Mengubah `promotionTransactions` yang sudah berstatus `Dibatalkan` oleh non-admin → `PERMISSION_DENIED`.
12. **Unauthenticated / Blanket List Scrape**: Pengguna anonim atau tidak terverifikasi mencoba `list` pada `/students` atau `/users` → `PERMISSION_DENIED`.
