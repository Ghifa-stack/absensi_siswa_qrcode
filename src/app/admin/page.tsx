import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarRange,
  FileSpreadsheet,
  GraduationCap,
  History,
  School,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default async function AdminPage() {
  const user = await requirePageAuth(["ADMIN"]);

  const [
    studentCount,
    teacherCount,
    classCount,
    subjectCount,
    scheduleCount,
    parentCount,
    activeYear,
    recentLogs,
  ] = await Promise.all([
    prisma.student.count(),
    prisma.teacher.count(),
    prisma.class.count(),
    prisma.subject.count(),
    prisma.schedule.count(),
    prisma.parent.count(),
    prisma.academicYear.findFirst({ where: { isActive: true } }),
    prisma.auditLog.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { name: true } } },
    }),
  ]);

  const cards = [
    {
      title: "Data Siswa",
      value: `${studentCount} siswa`,
      description: "Kelola akun siswa, NIS, penempatan kelas, dan sesi perangkat.",
      href: "/admin/siswa",
      icon: GraduationCap,
    },
    {
      title: "Data Guru & Wali Kelas",
      value: `${teacherCount} guru`,
      description: "Kelola akun guru pengajar, NIP, dan status wali kelas.",
      href: "/admin/guru",
      icon: UserCheck,
    },
    {
      title: "Kelas & Wali Kelas",
      value: `${classCount} kelas`,
      description: "Atur daftar kelas per tahun ajaran serta penunjukan wali kelas.",
      href: "/admin/kelas",
      icon: School,
    },
    {
      title: "Mata Pelajaran",
      value: `${subjectCount} mapel`,
      description: "Kelola daftar mata pelajaran dan kode mata pelajaran.",
      href: "/admin/mapel",
      icon: BookOpen,
    },
    {
      title: "Jadwal Pelajaran",
      value: `${scheduleCount} jadwal`,
      description: "Atur jadwal mengajar per kelas dan deteksi bentrok otomatis.",
      href: "/admin/jadwal",
      icon: CalendarClock,
    },
    {
      title: "Tahun Ajaran",
      value: activeYear ? activeYear.name : "Belum ada aktif",
      description: "Atur periode tahun ajaran dan tentukan tahun ajaran aktif.",
      href: "/admin/tahun-ajaran",
      icon: CalendarRange,
    },
    {
      title: "Orang Tua & Relasi",
      value: `${parentCount} orang tua`,
      description: "Kelola akun orang tua dan hubungkan relasi dengan siswa.",
      href: "/admin/orang-tua",
      icon: Users,
    },
    {
      title: "Impor Massal Excel/CSV",
      value: "Siswa & Guru",
      description: "Unduh template, pratinjau validasi, dan buat akun otomatis.",
      href: "/admin/impor",
      icon: FileSpreadsheet,
    },
    {
      title: "Pengaturan Sekolah",
      value: "Identitas & Aturan",
      description: "Ubah nama sekolah, logo, zona waktu, toleransi, dan ambang hadir.",
      href: "/admin/pengaturan",
      icon: Settings,
    },
  ];

  return (
    <AuthenticatedShell roleLabel="Dasbor Admin / Tata Usaha" currentPath="/admin" user={user}>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline">ADMIN</Badge>
              <Badge variant="secondary">
                Tahun Ajaran Aktif: {activeYear ? activeYear.name : "Belum dipilih"}
              </Badge>
            </div>
            <CardTitle className="text-xl">Selamat Datang, {user.name}</CardTitle>
            <CardDescription>
              Kelola seluruh data master sekolah, impor akun massal, pengaturan sekolah, serta
              pantau jejak audit perubahan data.
            </CardDescription>
          </CardHeader>
        </Card>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.href} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardDescription>{item.title}</CardDescription>
                    <Icon className="size-4 text-primary" />
                  </div>
                  <CardTitle className="text-lg">{item.value}</CardTitle>
                  <p className="text-xs text-muted-foreground">{item.description}</p>
                </CardHeader>
                <CardContent className="pt-2">
                  <Link
                    href={item.href}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "min-h-11 w-full justify-between"
                    )}
                  >
                    <span>Kelola</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-primary" />
                <span>Aktivitas Audit Terbaru</span>
              </CardTitle>
              <CardDescription>5 perubahan data master terakhir</CardDescription>
            </div>
            <Link
              href="/admin/audit-log"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "min-h-11")}
            >
              Lihat Semua
            </Link>
          </CardHeader>
          <CardContent>
            {recentLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada catatan perubahan data master.
              </p>
            ) : (
              <ul className="space-y-2">
                {recentLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-col justify-between gap-1 rounded-lg border bg-background px-3 py-2 text-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <span className="font-medium">{log.actor.name}</span>{" "}
                      <span className="text-muted-foreground">• {log.reason}</span>
                    </div>
                    <Badge variant="outline" className="w-fit text-xs">
                      {log.entity} • {log.action}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </AuthenticatedShell>
  );
}
