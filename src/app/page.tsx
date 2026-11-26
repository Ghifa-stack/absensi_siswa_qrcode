import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";
import { ROLE_PORTALS } from "@/lib/auth/roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold sm:text-lg">Sistem Absensi Digital Siswa</h1>
              <p className="text-xs text-muted-foreground">
                Absensi QR Code Dinamis &amp; Rekap Kehadiran Otomatis
              </p>
            </div>
          </div>
          <Badge variant="secondary">Fase 0 • Fondasi</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        <section className="space-y-2">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Portal Ruang Kerja Peran
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
            Fondasi aplikasi sudah terpasang. Pilih salah satu peran di bawah ini untuk melihat
            tampilan placeholder masing-masing area kerja.
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_PORTALS.map((portal) => (
            <Card key={portal.role} className="flex flex-col justify-between">
              <CardHeader>
                <Badge variant="outline" className="mb-1 w-fit">
                  {portal.role}
                </Badge>
                <CardTitle className="text-lg">{portal.label}</CardTitle>
                <CardDescription>{portal.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  variant="outline"
                  className="min-h-11 w-full justify-between"
                  render={<Link href={portal.href} />}
                >
                  <span>Buka Halaman {portal.label}</span>
                  <ArrowRight className="size-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
}
