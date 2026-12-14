# UI Redesign OPS

## Arah visual

Referensi utama memakai panel biru abu-abu, sidebar gelap, permukaan berlapis, kartu statistik,
dan navigasi yang tegas. Implementasi OPS mengambil karakter tersebut tanpa menyalin konteks musik,
ilustrasi karakter, atau efek 3D berat.

## Prinsip

- Informasi operasional tetap lebih penting daripada dekorasi.
- Desktop memakai sidebar; mobile memakai drawer dan navigasi bawah.
- Target sentuh minimal 44 px.
- Kontras teks dan status harus tetap jelas.
- Kartu dibuat padat untuk mengurangi scrolling.
- Form, tabel, dan server action tidak diubah selama fase visual.
- Tidak ada perubahan schema database pada fase redesign.

## Token awal

| Token | Nilai | Penggunaan |
| --- | --- | --- |
| Background | `#dce7eb` | Kanvas aplikasi |
| Panel | `#edf4f6` | Panel utama |
| Surface | `#e4eef1` | Area sekunder |
| Sidebar | `#18394d` | Navigasi desktop/mobile |
| Accent | `#197f8f` | Aksi dan highlight |
| Foreground | `#142c3a` | Teks utama |
| Muted | `#607985` | Teks pendukung |

## Inventaris per role

### Owner

- Daily: statistik, kalender Planner, input progress, absensi, worklist, completed work, Stop Card.
- Lembur: monitoring, verifikasi, koreksi, status approval.
- KPI: finance, lock KPI, tren, simulasi bonus.
- Slip Gaji: filter karyawan/bulan, ringkasan, export PDF.
- Sales & Marketing: monitoring dan laporan.
- Reimburst & Add On, Pembayaran, Pengaturan.

### Admin dan Admin Worklist

- Statistik kerja, Planner, tambah worklist, progress, completed list, KPI.
- Admin biasa memiliki akses tambahan sesuai aturan yang sudah berjalan.

### Karyawan

- Dashboard: absensi, worklist hari ini, ringkasan penghasilan, Stop Card.
- Progress Kerja, Lembur, Reimburst & Add On, Sales & Marketing bila diizinkan.

## Urutan migrasi

1. Token global dan layout.
2. Dashboard Owner dan Karyawan.
3. Daily/worklist dan kalender.
4. Absensi dan lembur.
5. Reimburst, Add On, dan pembayaran.
6. KPI dan slip gaji.
7. Sales & Marketing dan pengaturan.
8. Empty, loading, error, modal, PDF/CSV, dan integrasi.

Setiap modul harus lolos desktop 1440 px, tablet 768 px, dan mobile 390 px sebelum modul berikutnya.
