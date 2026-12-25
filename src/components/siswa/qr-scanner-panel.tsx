"use client";

import * as React from "react";
import Link from "next/link";
import { Scanner } from "@yudiel/react-qr-scanner";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/http/client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ScanSuccessData {
  attendanceId: string;
  sessionId: string;
  status: "HADIR" | "TERLAMBAT";
  scannedAt: string;
  subjectName: string;
  className: string;
  timezone: string;
  inGracePeriod: boolean;
}

type ScanViewState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "success"; data: ScanSuccessData }
  | { kind: "error"; message: string };

function mapCameraErrorMessage(error: unknown): string {
  const errName = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
    return "Izin akses kamera ditolak oleh browser. Aktifkan izin kamera pada pengaturan browser Anda, atau gunakan input kode manual di bawah.";
  }
  if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
    return "Kamera tidak ditemukan pada perangkat ini. Silakan gunakan input kode manual di bawah.";
  }
  if (errName === "NotReadableError") {
    return "Kamera sedang digunakan aplikasi lain. Tutup aplikasi lain tersebut atau gunakan input kode manual di bawah.";
  }
  return "Kamera tidak dapat dimulai saat ini. Anda tetap dapat memasukkan kode QR secara manual di bawah.";
}

function formatSchoolDateTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function QrScannerPanel() {
  const [mode, setMode] = React.useState<"camera" | "manual">("camera");
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [manualToken, setManualToken] = React.useState("");
  const [viewState, setViewState] = React.useState<ScanViewState>({ kind: "idle" });
  const submittingRef = React.useRef(false);

  async function submitToken(rawToken: string) {
    const token = rawToken.trim();
    if (!token || submittingRef.current) return;

    submittingRef.current = true;
    setViewState({ kind: "submitting" });

    try {
      const data = await apiFetch<ScanSuccessData>("/api/siswa/scan", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setViewState({ kind: "success", data });
      setManualToken("");
    } catch (error) {
      setViewState({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Gagal memproses absensi QR. Silakan coba lagi.",
      });
    } finally {
      submittingRef.current = false;
    }
  }

  function resetToScan() {
    setViewState({ kind: "idle" });
    setCameraError(null);
  }

  if (viewState.kind === "success") {
    const { data } = viewState;
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex size-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="size-9" />
          </div>
          <CardTitle className="text-2xl">Absensi Berhasil!</CardTitle>
          <CardDescription>Kehadiran Anda telah tercatat di sistem.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Status</span>
              <Badge variant={data.status === "HADIR" ? "default" : "secondary"}>
                {data.status}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Mata Pelajaran</span>
              <span className="font-medium">{data.subjectName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Kelas</span>
              <span className="font-medium">{data.className}</span>
            </div>
            <div className="flex flex-col gap-0.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">Waktu Tercatat</span>
              <span className="font-mono text-xs font-medium sm:text-sm">
                {formatSchoolDateTime(data.scannedAt, data.timezone)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href="/siswa"
              className={cn(buttonVariants({ variant: "default" }), "min-h-11 flex-1 gap-2")}
            >
              <ArrowLeft className="size-4" />
              <span>Kembali ke Beranda</span>
            </Link>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1 gap-2"
              onClick={resetToScan}
            >
              <RefreshCw className="size-4" />
              <span>Scan Sesi Lain</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link href="/siswa" className={cn(buttonVariants({ variant: "ghost" }), "min-h-11 gap-2")}>
          <ArrowLeft className="size-4" />
          <span>Kembali</span>
        </Link>

        <div className="flex gap-1 rounded-lg border bg-background p-1">
          <Button
            type="button"
            size="sm"
            variant={mode === "camera" ? "default" : "ghost"}
            className="min-h-10 gap-1.5"
            onClick={() => {
              setMode("camera");
              setCameraError(null);
            }}
          >
            <Camera className="size-4" />
            <span>Kamera</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "manual" ? "default" : "ghost"}
            className="min-h-10 gap-1.5"
            onClick={() => setMode("manual")}
          >
            <Keyboard className="size-4" />
            <span>Kode Manual</span>
          </Button>
        </div>
      </div>

      {viewState.kind === "error" && (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Absensi Gagal</p>
              <p>{viewState.message}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full bg-background text-foreground"
            onClick={resetToScan}
          >
            Coba Scan Lagi
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {mode === "camera" ? "Pindai QR Code Kelas" : "Input Kode QR Manual"}
          </CardTitle>
          <CardDescription>
            {mode === "camera"
              ? "Arahkan kamera ke kode QR dinamis yang ditampilkan di layar guru."
              : "Gunakan opsi ini jika kamera perangkat tidak tersedia atau izin kamera ditolak."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {viewState.kind === "submitting" && (
            <div className="flex items-center justify-center rounded-lg border bg-muted/40 py-8 text-sm">
              <Loader2 className="mr-2 size-5 animate-spin text-primary" />
              <span>Memverifikasi kehadiran Anda...</span>
            </div>
          )}

          {mode === "camera" && viewState.kind !== "submitting" && (
            <>
              {cameraError ? (
                <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                  <div className="flex items-start gap-2">
                    <CameraOff className="mt-0.5 size-5 shrink-0" />
                    <span>{cameraError}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full bg-background text-foreground"
                    onClick={() => setMode("manual")}
                  >
                    Gunakan Input Kode Manual
                  </Button>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border bg-black">
                  <Scanner
                    formats={["qr_code"]}
                    constraints={{ facingMode: "environment" }}
                    paused={viewState.kind !== "idle"}
                    onScan={(detected) => {
                      const first = detected[0]?.rawValue;
                      if (first) {
                        void submitToken(first);
                      }
                    }}
                    onError={(error) => {
                      setCameraError(mapCameraErrorMessage(error));
                    }}
                  />
                </div>
              )}
            </>
          )}

          {mode === "manual" && viewState.kind !== "submitting" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitToken(manualToken);
              }}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <Label htmlFor="manualQrToken">Kode / Token QR</Label>
                <Input
                  id="manualQrToken"
                  type="text"
                  autoComplete="off"
                  placeholder="Tempel kode token QR sesi di sini"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  className="min-h-11 font-mono text-xs"
                />
              </div>
              <Button
                type="submit"
                className="min-h-11 w-full"
                disabled={manualToken.trim().length < 10}
              >
                Kirim Absensi
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
