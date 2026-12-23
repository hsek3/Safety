# Tahap 1 & 2 - Analisis dan Desain

Sumber: PDF cetakan (46 halaman) dan file .xlsx "Form Patrol November 2026".
Hasil pemeriksaan .xlsx: tidak ada rumus (angka dashboard diketik manual), 12 sheet terlihat, dua versi Form Patrol (yang dipakai: "FORM PATROL " landscape),
validasi status "Ok,Progress" di Rekap dan "OPEN,PROGRESS,CLOSED" di sheet kategori (isinya ok / Progres). Sel B10-B13 dan baris TOTAL dashboard kosong di file ini; dilengkapi dari PDF.

## Bagian pada contoh
| Bagian | Halaman | Kolom |
|---|---|---|
| Dashboard | 1-2 | No, Kategori Patrol, Total Temuan, Selesai (OK), Proses / PR, % Completion |
| Rekap Temuan | 3-6 | Tanggal, Kategori, Divisi, Area / Lokasi, Temuan / Kondisi, Potensi Bahaya, Tindakan Perbaikan / Rekomendasi, Team Leader / PIC, Status / Progress |
| 6 form kategori | 7-13 | No, Tanggal, Bagian, Temuan, Potensi Bahaya, Tindakan Perbaikkan, Before, After, Status |
| Form Patrol | 14 | No, Kategori, Poin, Temuan / Lokasi, Potensi Bahaya, Tindakan / Rekomendasi, PIC |
| Aktivitas Harian | 15-41 | Tanggal, Jam Kerja, Aktivitas Utama, Area / Fokus, Output, Dokumentasi, Status |
| Karyawan Sakit | 42-44 | No, Hari / Tanggal, Jam, Nama, Bagian, PT, Tensi, Keluhan, Status Akhir |
| Safety Talk | 45-46 | No, Tanggal, Bagian, Shift, Materi, Dokumentasi |

## Ketidaksesuaian pada contoh
- Dashboard menampilkan Total 3, Selesai 4, Proses -1, 133,3%, sedangkan tabelnya Total 1. Aplikasi menghitung semua angka dari satu sumber.
- Judul periode tidak seragam (September, Agustus, data November). Aplikasi memakai periode filter.
- Temuan Forklift dan K3 ada di form kategori tetapi tidak ada di Rekap Temuan.
- Kolom Status pada Aktivitas Harian kosong. Aplikasi memakai: Selesai / Progress.
- Halaman 9 memuat versi lain Form Patrol. Aplikasi memakai versi halaman 14.
- Nama kategori berbeda antar halaman ("Bahan", "Material"). Aplikasi memakai enam nama dari permintaan.

## Relasi data
    FORM PATROL (hasil OK/Temuan) --ID Temuan--> REKAP TEMUAN <-- input manual / Manpower
    REKAP TEMUAN --rumus QUERY--> 6 sheet kategori
    REKAP TEMUAN, FORM PATROL, AKTIVITAS, SAKIT, TALK --> DASHBOARD
    MASTER DATA --> dropdown aplikasi

Temuan hanya disimpan sekali (REKAP TEMUAN). Sheet kategori adalah tampilan otomatis: jangan mengetik di dalamnya.

Sheet tambahan di luar daftar: PENGGUNA (akun dan hak akses).
Kolom teknis di belakang kolom laporan: Foto, ID, Username, Petugas, Timestamp, Diubah.

## Hak akses
| Aksi | Admin | Petugas | Viewer |
|---|---|---|---|
| Dashboard dan laporan | ya | ya | ya |
| Input data dan foto | ya | ya | tidak |
| Ubah data | semua | buatan sendiri | tidak |
| Tindak lanjut temuan orang lain (status, tindakan, foto After) | ya | ya | tidak |
| Hapus, master data, pengguna | ya | tidak | tidak |
| Data karyawan sakit | jika dicentang | jika dicentang | tidak |
