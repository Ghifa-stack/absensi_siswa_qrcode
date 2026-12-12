"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Clock, Loader2, Play, QrCode, Users } from "lucide-react";
import { DAY_OF_WEEK_LABELS } from "@/lib/attendance-rules/time";
import { apiFetch } from "@/lib/http/client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface TodayScheduleItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  class: {
    id: string;
    name: string;
    _count: { students: number };
  };
  subject: {
    id: string;
    name: string;
    code: string | null;
  };
  todaySession: {
    id: string;
    status: "OPEN" | "CLOSED";
    openedAt: string;
    closedAt: string | null;
    lateToleranceMinutes: number;
  } | null;
  canOpenOrResume: boolean;
  actionType: "CREATE" | "RESUME" | null;
  blockedReason: string | null;
}

interface TodaySchedulesResponse {
  clock: {
    dateString: string;
    dayOfWeek: number;
    timeString: string;
    timezone: string;
  };
  defaultLateToleranceMinutes: number;
  items: TodayScheduleItem[];
}

export function TeacherTodaySchedules() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [toleranceOverrides, setToleranceOverrides] = React.useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const todayQuery = useQuery({
    queryKey: ["guru-today-schedules"],
    queryFn: () => apiFetch<TodaySchedulesResponse>("/api/guru/schedules/today"),
    refetchInterval: 30_000,
  });

  const openMutation = useMutation({
    mutationFn: (params: { scheduleId: string; lateToleranceMinutes?: number }) =>
      apiFetch<{ id: string }>("/api/guru/sessions", {
        method: "POST",
        body: JSON.stringify(params),
      }),
    onSuccess: (session) => {
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ["guru-today-schedules"] });
      router.push(`/guru/sesi/${session.id}`);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memulai sesi absensi.");
    },
  });

  if (todayQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Memuat jadwal mengajar hari ini...
      </div>
    );
  }

  if (todayQuery.isError || !todayQuery.data) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {todayQuery.error instanceof Error
          ? todayQuery.error.message
          : "Gagal memuat jadwal mengajar."}
      </div>
    );
  }

  const { clock, defaultLateToleranceMinutes, items } = todayQuery.data;
  const dayName = DAY_OF_WEEK_LABELS[clock.dayOfWeek] ?? "";

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="outline" className="gap-1.5">
              <Calendar className="size-3.5" />
              <span>
                {dayName}, {clock.dateString}
              </span>
            </Badge>
            <Badge variant="secondary" className="gap-1.5">
              <Clock className="size-3.5" />
              <span>
                {clock.timeString} ({clock.timezone})
              </span>
            </Badge>
          </div>
          <CardTitle className="text-xl">Jadwal Mengajar Hari Ini</CardTitle>
          <CardDescription>
            Mulai sesi absensi QR untuk jadwal Anda. Sesi dapat dibuka mulai 15 menit sebelum jam
            pelajaran dimulai hingga jam selesai.
          </CardDescription>
        </CardHeader>
      </Card>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {errorMsg}
        </div>
      )}

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Tidak ada jadwal mengajar untuk Anda pada hari {dayName}.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => {
            const selectedTolerance = toleranceOverrides[item.id] ?? defaultLateToleranceMinutes;

            return (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="outline">{item.class.name}</Badge>
                    {item.todaySession ? (
                      <Badge
                        variant={item.todaySession.status === "OPEN" ? "default" : "secondary"}
                      >
                        {item.todaySession.status === "OPEN" ? "Sesi Berlangsung" : "Sesi Ditutup"}
                      </Badge>
                    ) : (
                      <Badge variant="secondary">Belum Dibuka</Badge>
                    )}
                  </div>

                  <CardTitle className="text-lg">{item.subject.name}</CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" />
                      {item.startTime} – {item.endTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" />
                      {item.class._count.students} siswa
                    </span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3">
                  {item.actionType === "CREATE" && (
                    <div className="space-y-1.5">
                      <Label htmlFor={`tol-${item.id}`} className="text-xs">
                        Toleransi Terlambat (menit)
                      </Label>
                      <Input
                        id={`tol-${item.id}`}
                        type="number"
                        min={0}
                        max={120}
                        value={selectedTolerance}
                        onChange={(e) =>
                          setToleranceOverrides((prev) => ({
                            ...prev,
                            [item.id]: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                          }))
                        }
                        className="min-h-11"
                      />
                    </div>
                  )}

                  {item.todaySession?.status === "OPEN" ? (
                    <Link
                      href={`/guru/sesi/${item.todaySession.id}`}
                      className={cn(
                        buttonVariants({ variant: "default" }),
                        "min-h-11 w-full gap-2"
                      )}
                    >
                      <QrCode className="size-4" />
                      <span>Buka Layar QR Sesi</span>
                    </Link>
                  ) : item.canOpenOrResume ? (
                    <Button
                      type="button"
                      className="min-h-11 w-full gap-2"
                      disabled={openMutation.isPending}
                      onClick={() =>
                        openMutation.mutate({
                          scheduleId: item.id,
                          lateToleranceMinutes: selectedTolerance,
                        })
                      }
                    >
                      {openMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Play className="size-4" />
                      )}
                      <span>Mulai Sesi Absen</span>
                    </Button>
                  ) : (
                    <div className="space-y-2">
                      <Button type="button" variant="outline" className="min-h-11 w-full" disabled>
                        {item.todaySession?.status === "CLOSED"
                          ? "Sesi Sudah Ditutup"
                          : "Di Luar Waktu Sesi"}
                      </Button>
                      {item.blockedReason && (
                        <p className="text-xs text-muted-foreground">{item.blockedReason}</p>
                      )}
                    </div>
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
