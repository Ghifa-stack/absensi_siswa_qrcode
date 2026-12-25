"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Maximize2,
  Minimize2,
  Power,
  RefreshCw,
  Save,
} from "lucide-react";
import { QR_ROTATION_SECONDS } from "@/lib/attendance-rules/constants";
import { apiFetch } from "@/lib/http/client";
import { cn } from "@/lib/utils";
import { SessionAttendanceLive } from "@/components/guru/session-attendance-live";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SessionDetailResponse {
  id: string;
  date: string;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt: string | null;
  lateToleranceMinutes: number;
  timezone: string;
  totalStudents: number;
  counts: {
    HADIR: number;
    TERLAMBAT: number;
    IZIN: number;
    SAKIT: number;
    ALPA: number;
  };
  schedule: {
    id: string;
    startTime: string;
    endTime: string;
    class: { id: string; name: string };
    subject: { id: string; name: string; code: string | null };
    teacherName: string;
  };
}

interface QrTokenResponse {
  token: string;
  issuedAt: number;
  expiresAt: number;
  rotationSeconds: number;
}

export function SessionQrBoard({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const [toleranceInput, setToleranceInput] = React.useState<number>(10);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState<number>(QR_ROTATION_SECONDS);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const sessionQuery = useQuery({
    queryKey: ["guru-session-detail", sessionId],
    queryFn: () => apiFetch<SessionDetailResponse>(`/api/guru/sessions/${sessionId}`),
    refetchInterval: 15_000,
  });

  const isOpen = sessionQuery.data?.status === "OPEN";

  const qrQuery = useQuery({
    queryKey: ["guru-session-qr", sessionId],
    queryFn: () => apiFetch<QrTokenResponse>(`/api/guru/sessions/${sessionId}/qr`),
    enabled: isOpen,
    refetchInterval: QR_ROTATION_SECONDS * 1000,
  });

  React.useEffect(() => {
    if (sessionQuery.data) {
      setToleranceInput(sessionQuery.data.lateToleranceMinutes);
    }
  }, [sessionQuery.data]);

  // Synchronize 1-second countdown timer with token expiresAt
  React.useEffect(() => {
    if (!isOpen || !qrQuery.data) {
      return;
    }

    const updateCountdown = () => {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const remaining = Math.max(0, qrQuery.data.expiresAt - nowSeconds);
      setSecondsLeft(remaining);
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 500);
    return () => window.clearInterval(interval);
  }, [isOpen, qrQuery.data]);

  React.useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function toggleFullscreen() {
    if (!isFullscreen) {
      setIsFullscreen(true);
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
    }
  }

  const updateToleranceMutation = useMutation({
    mutationFn: (minutes: number) =>
      apiFetch(`/api/guru/sessions/${sessionId}`, {
        method: "PATCH",
        body: JSON.stringify({ lateToleranceMinutes: minutes }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["guru-session-detail", sessionId] });
      setFeedback({ type: "ok", text: "Toleransi terlambat berhasil diperbarui." });
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memperbarui toleransi.",
      });
    },
  });

  const closeSessionMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ autoMarkedAlpaCount: number }>(`/api/guru/sessions/${sessionId}/close`, {
        method: "POST",
      }),
    onSuccess: (result) => {
      setIsFullscreen(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      queryClient.invalidateQueries({ queryKey: ["guru-session-detail", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["guru-today-schedules"] });
      setFeedback({
        type: "ok",
        text: `Sesi ditutup. ${result.autoMarkedAlpaCount} siswa yang belum absen otomatis ditandai ALPA.`,
      });
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menutup sesi absensi.",
      });
    },
  });

  if (sessionQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Memuat sesi absensi...
      </div>
    );
  }

  if (sessionQuery.isError || !sessionQuery.data) {
    return (
      <Card>
        <CardContent className="space-y-4 py-8 text-center">
          <p className="text-sm text-destructive">
            {sessionQuery.error instanceof Error
              ? sessionQuery.error.message
              : "Sesi tidak ditemukan."}
          </p>
          <Link href="/guru" className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}>
            Kembali ke Jadwal Guru
          </Link>
        </CardContent>
      </Card>
    );
  }

  const session = sessionQuery.data;
  const progressPercent = Math.min(100, Math.round((secondsLeft / QR_ROTATION_SECONDS) * 100));

  return (
    <div
      className={cn(
        "space-y-5",
        isFullscreen &&
          "fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-background p-6"
      )}
    >
      {!isFullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/guru" className={cn(buttonVariants({ variant: "ghost" }), "min-h-11 gap-2")}>
            <ArrowLeft className="size-4" />
            <span>Kembali ke Jadwal Hari Ini</span>
          </Link>

          <div className="flex flex-wrap gap-2">
            {session.status === "OPEN" && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 gap-2"
                  onClick={toggleFullscreen}
                >
                  <Maximize2 className="size-4" />
                  <span>Layar Penuh Proyektor</span>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11 gap-2"
                  disabled={closeSessionMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Tutup sesi absensi sekarang? Siswa yang belum absen akan otomatis ditandai ALPA."
                      )
                    ) {
                      closeSessionMutation.mutate();
                    }
                  }}
                >
                  {closeSessionMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Power className="size-4" />
                  )}
                  <span>Tutup Sesi</span>
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={
            feedback.type === "ok"
              ? "flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900"
              : "rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          }
        >
          {feedback.type === "ok" && <CheckCircle2 className="size-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className={cn("grid gap-5", isFullscreen ? "w-full max-w-2xl" : "lg:grid-cols-3")}>
        <Card className={cn(isFullscreen ? "w-full text-center" : "lg:col-span-2")}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{session.schedule.class.name}</Badge>
                <Badge variant={session.status === "OPEN" ? "default" : "secondary"}>
                  {session.status}
                </Badge>
              </div>
              {isFullscreen && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 gap-2"
                  onClick={toggleFullscreen}
                >
                  <Minimize2 className="size-4" />
                  <span>Keluar Layar Penuh</span>
                </Button>
              )}
            </div>
            <CardTitle className={cn(isFullscreen ? "text-2xl sm:text-3xl" : "text-xl")}>
              {session.schedule.subject.name}
            </CardTitle>
            <CardDescription>
              Jam {session.schedule.startTime} – {session.schedule.endTime} • Toleransi terlambat{" "}
              {session.lateToleranceMinutes} menit
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col items-center gap-4">
            {session.status === "OPEN" ? (
              qrQuery.data ? (
                <>
                  <div className="rounded-2xl border bg-white p-5 shadow-sm">
                    <QRCodeSVG
                      value={qrQuery.data.token}
                      size={isFullscreen ? 360 : 260}
                      level="M"
                      includeMargin={false}
                    />
                  </div>

                  <div className="w-full max-w-xs space-y-2 text-center">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        Pembaruan QR otomatis
                      </span>
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {secondsLeft} detik
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 gap-1.5"
                        onClick={() => qrQuery.refetch()}
                      >
                        <RefreshCw className="size-3.5" />
                        <span>Perbarui QR</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 gap-1.5"
                        onClick={() => {
                          if (qrQuery.data?.token && navigator.clipboard) {
                            void navigator.clipboard.writeText(qrQuery.data.token);
                            setFeedback({
                              type: "ok",
                              text: "Token QR aktif disalin untuk input kode manual cadangan.",
                            });
                          }
                        }}
                      >
                        <Copy className="size-3.5" />
                        <span>Salin Kode</span>
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 size-5 animate-spin" />
                  Menghasilkan token QR...
                </div>
              )
            ) : (
              <div className="w-full rounded-lg border border-dashed bg-muted/40 p-8 text-center text-sm text-muted-foreground">
                Sesi absensi telah ditutup. QR Code tidak lagi aktif.
              </div>
            )}
          </CardContent>
        </Card>

        {!isFullscreen && (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ringkasan Kehadiran Sesi</CardTitle>
                <CardDescription>Total siswa kelas: {session.totalStudents}</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Hadir</p>
                  <p className="text-xl font-bold">{session.counts.HADIR}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Terlambat</p>
                  <p className="text-xl font-bold">{session.counts.TERLAMBAT}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Izin / Sakit</p>
                  <p className="text-xl font-bold">{session.counts.IZIN + session.counts.SAKIT}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Alpa</p>
                  <p className="text-xl font-bold">{session.counts.ALPA}</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Toleransi Terlambat Sesi</CardTitle>
                <CardDescription>
                  Batas menit setelah sesi dibuka sebelum siswa dihitung terlambat.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sessionTolerance">Toleransi (menit)</Label>
                  <Input
                    id="sessionTolerance"
                    type="number"
                    min={0}
                    max={120}
                    disabled={session.status !== "OPEN"}
                    value={toleranceInput}
                    onChange={(e) =>
                      setToleranceInput(Math.max(0, Math.min(120, Number(e.target.value) || 0)))
                    }
                    className="min-h-11"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full gap-2"
                  disabled={session.status !== "OPEN" || updateToleranceMutation.isPending}
                  onClick={() => updateToleranceMutation.mutate(toleranceInput)}
                >
                  {updateToleranceMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  <span>Simpan Toleransi</span>
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {!isFullscreen && <SessionAttendanceLive sessionId={sessionId} />}
    </div>
  );
}
