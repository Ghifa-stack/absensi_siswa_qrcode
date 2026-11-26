import { Clock, Layers } from "lucide-react";
import type { UserRole } from "@/lib/auth/roles";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface RolePlaceholderProps {
  role: UserRole;
  title: string;
  href: string;
  summary: string;
  plannedModules: readonly string[];
}

/** Shared placeholder view for each role route during Phase 0 setup. */
export function RolePlaceholder({
  role,
  title,
  href,
  summary,
  plannedModules,
}: RolePlaceholderProps) {
  return (
    <AppShell roleLabel={title} currentPath={href}>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline">{role}</Badge>
              <Badge variant="secondary" className="gap-1">
                <Clock className="size-3" />
                Belum Aktif
              </Badge>
            </div>
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription>{summary}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-dashed bg-muted/40 p-4 text-sm text-muted-foreground">
              Halaman ini merupakan placeholder fondasi pada Fase 0. Autentikasi, otorisasi peran,
              dan fitur operasional akan ditambahkan pada fase berikutnya.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="size-4 text-primary" />
              <span>Modul yang Direncanakan</span>
            </CardTitle>
            <CardDescription>
              Ringkasan fitur yang akan tersedia untuk peran {title.toLowerCase()}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3 sm:grid-cols-2">
              {plannedModules.map((moduleName) => (
                <li
                  key={moduleName}
                  className="flex min-h-11 items-center rounded-lg border bg-background px-3.5 py-2.5 text-sm"
                >
                  {moduleName}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
