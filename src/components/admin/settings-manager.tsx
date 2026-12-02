"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { CheckCircle2, ImagePlus, Loader2, Save } from "lucide-react";
import { z } from "zod";
import { apiFetch } from "@/lib/http/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SchoolSettingsResponse {
  schoolName: string;
  schoolLogoUrl: string;
  schoolTimezone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";
  lateToleranceMinutes: number;
  minAttendancePercentage: number;
}

const settingsFormSchema = z.object({
  schoolName: z.string().trim().min(3, "Nama sekolah minimal 3 karakter").max(120),
  schoolLogoUrl: z.string().trim().max(500),
  schoolTimezone: z.enum(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]),
  lateToleranceMinutes: z.number().int("Harus bilangan bulat").min(0).max(120),
  minAttendancePercentage: z.number().int("Harus bilangan bulat").min(1).max(100),
  reason: z.string().trim().min(3, "Alasan perubahan wajib diisi").max(200),
});

type SettingsFormValues = z.infer<typeof settingsFormSchema>;

export function SettingsManager() {
  const queryClient = useQueryClient();
  const [uploadPending, setUploadPending] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["admin-school-settings"],
    queryFn: () => apiFetch<SchoolSettingsResponse>("/api/admin/settings"),
  });

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      schoolName: "",
      schoolLogoUrl: "",
      schoolTimezone: "Asia/Jakarta",
      lateToleranceMinutes: 10,
      minAttendancePercentage: 80,
      reason: "",
    },
  });

  React.useEffect(() => {
    if (settingsQuery.data) {
      form.reset({
        ...settingsQuery.data,
        reason: "",
      });
    }
  }, [settingsQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: (values: SettingsFormValues) =>
      apiFetch<SchoolSettingsResponse>("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify(values),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-school-settings"], updated);
      form.setValue("reason", "");
      setFeedback({ type: "ok", text: "Pengaturan sekolah berhasil disimpan dan dicatat." });
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan pengaturan sekolah.",
      });
    },
  });

  async function handleLogoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadPending(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await apiFetch<{ url: string }>("/api/admin/settings/logo", {
        method: "POST",
        body: formData,
      });
      form.setValue("schoolLogoUrl", result.url, { shouldDirty: true });
      setFeedback({
        type: "ok",
        text: "Logo berhasil diunggah ke penyimpanan. Klik Simpan Pengaturan untuk menerapkan.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengunggah logo.",
      });
    } finally {
      setUploadPending(false);
    }
  }

  const currentLogoUrl = form.watch("schoolLogoUrl");

  if (settingsQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Memuat pengaturan sekolah...
      </div>
    );
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle className="text-lg">Pengaturan Sekolah &amp; Aturan Kehadiran</CardTitle>
        <CardDescription>
          Sesuaikan identitas sekolah, zona waktu, toleransi keterlambatan, dan ambang kehadiran
          minimum.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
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

        <form
          onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="schoolName">Nama Sekolah</Label>
            <Input id="schoolName" className="min-h-11" {...form.register("schoolName")} />
            {form.formState.errors.schoolName && (
              <p className="text-xs text-destructive">{form.formState.errors.schoolName.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="logoFile">Logo Sekolah (PNG/JPG/WEBP, maks 2 MB)</Label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {currentLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentLogoUrl}
                  alt="Pratinjau logo sekolah"
                  className="size-16 rounded-lg border object-cover"
                />
              ) : (
                <div className="flex size-16 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                  <ImagePlus className="size-5" />
                </div>
              )}

              <div className="flex-1 space-y-2">
                <Input
                  id="logoFile"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="min-h-11"
                  disabled={uploadPending}
                  onChange={handleLogoUpload}
                />
                <Input
                  aria-label="URL logo sekolah"
                  placeholder="Atau masukkan path/URL logo"
                  className="min-h-11"
                  {...form.register("schoolLogoUrl")}
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="schoolTimezone">Zona Waktu</Label>
              <select
                id="schoolTimezone"
                className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                {...form.register("schoolTimezone")}
              >
                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lateToleranceMinutes">Toleransi Terlambat (menit)</Label>
              <Input
                id="lateToleranceMinutes"
                type="number"
                min={0}
                max={120}
                className="min-h-11"
                {...form.register("lateToleranceMinutes", { valueAsNumber: true })}
              />
              {form.formState.errors.lateToleranceMinutes && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.lateToleranceMinutes.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="minAttendancePercentage">Ambang Kehadiran (%)</Label>
              <Input
                id="minAttendancePercentage"
                type="number"
                min={1}
                max={100}
                className="min-h-11"
                {...form.register("minAttendancePercentage", { valueAsNumber: true })}
              />
              {form.formState.errors.minAttendancePercentage && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.minAttendancePercentage.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reason">Alasan Perubahan (Wajib untuk Audit Log)</Label>
            <Input
              id="reason"
              placeholder="Contoh: Penyesuaian toleransi semester baru"
              className="min-h-11"
              {...form.register("reason")}
            />
            {form.formState.errors.reason && (
              <p className="text-xs text-destructive">{form.formState.errors.reason.message}</p>
            )}
          </div>

          <Button
            type="submit"
            className="min-h-11 gap-2"
            disabled={saveMutation.isPending || uploadPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            <span>Simpan Pengaturan</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
