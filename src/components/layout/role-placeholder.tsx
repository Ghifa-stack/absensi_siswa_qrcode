import { CheckCircle2, Layers } from "lucide-react";
import type { VerifiedSessionUser } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface RolePlaceholderProps {
  user: VerifiedSessionUser;
  title: string;
  href: string;
  summary: string;
  plannedModules: readonly string[];
}

/** Authenticated workspace placeholder for non-admin roles before subsequent feature phases. */
export async function RolePlaceholder({
  user,
  title,
  href,
  summary,
  plannedModules,
}: RolePlaceholderProps) {
  return (
    <AuthenticatedShell roleLabel={title} currentPath={href} user={user}>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline">{user.role}</Badge>
              <Badge variant="secondary" className="gap-1">
                <CheckCircle2 className="size-3" />
                Sesi Aktif
              </Badge>
            </div>
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription>{summary}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-dashed bg-muted/40 p-4 text-sm text-muted-foreground">
              Anda masuk sebagai <strong>{user.name}</strong> ({user.identifier}). Autentikasi dan
              pembatasan satu perangkat aktif sudah bekerja. Modul operasional peran ini akan
              dibangun pada fase berikutnya.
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
              Daftar fitur untuk peran {title.toLowerCase()} pada fase selanjutnya.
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
    </AuthenticatedShell>
  );
}
