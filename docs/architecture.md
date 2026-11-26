# Arsitektur Sistem Absensi Digital Siswa

## Struktur Direktori

- `src/app/`: Next.js App Router, mencakup halaman portal dan area tiap peran (`/siswa`, `/guru`, `/wali-kelas`, `/admin`, `/pimpinan`, `/orang-tua`).
- `src/components/`: Komponen UI (`ui/` berbasis shadcn/ui) dan komponen layout responsif (`layout/`).
- `src/lib/`: Utilitas dan modul domain murni (`auth`, `db`, `qr-token`, `attendance-rules`, `recap`).
- `src/server/`: Layanan bisnis sisi server (`services`), penjadwalan/antrean (`jobs` via `pg-boss`), dan adaptor notifikasi (`notifications`).
- `prisma/`: Skema database, migrasi PostgreSQL, dan skrip `seed.ts`.
- `tests/`: Pengujian unit (`unit/` dengan Vitest) dan end-to-end (`e2e/` dengan Playwright).
- `docker/`: Konfigurasi Docker Compose untuk PostgreSQL 16 dan MinIO.
