"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Calendar, CheckCircle2, Clock, Loader2, QrCode, User } from "lucide-react";
import { DAY_OF_WEEK_LABELS } from "@/lib/attendance-rules/time";
import { apiFetch } from "@/lib/http/client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface StudentScheduleItem {
  scheduleId: string;
  startTime: string;
  endTime: string;
  subject: { id: string; name: string; code: string | null };
  teacherName: string;
  session: {
    id: string;
    status: "OPEN" | "CLOSED";
    openedAt: string;
    closedAt: string | null;
    lateToleranceMinutes: number;
  } | null;
  myAttendance: {
    id: string;
    status: "HADIR" | "TERLAMBAT" | "IZIN" | "SAKIT" | "ALPA";
    scannedAt: string | null;
    method: string;
  } | null;
}

interface StudentTodayResponse {
  student: { id: string; nis: string; className: string };
  clock: { dateString: string; dayOfWeek: number; timeString: string; timezone: string };
  items: StudentScheduleItem[];
}

function formatTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function StudentTodayDashboard() {
  const todayQuery = useQuery({
    queryKey: ["siswa-today-schedules"],
    queryFn: () => apiFetch<StudentTodayResponse>("/api/siswa/schedules/today"),
    refetchInterval: 15_000,
  });

  if (todayQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Memuat jadwal dan sesi hari ini...
      </div>
    );
  }

  if (todayQuery.isError || !todayQuery.data) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {todayQuery.error instanceof Error
          ? todayQuery.error.message
          : "Gagal memuat jadwal hari ini."}
      </div>
    );
  }

  const { student, clock, items } = todayQuery.data;
  const dayLabel = DAY_OF_WEEK_LABELS[clock.dayOfWeek] ?? "";
  const openSessionsCount = items.filter(
    (item) => item.session?.status === "OPEN" && !item.myAttendance
  ).length;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Kelas {student.className}</Badge>
              <Badge variant="secondary" className="gap-1">
                <Calendar className="size-3.5" />
                {dayLabel}, {clock.dateString}
              </Badge>
            </div>
            <Badge variant="secondary" className="gap-1">
              <Clock className="size-3.5" />
              {clock.timeString} ({clock.timezone})
            </Badge>
          </div>
          <CardTitle className="text-xl">Beranda Siswa</CardTitle>
          <CardDescription>
            {openSessionsCount > 0
              ? `Ada ${openSessionsCount} sesi absensi terbuka yang menunggu scan Anda.`
              : "Pantau jadwal pelajaran hari ini dan status kehadiran Anda."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/siswa/scan"
            className={cn(buttonVariants({ size: "lg" }), "min-h-12 w-full gap-2 sm:w-auto")}
          >
            <QrCode className="size-5" />
            <span>Buka Scan QR Absensi</span>
          </Link>
        </CardContent>
      </Card>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Tidak ada jadwal pelajaran untuk kelas {student.className} pada hari {dayLabel}.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => {
            const isOpen = item.session?.status === "OPEN";
            const recorded = item.myAttendance;

            return (
              <Card key={item.scheduleId} className="flex flex-col justify-between">
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                      <Clock className="size-3.5" />
                      {item.startTime} – {item.endTime}
                    </span>

                    {recorded ? (
                      <Badge
                        variant={
                          recorded.status === "HADIR"
                            ? "default"
                            : recorded.status === "TERLAMBAT"
                              ? "secondary"
                              : "outline"
                        }
                        className="gap-1"
                      >
                        <CheckCircle2 className="size-3" />
                        {recorded.status}
                      </Badge>
                    ) : isOpen ? (
                      <Badge>Sesi Terbuka</Badge>
                    ) : item.session?.status === "CLOSED" ? (
                      <Badge variant="secondary">Sesi Ditutup</Badge>
                    ) : (
                      <Badge variant="outline">Belum Dibuka</Badge>
                    )}
                  </div>

                  <CardTitle className="text-lg">{item.subject.name}</CardTitle>
                  <CardDescription className="inline-flex items-center gap-1.5">
                    <User className="size-3.5" />
                    <span>{item.teacherName}</span>
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  {recorded ? (
                    <p className="text-xs text-muted-foreground">
                      Tercatat <strong>{recorded.status}</strong>
                      {recorded.scannedAt
                        ? ` pukul ${formatTime(recorded.scannedAt, clock.timezone)}`
                        : ""}
                    </p>
                  ) : isOpen ? (
                    <Link
                      href="/siswa/scan"
                      className={cn(
                        buttonVariants({ variant: "default" }),
                        "min-h-11 w-full gap-2"
                      )}
                    >
                      <QrCode className="size-4" />
                      <span>Scan QR Sekarang</span>
                    </Link>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {item.session?.status === "CLOSED"
                        ? "Sesi absensi sudah berakhir."
                        : "Menunggu guru membuka sesi absensi."}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
