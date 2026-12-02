"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import { apiFetch } from "@/lib/http/client";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AuditLogItem {
  id: string;
  entity: string;
  entityId: string;
  action: string;
  reason: string;
  createdAt: string;
  actor: { id: string; name: string; role: string };
}

interface AuditLogsResponse {
  items: AuditLogItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export function AuditLogViewer() {
  const [entity, setEntity] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);

  const logsQuery = useQuery({
    queryKey: ["admin-audit-logs", entity, search, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "15" });
      if (entity) params.set("entity", entity);
      if (search.trim()) params.set("search", search.trim());
      return apiFetch<AuditLogsResponse>(`/api/admin/audit-logs?${params.toString()}`);
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Jejak Audit Perubahan Data Master</CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari alasan atau nama aktor..."
              className="min-h-11 pl-9"
            />
          </div>

          <select
            aria-label="Filter entitas"
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value);
              setPage(1);
            }}
            className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">Semua Entitas</option>
            <option value="Student">Student</option>
            <option value="Teacher">Teacher</option>
            <option value="Class">Class</option>
            <option value="Subject">Subject</option>
            <option value="AcademicYear">AcademicYear</option>
            <option value="Parent">Parent</option>
            <option value="Setting">Setting</option>
            <option value="User">User</option>
          </select>
        </div>

        {logsQuery.isLoading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Memuat catatan audit...
          </div>
        ) : !logsQuery.data || logsQuery.data.items.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            Belum ada catatan audit.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Pelaku</TableHead>
                    <TableHead>Entitas</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Alasan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logsQuery.data.items.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString("id-ID")}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{log.actor.name}</div>
                        <div className="text-xs text-muted-foreground">{log.actor.role}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{log.entity}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{log.action}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">{log.reason}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <PaginationControls meta={logsQuery.data.meta} onPageChange={setPage} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
