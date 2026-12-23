# SAFETY PATROL
Monitoring • Inspection • Reporting. PWA (GitHub Pages) + Google Apps Script + Spreadsheet + Drive.

## Instalasi
Gunakan komputer dan satu akun Google milik pengelola.

1. **Spreadsheet**: buat Google Spreadsheet kosong. File > Settings > Time zone: (GMT+07:00) Jakarta. Salin ID dari URL (bagian antara `/d/` dan `/edit`).
2. **Folder Drive**: buat folder untuk foto. Salin ID dari URL (bagian setelah `/folders/`).
3. **Apps Script**: buka script.google.com > New project. Buat 6 file script bernama `Config`, `Database`, `Auth`, `Upload`, `Dashboard`, `Code`, lalu tempel isi file `.gs` yang sesuai. Hapus isi bawaan `Code.gs`. Di Project Settings set time zone Asia/Jakarta.
4. **Script Properties** (Project Settings): tambahkan `SPREADSHEET_ID` dan `DRIVE_FOLDER_ID`. `SECRET` dibuat otomatis.
5. **Siapkan database**: di editor pilih fungsi `setupAwal` > Run > beri izin. Buka Execution log, catat **password admin** (hanya muncul sekali).
6. **Deploy**: Deploy > New deployment > Web app. Execute as: **Me**. Who has access: **Anyone**. Salin URL berakhiran `/exec`.
7. **GitHub**: isi `API_URL` di `config.js` dengan URL tadi. Buat repository, unggah seluruh isi folder `safety-patrol` (index.html harus di akar repository).
8. **GitHub Pages**: Settings > Pages > Deploy from a branch > `main` / root. Tunggu sampai alamat `https://<user>.github.io/<repo>/` aktif.
9. **Pasang di HP**: buka alamat itu di Chrome Android > menu ⋮ > Tambahkan ke layar utama / Instal aplikasi.

Setelah login: ganti password admin (ikon ⚙), isi Master Data (petugas, Team Leader, PT), lalu buat akun petugas dan viewer.

## Penting
- **Jangan bagikan Spreadsheet atau folder Drive** kepada orang yang tidak berwenang. Siapa pun yang bisa membuka Spreadsheet dapat melihat data karyawan sakit dan akun, melewati hak akses aplikasi.
- Foto bersifat privat; aplikasi menampilkannya setelah login. Link foto di Spreadsheet hanya terbuka bagi yang punya akses Drive.
- Sheet kategori (Mesin&peralatan, dst.) berisi rumus. Ubah data lewat aplikasi atau REKAP TEMUAN.
- Aplikasi butuh internet untuk menyimpan. Tidak ada antrean offline.
- Ikon menu dimuat dari unpkg.com (Lucide).

## Memperbarui backend
Jika `setupAwal` versi lama sudah pernah dijalankan: hapus sheet DASHBOARD dan enam sheet kategori, lalu jalankan lagi (data tidak terhapus).

Tempel kode baru, lalu Deploy > Manage deployments > Edit > Version: New version. URL tetap sama.

## Masalah umum
| Gejala | Periksa |
|---|---|
| "Server tidak merespons" | URL di config.js berakhiran /exec, akses deployment "Anyone" |
| "Terjadi kesalahan server" | Menu Executions di Apps Script; Script Properties; setupAwal sudah dijalankan |
| Lupa password admin | Hapus baris admin di sheet PENGGUNA (tampilkan dulu bila perlu), jalankan setupAwal lagi |

## Daftar uji setelah pemasangan
Masuk; simpan temuan dengan foto dari kamera; ubah status; hapus (admin); Form Patrol; lihat sheet kategori dan DASHBOARD terisi; Export Excel; Print/PDF; coba akun Viewer dan Petugas tanpa akses data sakit.
