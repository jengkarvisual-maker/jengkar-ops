## JENGKAR OPS

Aplikasi operasional Rumah Jengkar untuk KPI, absensi, finance, dan monitoring pekerjaan tim.

Fondasi utama:
- Next.js 16 App Router
- TypeScript
- Prisma ORM
- PostgreSQL VPS
- Session login lokal berbasis cookie bertanda tangan
- Tailwind CSS v4
- Dashboard multi-role: Owner, Admin, Karyawan

Domain production:
- `https://ops.rumahjengkar.com`

## Environment

Gunakan `.env.local` untuk development lokal. Production di VPS memakai `.env.local` yang dimuat oleh start script PM2. Aplikasi tidak memakai Supabase atau Vercel untuk auth, database, storage, maupun deployment.

Template ada di `.env.example`:

```bash
DATABASE_URL="postgresql://ops_user:password@127.0.0.1:5432/ops_db?schema=public&connection_limit=5&pool_timeout=20"
DIRECT_URL="postgresql://ops_user:password@127.0.0.1:5432/ops_db?schema=public&connection_limit=5&pool_timeout=20"
AUTH_SECRET="generate-a-long-random-secret-for-signed-session-cookies"
```

Catatan:
- `DATABASE_URL` adalah koneksi runtime aplikasi ke database PostgreSQL VPS.
- `DIRECT_URL` dipakai Prisma untuk operasi schema/migration.
- `AUTH_SECRET` dipakai untuk tanda tangan cookie session lokal. Gunakan nilai panjang dan acak di production.
- Login, session, password hash, dan data aplikasi hanya memakai PostgreSQL VPS. Jangan menambahkan kredensial Supabase atau Vercel ke environment OPS.
- Jangan gunakan file `.env` di root repo. Command utama sengaja diblokir jika `.env` ada.
- Daftar lengkap integrasi dan feature flag tersedia di `.env.example`. Jangan commit nilai production.
- `SALES_ADMIN_INITIAL_PASSWORD` dan `SALES_OWNER_INITIAL_PASSWORD` hanya dipasang saat seed awal portal Sales, lalu harus segera dihapus dari environment.

## Setup Lokal

```bash
npm install
cp .env.example .env.local
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

Buka:
- `http://localhost:3000`

## Seed Akun Awal

Seed menyiapkan user internal dari `lib/constants.ts` dan menyimpan password sebagai hash lokal.

Default password seed:
- `12345678`

Beberapa akun dapat memiliki password awal khusus sesuai definisi di `INITIAL_USERS`.

## Build & Validasi

```bash
npm run typecheck
npm run lint
npm run build
```

## Deploy VPS Hostinger

Production `ops.rumahjengkar.com` berjalan di VPS Hostinger melalui PM2 dan Nginx.

Deployment production harus memakai release bertahap, bukan build langsung di folder aktif:

```bash
# 1. Backup database dan validasi hasil pg_dump.
# 2. Restore backup ke database rehearsal terpisah.
# 3. Jalankan `npx prisma migrate deploy` dan smoke test pada rehearsal.
# 4. Checkout commit release ke folder staging, install, dan build di sana.
# 5. Jalankan migration additive pada production hanya setelah rehearsal lulus.
# 6. Arahkan PM2 ke release staging dan cek HTTP/domain sebelum menghapus release lama.
```

Perintah migration production:

```bash
npx prisma migrate deploy
```

Jangan memakai `prisma db push` di production. Simpan backup terverifikasi dan folder release sebelumnya sampai smoke test selesai agar rollback aplikasi dan database tetap tersedia.

## Catatan Arsitektur

- Route `/dashboard` menampilkan panel berdasarkan role user yang login.
- `proxy.ts` menjaga route login/dashboard/settings berdasarkan cookie session lokal.
- `lib/auth.ts` memvalidasi session lokal dan profil user aktif dari database aplikasi.
- Password disimpan di kolom `User.passwordHash` menggunakan PBKDF2 SHA-256.
- Kolom `User.authUserId` masih ada sebagai data legacy agar migration aman, tetapi tidak dipakai untuk login aktif.
- Portal Sales baru tersedia di `/sales`, memakai role dan session lokal yang sama, dengan akun portal terpisah.
- Integrasi Google Drive memakai OAuth atau service account sesuai environment VPS; file bukti tidak disimpan di Supabase.
