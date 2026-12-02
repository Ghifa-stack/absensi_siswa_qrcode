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
  DialogDescription,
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

interface AcademicYearOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface TeacherOption {
  id: string;
  nip: string;
  user: { id: string; name: string };
}

interface ClassItem {
  id: string;
  name: string;
  academicYearId: string;
  homeroomTeacherId: string | null;
  academicYear: { id: string; name: string; isActive: boolean };
  homeroomTeacher: { id: string; user: { id: string; name: string } } | null;
  _count: { students: number };
}

interface ClassesResponse {
  items: ClassItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const classFormSchema = z.object({
  name: z.string().trim().min(2, "Nama kelas wajib diisi").max(40),
  academicYearId: z.string().min(1, "Tahun ajaran wajib dipilih"),
  homeroomTeacherId: z.string().optional(),
  reason: z.string().trim().max(200).optional(),
});

type ClassFormValues = z.infer<typeof classFormSchema>;

export function ClassesManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [yearFilter, setYearFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ClassItem | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const yearsQuery = useQuery({
    queryKey: ["admin-years-options"],
    queryFn: () =>
      apiFetch<{ items: AcademicYearOption[] }>("/api/admin/academic-years?page=1&pageSize=50"),
  });

  const teachersQuery = useQuery({
    queryKey: ["admin-teachers-options"],
    queryFn: () => apiFetch<{ items: TeacherOption[] }>("/api/admin/teachers?page=1&pageSize=100"),
  });

  const classesQuery = useQuery({
    queryKey: ["admin-classes", search, yearFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (search.trim()) params.set("search", search.trim());
      if (yearFilter) params.set("academicYearId", yearFilter);
      return apiFetch<ClassesResponse>(`/api/admin/classes?${params.toString()}`);
    },
  });

  const form = useForm<ClassFormValues>({
    resolver: zodResolver(classFormSchema),
    defaultValues: { name: "", academicYearId: "", homeroomTeacherId: "", reason: "" },
  });

  function openCreateDialog() {
    setEditing(null);
    setErrorMsg(null);
    const activeYear = yearsQuery.data?.items.find((y) => y.isActive) ?? yearsQuery.data?.items[0];
    form.reset({
      name: "",
      academicYearId: activeYear?.id ?? "",
      homeroomTeacherId: "",
      reason: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: ClassItem) {
    setEditing(item);
    setErrorMsg(null);
    form.reset({
      name: item.name,
      academicYearId: item.academicYearId,
      homeroomTeacherId: item.homeroomTeacherId ?? "",
      reason: "",
    });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: ClassFormValues) => {
      const payload = {
        ...values,
        homeroomTeacherId: values.homeroomTeacherId || null,
      };
      if (editing) {
        return apiFetch(`/api/admin/classes/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }
      return apiFetch("/api/admin/classes", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-classes"] });
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
      setDialogOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan kelas.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/classes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-classes"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus kelas.");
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
          <CardTitle className="text-lg">Daftar Kelas &amp; Wali Kelas</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Kelas</span>
          </Button>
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
                placeholder="Cari nama kelas..."
                className="min-h-11 pl-9"
              />
            </div>

            <select
              aria-label="Filter tahun ajaran"
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua Tahun Ajaran</option>
              {yearsQuery.data?.items.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </div>

          {classesQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat data kelas...
            </div>
          ) : !classesQuery.data || classesQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada data kelas.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Kelas</TableHead>
                      <TableHead>Tahun Ajaran</TableHead>
                      <TableHead>Wali Kelas</TableHead>
                      <TableHead>Jumlah Siswa</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {classesQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>
                          <Badge variant={item.academicYear.isActive ? "default" : "outline"}>
                            {item.academicYear.name}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {item.homeroomTeacher ? (
                            item.homeroomTeacher.user.name
                          ) : (
                            <span className="text-xs text-muted-foreground">Belum ditunjuk</span>
                          )}
                        </TableCell>
                        <TableCell>{item._count.students} siswa</TableCell>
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
                                if (window.confirm(`Hapus kelas ${item.name}?`)) {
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

              <PaginationControls meta={classesQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah Data Kelas" : "Tambah Kelas Baru"}</DialogTitle>
            <DialogDescription>
              Penunjukan wali kelas otomatis memperbarui peran guru menjadi WALI_KELAS.
            </DialogDescription>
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
              <Label htmlFor="name">Nama Kelas</Label>
              <Input
                id="name"
                placeholder="Contoh: XI-IPA-1"
                className="min-h-11"
                {...form.register("name")}
              />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="academicYearId">Tahun Ajaran</Label>
              <select
                id="academicYearId"
                className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                {...form.register("academicYearId")}
              >
                <option value="">Pilih Tahun Ajaran</option>
                {yearsQuery.data?.items.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.isActive ? "(Aktif)" : ""}
                  </option>
                ))}
              </select>
              {form.formState.errors.academicYearId && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.academicYearId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="homeroomTeacherId">Wali Kelas (Opsional)</Label>
              <select
                id="homeroomTeacherId"
                className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                {...form.register("homeroomTeacherId")}
              >
                <option value="">Belum ditunjuk</option>
                {teachersQuery.data?.items.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.user.name} ({t.nip})
                  </option>
                ))}
              </select>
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
