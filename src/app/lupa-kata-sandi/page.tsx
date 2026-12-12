"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { z } from "zod";
import { apiFetch } from "@/lib/http/client";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const forgotSchema = z.object({
  identifierOrEmail: z.string().trim().min(3, "Masukkan NIS, NIP, atau email terdaftar"),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = React.useState<string | null>(null);

  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { identifierOrEmail: "" },
  });

  async function onSubmit(values: ForgotValues) {
    setError(null);
    setSuccessMsg(null);
    setDevPreviewUrl(null);
    try {
      const result = await apiFetch<{ message: string; devPreviewUrl?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
      setSuccessMsg(result.message);
      if (result.devPreviewUrl) {
        setDevPreviewUrl(result.devPreviewUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses permintaan.");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Lupa Kata Sandi</CardTitle>
          <CardDescription>
            Masukkan email atau NIS/NIP akun yang memiliki email terdaftar untuk menerima tautan
            reset kata sandi.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
              <div className="flex items-start gap-2">
                <MailCheck className="mt-0.5 size-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
              {devPreviewUrl && (
                <div className="border-t border-emerald-200 pt-2 text-xs">
                  Mode pengembangan (SMTP lokal tidak aktif):{" "}
                  <Link href={devPreviewUrl} className="font-semibold underline">
                    Buka Tautan Reset
                  </Link>
                </div>
              )}
            </div>
          )}

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="identifierOrEmail">Email / NIS / NIP</Label>
              <Input
                id="identifierOrEmail"
                type="text"
                placeholder="contoh: admin@sekolah.sch.id"
                className="min-h-11"
                {...form.register("identifierOrEmail")}
              />
              {form.formState.errors.identifierOrEmail && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.identifierOrEmail.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="min-h-11 w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Kirim Tautan Reset
            </Button>
          </form>

          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "ghost" }), "min-h-11 w-full gap-2")}
          >
            <ArrowLeft className="size-4" />
            <span>Kembali ke Halaman Masuk</span>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
