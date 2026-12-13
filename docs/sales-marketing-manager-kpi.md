# Sales & Marketing Manager KPI

Dokumen ini menjelaskan pembaruan tab **Sales & Marketing** OPS untuk KPI manager marketing, KPI sales, bukti Google Drive, dan arsip data lama.

## Ringkasan

- Tampilan utama tab Sales & Marketing memakai sistem KPI Manager baru.
- Data Sales & Marketing lama tetap tersimpan dan ditampilkan sebagai **Arsip Sales & Marketing Lama** khusus Owner.
- Migration bersifat additive: hanya menambah enum dan tabel baru.
- Tidak ada data lama yang dihapus atau dimigrasikan paksa.

## Tabel Baru

- `SalesMarketingManagerAssignment`: mapping manager ke brand, memakai `userId` yang sudah ada.
- `SalesMarketingManagerDailyReport`: laporan KPI Marketing per manager, brand, dan tanggal.
- `SalesMarketingManagerDailyDetail`: detail 8 kategori KPI harian.
- `SalesMarketingManagerAttachment`: metadata bukti KPI dan kontrak.
- `SalesMarketingSalesDeal`: dealing sales/kontrak.

Migration: `prisma/migrations/2026092201_add_sales_marketing_manager_kpi/migration.sql`.

## Mapping Manager

Default mapping yang disediakan:

| Manager | Brand |
| --- | --- |
| Cepik/Cepi | Rumah Jengkar / Internal |
| Yongki | Jengkar Media |
| Ndog/Ilham | thephotoworks |
| Zaka | PhotoHomeStudio |
| Nuz | Bliss by Puy |
| Nandha/Nanda/Vernandha | Waju Attire |

Mapping disimpan di database melalui `SalesMarketingManagerAssignment`, bukan hard-code runtime UI. Tombol **Sinkron assignment manager** di dashboard Owner akan mencari user aktif berdasarkan email/alias yang sudah ada dan tidak membuat user baru.

## Tanggal Aktivasi

Gunakan env:

```bash
SALES_MARKETING_MANAGER_KPI_ACTIVATION_DATE=2026-09-01
```

Data sebelum tanggal aktivasi tidak dihitung sebagai kegagalan KPI baru.

## Google Drive

Upload menggunakan service `lib/google-drive.ts` yang sudah ada. File baru ditempatkan di struktur:

```text
SALES & MARKETING/
└── KPI MANAGER/
    └── [Nama Manager]/
        └── [Tahun]/
            └── [Nomor Bulan - Nama Bulan]/
                └── [YYYY-MM-DD]/
                    ├── Posting Instagram/
                    ├── Posting Threads/
                    ├── Comment Instagram/
                    ├── Comment Threads/
                    ├── Reply Comment/
                    ├── Repost Instagram Story/
                    ├── Approaching/
                    ├── Follow Up/
                    └── Kontrak Sales/
```

Env yang dibutuhkan untuk upload sungguhan:

```bash
GOOGLE_DRIVE_FOLDER_ID=...
GOOGLE_DRIVE_MAX_UPLOAD_MB=10
GOOGLE_SERVICE_ACCOUNT_JSON_BASE64=...
# atau OAuth:
GOOGLE_OAUTH_CLIENT_ID=...
GOOGLE_OAUTH_CLIENT_SECRET=...
GOOGLE_OAUTH_REFRESH_TOKEN=...
```

Untuk lokal tanpa credential:

```bash
GOOGLE_DRIVE_UPLOAD_MODE=mock
```

Mock tidak mengunggah file ke Drive dan menghasilkan URL `mock-drive://...` untuk uji alur.

## Menjalankan Lokal

Pastikan `.env.local` tidak mengarah ke database production. Jika masih mengarah ke Supabase/production lama, jangan jalankan migration.

```bash
npx prisma validate
npx prisma generate
npx prisma migrate dev
npm run dev
```

Seed contoh opsional:

```bash
OPS_SEED_SALES_MARKETING_MANAGER_KPI=1 npx tsx scripts/seed-sales-marketing-manager-kpi.ts
```

Seed ini menolak berjalan jika `NODE_ENV=production`.

## Test

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Rollback

Karena migration additive, rollback aman secara aplikasi adalah:

1. Matikan penggunaan tab baru lewat kode/feature branch.
2. Jangan hapus data lama.
3. Jika perlu rollback database di lingkungan non-production, drop tabel baru dengan backup terlebih dahulu:
   - `SalesMarketingManagerAttachment`
   - `SalesMarketingManagerDailyDetail`
   - `SalesMarketingSalesDeal`
   - `SalesMarketingManagerDailyReport`
   - `SalesMarketingManagerAssignment`
4. Jangan menjalankan drop di production tanpa backup dan approval eksplisit.

## Checklist Sebelum Production

- Backup database VPS.
- Verifikasi `DATABASE_URL` mengarah ke database VPS yang benar.
- Verifikasi folder Drive utama dan izin service account/OAuth.
- Jalankan migration di staging/lokal terlebih dahulu.
- Jalankan smoke test login Owner, manager, dan karyawan biasa.
- Cek upload file valid dan invalid.
- Cek arsip lama tetap read-only.
- Baru setelah lolos, deploy ke VPS.
