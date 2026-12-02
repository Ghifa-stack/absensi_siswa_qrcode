"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { AlertCircle, GraduationCap, Loader2, LogIn } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "NIS, NIP, atau email wajib diisi"),
  password: z.string().min(1, "Kata sandi wajib diisi"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const callbackUrl = searchParams.get("callbackUrl") || "/";
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    const result = await signIn("credentials", {
      identifier: values.identifier,
      password: values.password,
      redirect: false,
    });

    if (!result) {
      setServerError("Gagal terhubung ke layanan autentikasi.");
      return;
    }

    if (result.error) {
      if (result.code === "rate_limited") {
        setServerError(
          "Terlalu banyak percobaan masuk yang gagal. Silakan tunggu 15 menit sebelum mencoba lagi."
        );
      } else if (result.code === "account_inactive") {
        setServerError("Akun Anda dinonaktifkan. Hubungi Admin / Tata Usaha sekolah.");
      } else {
        setServerError("NIS/NIP/email atau kata sandi tidak sesuai.");
      }
      return;
    }

    router.push(callbackUrl.startsWith("/") ? callbackUrl : "/");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="size-6" />
          </div>
          <CardTitle className="text-xl">Masuk Sistem Absensi</CardTitle>
          <CardDescription>
            Gunakan <strong>NIS</strong> (siswa), <strong>NIP</strong> (guru), atau{" "}
            <strong>email</strong> (admin, pimpinan, orang tua).
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {reason === "session-revoked" && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Sesi sebelumnya dihentikan karena akun Anda masuk di perangkat lain. Satu akun hanya
                dapat aktif pada satu perangkat.
              </span>
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="identifier">NIS / NIP / Email</Label>
              <Input
                id="identifier"
                type="text"
                autoComplete="username"
                placeholder="Contoh: 2026001 atau admin@sekolah.sch.id"
                className="min-h-11"
                {...form.register("identifier")}
              />
              {form.formState.errors.identifier && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.identifier.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Kata Sandi</Label>
                <Link
                  href="/lupa-kata-sandi"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Lupa kata sandi?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                className="min-h-11"
                {...form.register("password")}
              />
              {form.formState.errors.password && (
                <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              className="min-h-11 w-full gap-2"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogIn className="size-4" />
              )}
              <span>{form.formState.isSubmitting ? "Memproses..." : "Masuk"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4 text-sm text-muted-foreground">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
