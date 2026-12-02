"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { AlertTriangle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { z } from "zod";
import { getRoleHomePath } from "@/lib/auth/authorization";
import type { UserRole } from "@/lib/auth/roles";
import { apiFetch } from "@/lib/http/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const changeSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
    newPassword: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter")
      .regex(/[A-Za-z]/, "Harus mengandung minimal satu huruf")
      .regex(/[0-9]/, "Harus mengandung minimal satu angka"),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok",
    path: ["confirmPassword"],
  });

type ChangeValues = z.infer<typeof changeSchema>;

export function ChangePasswordForm({
  mustChangePassword,
  role,
}: {
  mustChangePassword: boolean;
  role: UserRole;
}) {
  const router = useRouter();
  const { update } = useSession();
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const form = useForm<ChangeValues>({
    resolver: zodResolver(changeSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: ChangeValues) {
    setError(null);
    setSuccess(null);
    try {
      const result = await apiFetch<{ message: string }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify(values),
      });
      await update({ mustChangePassword: false });
      setSuccess(result.message);
      form.reset();
      router.push(getRoleHomePath(role));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengganti kata sandi.");
    }
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <KeyRound className="size-5 text-primary" />
          <span>Ganti Kata Sandi</span>
        </CardTitle>
        <CardDescription>
          Perbarui kata sandi akun Anda secara berkala. Gunakan minimal 8 karakter dengan kombinasi
          huruf dan angka.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {mustChangePassword && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              Akun Anda menggunakan kata sandi awal. Anda wajib mengganti kata sandi terlebih dahulu
              sebelum mengakses fitur lainnya.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="currentPassword">Kata Sandi Saat Ini</Label>
            <Input
              id="currentPassword"
              type="password"
              className="min-h-11"
              {...form.register("currentPassword")}
            />
            {form.formState.errors.currentPassword && (
              <p className="text-xs text-destructive">
                {form.formState.errors.currentPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="newPassword">Kata Sandi Baru</Label>
            <Input
              id="newPassword"
              type="password"
              className="min-h-11"
              {...form.register("newPassword")}
            />
            {form.formState.errors.newPassword && (
              <p className="text-xs text-destructive">
                {form.formState.errors.newPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword">Konfirmasi Kata Sandi Baru</Label>
            <Input
              id="confirmPassword"
              type="password"
              className="min-h-11"
              {...form.register("confirmPassword")}
            />
            {form.formState.errors.confirmPassword && (
              <p className="text-xs text-destructive">
                {form.formState.errors.confirmPassword.message}
              </p>
            )}
          </div>

          <Button type="submit" className="min-h-11 w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            Simpan Kata Sandi Baru
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
