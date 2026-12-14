# Pengembangan Lokal OPS

Dokumen ini menyiapkan lingkungan lokal yang terpisah penuh dari VPS production.

## 1. PostgreSQL lokal

PostgreSQL 16 sudah terpasang sebagai service Windows. Masuk ke `psql` menggunakan password akun
`postgres` yang dibuat saat instalasi, kemudian jalankan:

```sql
CREATE ROLE ops_local_user WITH LOGIN PASSWORD 'ganti-dengan-password-lokal';
CREATE DATABASE ops_local OWNER ops_local_user;
GRANT ALL PRIVILEGES ON DATABASE ops_local TO ops_local_user;
```

Jangan memakai kredensial database VPS pada komputer lokal.

## 2. Environment

Salin `.env.example` menjadi `.env.local`, lalu sesuaikan password PostgreSQL lokal. Gunakan:

```dotenv
DATABASE_URL="postgresql://ops_local_user:PASSWORD_LOKAL@127.0.0.1:5432/ops_local?schema=public&connection_limit=5&pool_timeout=20"
DIRECT_URL="postgresql://ops_local_user:PASSWORD_LOKAL@127.0.0.1:5432/ops_local?schema=public&connection_limit=5&pool_timeout=20"
AUTH_SECRET="rahasia-lokal-minimal-32-karakter"
UI_PREVIEW_ENABLED="true" # opsional saat dev, wajib bila preview dibutuhkan pada build production lokal
```

## 3. Schema dan data contoh

```powershell
npm install
npm run db:generate
npm run db:push
npm run db:seed
```

Seed hanya ditujukan ke database lokal. Pastikan URL berisi `127.0.0.1` dan database `ops_local`
sebelum menjalankannya.

## 4. Menjalankan aplikasi

```powershell
npm run dev
```

- Aplikasi: `http://localhost:3000`
- Preview UI tanpa database: `http://localhost:3000/ui-preview`
- Preview karyawan: `http://localhost:3000/ui-preview?role=employee`

`/ui-preview` otomatis tersedia pada `next dev`. Pada mode production, route menghasilkan 404 kecuali
`UI_PREVIEW_ENABLED` secara eksplisit bernilai `true`.

## 5. Verifikasi sebelum commit

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

Tidak ada deployment VPS dari branch redesign sampai prototype dan pengujian lokal disetujui.
