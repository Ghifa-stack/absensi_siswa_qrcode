"use client";

import * as React from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpenCheck,
  GraduationCap,
  Home,
  Menu,
  QrCode,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { ROLE_PORTALS, type UserRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const ROLE_ICONS: Record<UserRole, React.ComponentType<{ className?: string }>> = {
  SISWA: QrCode,
  GURU: BookOpenCheck,
  WALI_KELAS: UserCheck,
  ADMIN: ShieldCheck,
  PIMPINAN: BarChart3,
  ORANG_TUA: Users,
};

interface AppShellProps {
  roleLabel: string;
  currentPath: string;
  children: React.ReactNode;
}

function SidebarNav({ currentPath, onNavigate }: { currentPath: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Navigasi peran" className="flex flex-col gap-1.5">
      <Link
        href="/"
        onClick={onNavigate}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          currentPath === "/"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        <Home className="size-4 shrink-0" />
        <span>Beranda Portal</span>
      </Link>

      <Separator className="my-2" />

      <p className="px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        Ruang Kerja Peran
      </p>

      {ROLE_PORTALS.map((portal) => {
        const Icon = ROLE_ICONS[portal.role];
        const isActive = currentPath === portal.href;

        return (
          <Link
            key={portal.role}
            href={portal.href}
            onClick={onNavigate}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{portal.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Responsive mobile-first application shell shared by role placeholder pages. */
export function AppShell({ roleLabel, currentPath, children }: AppShellProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b px-4">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <GraduationCap className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Absensi Digital</p>
            <p className="truncate text-xs text-muted-foreground">Sistem Kehadiran Siswa</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav currentPath={currentPath} />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 md:hidden"
                    aria-label="Buka menu navigasi"
                  />
                }
              >
                <Menu className="size-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetHeader className="border-b px-4 py-4 text-left">
                  <SheetTitle className="flex items-center gap-2">
                    <GraduationCap className="size-5 text-primary" />
                    <span>Absensi Digital</span>
                  </SheetTitle>
                  <SheetDescription>Pilih ruang kerja peran sekolah</SheetDescription>
                </SheetHeader>
                <div className="p-3">
                  <SidebarNav currentPath={currentPath} onNavigate={() => setOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>

            <div>
              <h1 className="text-base font-semibold sm:text-lg">{roleLabel}</h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Sistem Absensi Digital Siswa
              </p>
            </div>
          </div>

          <Badge variant="secondary" className="h-7 px-3 text-xs">
            Fase 0 • Fondasi
          </Badge>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
