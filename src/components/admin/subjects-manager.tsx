"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { z } from "zod";
import { apiFetch } from "@/lib/http/client";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface SubjectItem {
  id: string;
  name: string;
  code: string | null;
  _count: { schedules: number };
}

interface SubjectsResponse {
  items: SubjectItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const subjectFormSchema = z.object({
  name: z.string().trim().min(2, "Nama mata pelajaran wajib diisi").max(100),
  code: z.string().trim().max(20).optional(),
  reason: z.string().trim().max(200).optional(),
});

type SubjectFormValues = z.infer<typeof subjectFormSchema>;

export function SubjectsManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SubjectItem | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const subjectsQuery = useQuery({
    queryKey: ["admin-subjects", search, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (search.trim()) params.set("search", search.trim());
      return apiFetch<SubjectsResponse>(`/api/admin/subjects?${params.toString()}`);
    },
  });

  const form = useForm<SubjectFormValues>({
    resolver: zodResolver(subjectFormSchema),
    defaultValues: { name: "", code: "", reason: "" },
  });

  function openCreateDialog() {
    setEditing(null);
    setErrorMsg(null);
    form.reset({ name: "", code: "", reason: "" });
    setDialogOpen(true);
  }

  function openEditDialog(item: SubjectItem) {
    setEditing(item);
    setErrorMsg(null);
    form.reset({ name: item.name, code: item.code ?? "", reason: "" });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: SubjectFormValues) => {
      if (editing) {
        return apiFetch(`/api/admin/subjects/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(values),
        });
      }
      return apiFetch("/api/admin/subjects", {
        method: "POST",
        body: JSON.stringify(values),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-subjects"] });
      setDialogOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan mata pelajaran.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/subjects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-subjects"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus mata pelajaran.");
    },
  });

  return (
    <div className="space-y-4">
      {errorMsg && !dialogOpen && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Daftar Mata Pelajaran</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Mapel</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama atau kode mapel..."
              className="min-h-11 pl-9"
            />
          </div>

          {subjectsQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat mata pelajaran...
            </div>
          ) : !subjectsQuery.data || subjectsQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada data mata pelajaran.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama Mata Pelajaran</TableHead>
                      <TableHead>Jadwal Terkait</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subjectsQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          {item.code ? (
                            <Badge variant="outline">{item.code}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>{item._count.schedules} jadwal</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11"
                              onClick={() => openEditDialog(item)}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-destructive"
                              onClick={() => {
                                if (window.confirm(`Hapus mata pelajaran ${item.name}?`)) {
                                  deleteMutation.mutate(item.id);
                                }
                              }}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <PaginationControls meta={subjectsQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah Mata Pelajaran" : "Tambah Mata Pelajaran"}</DialogTitle>
          </DialogHeader>

          {errorMsg && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {errorMsg}
            </div>
          )}

          <form
            onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="name">Nama Mata Pelajaran</Label>
              <Input id="name" className="min-h-11" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="code">Kode (Opsional)</Label>
              <Input
                id="code"
                placeholder="Contoh: BIO"
                className="min-h-11"
                {...form.register("code")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason">Alasan Perubahan (Audit Log)</Label>
              <Input id="reason" className="min-h-11" {...form.register("reason")} />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="min-h-11" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
