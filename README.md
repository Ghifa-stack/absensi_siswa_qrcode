# Sistem Absensi Digital Siswa

Aplikasi web responsif (_mobile-first_) untuk menggantikan absensi manual sekolah dengan absensi QR Code dinamis dan rekap kehadiran otomatis.

## Prasyarat

- Node.js 20+ (disarankan Node 22+) & npm
- Docker Desktop (atau PostgreSQL 16 + object storage S3-compatible)

## Menjalankan Proyek dari Nol

1. **Salin konfigurasi environment**

   ```bash
   cp .env.example .env
   ```

   _(Di Windows PowerShell: `Copy-Item .env.example .env`)_

2. **Pasang dependensi**

   ```bash
   npm install
   ```

3. **Jalankan PostgreSQL 16 & MinIO via Docker Compose**

   ```bash
   npm run db:up
   ```
   - PostgreSQL berjalan di `localhost:5432`
   - MinIO S3 API berjalan di `localhost:9000` dan Console di `localhost:9001`

4. **Jalankan migrasi Prisma & isi data awal (seed)**

   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```

5. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

## Akun Uji Lokal (Seed)

Seluruh akun contoh hasil `npm run db:seed` memakai kata sandi default: **`Sekolah123!`**

- **Admin**: `admin@sekolah.sch.id`
- **Pimpinan**: `kepsek@sekolah.sch.id`
- **Wali Kelas**: `198001012005011001` / `198205142008012002`
- **Guru Mapel**: `198709222011011003`
- **Siswa**: `2026001` s.d. `2026030`
- **Orang Tua**: `orangtua1@contoh.sch.id` / `orangtua2@contoh.sch.id`

## Skrip yang Tersedia

- `npm run dev` — Menjalankan server pengembangan Next.js
- `npm run build` — Build produksi Next.js
- `npm run lint` — Menjalankan ESLint
- `npm run typecheck` — Pemeriksaan TypeScript (`tsc --noEmit`)
- `npm run format:check` — Pemeriksaan format Prettier
- `npm run test` — Menjalankan unit test dengan Vitest
- `npm run db:migrate` — Menjalankan migrasi database Prisma (`dev`)
- `npm run db:seed` — Mengisi data dummy awal ke database
- `npm run db:up` / `npm run db:down` — Menyalakan / menghentikan container Docker
