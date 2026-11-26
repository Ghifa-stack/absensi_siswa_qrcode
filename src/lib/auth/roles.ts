export type UserRole = "SISWA" | "GURU" | "WALI_KELAS" | "ADMIN" | "PIMPINAN" | "ORANG_TUA";

export interface RolePortalMeta {
  role: UserRole;
  label: string;
  href: string;
  description: string;
}

export const ROLE_PORTALS: readonly RolePortalMeta[] = [
  {
    role: "SISWA",
    label: "Siswa",
    href: "/siswa",
    description: "Pindai QR absensi, lihat riwayat kehadiran, dan ajukan izin atau sakit.",
  },
  {
    role: "GURU",
    label: "Guru",
    href: "/guru",
    description: "Buka sesi absensi kelas, tampilkan QR dinamis, dan pantau kehadiran langsung.",
  },
  {
    role: "WALI_KELAS",
    label: "Wali Kelas",
    href: "/wali-kelas",
    description: "Kelola persetujuan izin/sakit, koreksi absensi kelas, dan pantau rekap siswa.",
  },
  {
    role: "ADMIN",
    label: "Admin / Tata Usaha",
    href: "/admin",
    description:
      "Kelola data master pengguna, kelas, jadwal, tahun ajaran, dan pengaturan sekolah.",
  },
  {
    role: "PIMPINAN",
    label: "Pimpinan / BK",
    href: "/pimpinan",
    description: "Pantau dasbor eksekutif kehadiran sekolah, tren kelas, dan peringatan dini.",
  },
  {
    role: "ORANG_TUA",
    label: "Orang Tua",
    href: "/orang-tua",
    description: "Pantau kehadiran anak secara berkala dan terima ringkasan ketidakhadiran.",
  },
] as const;
