"use client";

import * as React from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  CalendarRange,
  FileSpreadsheet,
  GraduationCap,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  School,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { getRoleHomePath } from "@/lib/auth/authorization";
import type { UserRole } from "@/lib/auth/roles";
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

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: "Dasbor Admin", href: "/admin", icon: LayoutDashboard },
  { label: "Data Siswa", href: "/admin/siswa", icon: GraduationCap },
  { label: "Data Guru", href: "/admin/guru", icon: UserCheck },
  { label: "Kelas & Wali Kelas", href: "/admin/kelas", icon: School },
  { label: "Mata Pelajaran", href: "/admin/mapel", icon: BookOpen },
  { label: "Jadwal Pelajaran", href: "/admin/jadwal", icon: CalendarClock },
  { label: "Tahun Ajaran", href: "/admin/tahun-ajaran", icon: CalendarRange },
  { label: "Orang Tua & Siswa", href: "/admin/orang-tua", icon: Users },
  { label: "Impor Massal", href: "/admin/impor", icon: FileSpreadsheet },
  { label: "Pengaturan Sekolah", href: "/admin/pengaturan", icon: Settings },
  { label: "Audit Log", href: "/admin/audit-log", icon: History },
];

function getNavItemsForRole(role: UserRole): readonly NavItem[] {
  if (role === "ADMIN") {
    return ADMIN_NAV_ITEMS;
  }

  const homeItem: Record<Exclude<UserRole, "ADMIN">, NavItem[]> = {
    SISWA: [
      { label: "Beranda Siswa", href: "/siswa", icon: QrCode },
      { label: "Scan QR Absensi", href: "/siswa/scan", icon: QrCode },
    ],
    GURU: [{ label: "Beranda Guru", href: "/guru", icon: BookOpenCheck }],
    WALI_KELAS: [
      { label: "Beranda Wali Kelas", href: "/wali-kelas", icon: UserCheck },
      { label: "Mode Guru Mengajar", href: "/guru", icon: BookOpenCheck },
    ],
    PIMPINAN: [{ label: "Dasbor Pimpinan", href: "/pimpinan", icon: BarChart3 }],
    ORANG_TUA: [{ label: "Beranda Orang Tua", href: "/orang-tua", icon: Users }],
  };

  return (
    homeItem[role] ?? [{ label: "Beranda", href: getRoleHomePath(role), icon: LayoutDashboard }]
  );
}

interface AppShellProps {
  roleLabel: string;
  currentPath: string;
  userName: string;
  userRole: UserRole;
  userIdentifier: string;
  schoolName?: string;
  schoolLogoUrl?: string;
  children: React.ReactNode;
}

function SidebarContent({
  currentPath,
  userName,
  userRole,
  userIdentifier,
  onNavigate,
}: {
  currentPath: string;
  userName: string;
  userRole: UserRole;
  userIdentifier: string;
  onNavigate?: () => void;
}) {
  const navItems = getNavItemsForRole(userRole);

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <nav aria-label="Navigasi utama" className="flex flex-col gap-1">
        <p className="px-3 pb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Menu Utama
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <Separator className="my-2" />

        <Link
          href="/ganti-kata-sandi"
          onClick={onNavigate}
          className={cn(
            "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            currentPath === "/ganti-kata-sandi"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <KeyRound className="size-4 shrink-0" />
          <span>Ganti Kata Sandi</span>
        </Link>
      </nav>

      <div className="space-y-3 border-t pt-3">
        <div className="rounded-lg bg-muted/50 px-3 py-2">
          <p className="truncate text-sm font-medium">{userName}</p>
          <p className="truncate text-xs text-muted-foreground">{userIdentifier}</p>
          <Badge variant="outline" className="mt-1.5 text-[11px]">
            {userRole}
          </Badge>
        </div>

        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full justify-start gap-2"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut className="size-4" />
          <span>Keluar</span>
        </Button>
      </div>
    </div>
  );
}

/** Responsive mobile-first application shell with role-filtered navigation and session actions. */
export function AppShell({
  roleLabel,
  currentPath,
  userName,
  userRole,
  userIdentifier,
  schoolName = "Sistem Absensi Digital",
  schoolLogoUrl = "",
  children,
}: AppShellProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b px-4">
          {schoolLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={schoolLogoUrl}
              alt={schoolName}
              className="size-9 rounded-lg object-cover ring-1 ring-border"
            />
          ) : (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="size-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{schoolName}</p>
            <p className="truncate text-xs text-muted-foreground">Absensi Digital Siswa</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarContent
            currentPath={currentPath}
            userName={userName}
            userRole={userRole}
            userIdentifier={userIdentifier}
          />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 shrink-0 md:hidden"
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
                    <span className="truncate">{schoolName}</span>
                  </SheetTitle>
                  <SheetDescription>Navigasi akun &amp; menu peran</SheetDescription>
                </SheetHeader>
                <div className="h-[calc(100%-5rem)] overflow-y-auto p-3">
                  <SidebarContent
                    currentPath={currentPath}
                    userName={userName}
                    userRole={userRole}
                    userIdentifier={userIdentifier}
                    onNavigate={() => setOpen(false)}
                  />
                </div>
              </SheetContent>
            </Sheet>

            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold sm:text-lg">{roleLabel}</h1>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{schoolName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="hidden h-7 px-3 text-xs sm:inline-flex">
              {userName}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 gap-1.5 md:hidden"
              onClick={() => signOut({ callbackUrl: "/login" })}
              aria-label="Keluar dari akun"
            >
              <LogOut className="size-4" />
              <span className="sr-only sm:not-sr-only">Keluar</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
