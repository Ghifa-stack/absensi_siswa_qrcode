"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Radio, WifiOff } from "lucide-react";
import { apiFetch } from "@/lib/http/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

type AttendanceStatusType = "HADIR" | "TERLAMBAT" | "IZIN" | "SAKIT" | "ALPA";

interface RosterStudent {
  studentId: string;
  nis: string;
  name: string;
  attendance: {
    id: string;
    status: AttendanceStatusType;
    scannedAt: string | null;
    method: string;
  } | null;
}

interface RosterResponse {
  sessionId: string;
  status: "OPEN" | "CLOSED";
  timezone: string;
  summary: {
    totalStudents: number;
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    alpa: number;
    belumAbsen: number;
  };
  students: RosterStudent[];
  updatedAt: string;
}

function formatTime(iso: string | null, timezone: string): string {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function statusBadgeVariant(
  status: AttendanceStatusType | null
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "HADIR") return "default";
  if (status === "TERLAMBAT") return "secondary";
  if (status === "ALPA") return "destructive";
  return "outline";
}

export function SessionAttendanceLive({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const [roster, setRoster] = React.useState<RosterResponse | null>(null);
  const [connectionMode, setConnectionMode] = React.useState<"sse" | "polling">("sse");
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [editingStudent, setEditingStudent] = React.useState<RosterStudent | null>(null);
  const [targetStatus, setTargetStatus] = React.useState<AttendanceStatusType>("HADIR");
  const [reason, setReason] = React.useState("");
  const [correctionError, setCorrectionError] = React.useState<string | null>(null);

  const fetchRosterFallback = React.useCallback(async () => {
    try {
      const data = await apiFetch<RosterResponse>(`/api/guru/sessions/${sessionId}/attendance`);
      setRoster(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal memuat daftar hadir.");
    }
  }, [sessionId]);

  // Real-time stream via SSE with automatic 3-second polling fallback
  React.useEffect(() => {
    let pollingTimer: number | null = null;
    let source: EventSource | null = null;
    let unmounted = false;

    const startPolling = () => {
      if (pollingTimer !== null || unmounted) return;
      setConnectionMode("polling");
      void fetchRosterFallback();
      pollingTimer = window.setInterval(() => {
        void fetchRosterFallback();
      }, 3000);
    };

    if (typeof EventSource === "undefined") {
      startPolling();
      return () => {
        unmounted = true;
        if (pollingTimer !== null) window.clearInterval(pollingTimer);
      };
    }

    source = new EventSource(`/api/guru/sessions/${sessionId}/stream`);

    source.onopen = () => {
      if (unmounted) return;
      setConnectionMode("sse");
      if (pollingTimer !== null) {
        window.clearInterval(pollingTimer);
        pollingTimer = null;
      }
    };

    source.onmessage = (event) => {
      if (unmounted) return;
      try {
        const parsed = JSON.parse(event.data) as RosterResponse;
        setRoster(parsed);
        setLoadError(null);
      } catch {
        // Ignore malformed SSE payloads
      }
    };

    source.onerror = () => {
      if (unmounted) return;
      source?.close();
      startPolling();
    };

    return () => {
      unmounted = true;
      source?.close();
      if (pollingTimer !== null) window.clearInterval(pollingTimer);
    };
  }, [sessionId, fetchRosterFallback]);

  const correctionMutation = useMutation({
    mutationFn: (payload: { studentId: string; status: AttendanceStatusType; reason: string }) =>
      apiFetch(`/api/guru/sessions/${sessionId}/attendance`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setEditingStudent(null);
      setReason("");
      setCorrectionError(null);
      void fetchRosterFallback();
      queryClient.invalidateQueries({ queryKey: ["guru-session-detail", sessionId] });
    },
    onError: (err) => {
      setCorrectionError(err instanceof Error ? err.message : "Gagal menyimpan koreksi absensi.");
    },
  });

  function openCorrection(student: RosterStudent) {
    setEditingStudent(student);
    setTargetStatus(student.attendance?.status ?? "HADIR");
    setReason("");
    setCorrectionError(null);
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">Daftar Hadir Siswa (Real-Time)</CardTitle>
          <CardDescription>
            {roster
              ? `Total ${roster.summary.totalStudents} siswa • diperbarui otomatis saat siswa melakukan scan.`
              : "Menunggu data daftar hadir..."}
          </CardDescription>
        </div>

        <Badge
          variant={connectionMode === "sse" ? "default" : "secondary"}
          className="w-fit gap-1.5"
        >
          {connectionMode === "sse" ? (
            <>
              <Radio className="size-3.5" />
              <span>Live (SSE)</span>
            </>
          ) : (
            <>
              <WifiOff className="size-3.5" />
              <span>Polling 3d</span>
            </>
          )}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {loadError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {loadError}
          </div>
        )}

        {!roster ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Memuat daftar hadir...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Hadir</p>
                <p className="text-2xl font-bold text-emerald-700">{roster.summary.hadir}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Terlambat</p>
                <p className="text-2xl font-bold text-amber-600">{roster.summary.terlambat}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Belum Absen</p>
                <p className="text-2xl font-bold text-muted-foreground">
                  {roster.summary.belumAbsen}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Alpa / Izin / Sakit</p>
                <p className="text-2xl font-bold">
                  {roster.summary.alpa + roster.summary.izin + roster.summary.sakit}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>NIS</TableHead>
                    <TableHead>Nama Siswa</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Metode</TableHead>
                    <TableHead className="text-right">Koreksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.students.map((student) => (
                    <TableRow key={student.studentId}>
                      <TableCell className="font-mono text-xs">{student.nis}</TableCell>
                      <TableCell className="font-medium">{student.name}</TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(student.attendance?.status ?? null)}>
                          {student.attendance?.status ?? "BELUM ABSEN"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {formatTime(student.attendance?.scannedAt ?? null, roster.timezone)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {student.attendance?.method ?? "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-10 gap-1"
                          onClick={() => openCorrection(student)}
                        >
                          <Pencil className="size-3.5" />
                          <span>Ubah</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>

      <Dialog
        open={Boolean(editingStudent)}
        onOpenChange={(open) => !open && setEditingStudent(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Koreksi Manual Kehadiran</DialogTitle>
            <DialogDescription>
              {editingStudent
                ? `Ubah status kehadiran untuk ${editingStudent.name} (${editingStudent.nis}). Alasan wajib diisi dan akan dicatat di Audit Log.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {correctionError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {correctionError}
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="correctionStatus">Status Kehadiran</Label>
              <select
                id="correctionStatus"
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as AttendanceStatusType)}
                className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="HADIR">HADIR</option>
                <option value="TERLAMBAT">TERLAMBAT</option>
                <option value="IZIN">IZIN</option>
                <option value="SAKIT">SAKIT</option>
                <option value="ALPA">ALPA</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="correctionReason">Alasan Koreksi (Wajib)</Label>
              <Textarea
                id="correctionReason"
                rows={3}
                placeholder="Contoh: Kamera HP siswa bermasalah, hadir tepat waktu di kelas"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setEditingStudent(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="min-h-11"
              disabled={reason.trim().length < 3 || correctionMutation.isPending}
              onClick={() => {
                if (!editingStudent) return;
                correctionMutation.mutate({
                  studentId: editingStudent.studentId,
                  status: targetStatus,
                  reason: reason.trim(),
                });
              }}
            >
              {correctionMutation.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Simpan Koreksi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
