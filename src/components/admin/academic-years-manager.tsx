"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { CheckCircle2, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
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

interface AcademicYearItem {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  _count: { classes: number };
}

interface AcademicYearsResponse {
  items: AcademicYearItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const yearFormSchema = z
  .object({
    name: z.string().trim().min(4, "Nama tahun ajaran wajib diisi").max(40),
    startDate: z.string().min(1, "Tanggal mulai wajib diisi"),
    endDate: z.string().min(1, "Tanggal selesai wajib diisi"),
    isActive: z.boolean(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((data) => new Date(data.endDate) > new Date(data.startDate), {
    message: "Tanggal selesai harus setelah tanggal mulai",
    path: ["endDate"],
  });

type YearFormValues = z.infer<typeof yearFormSchema>;

function toInputDate(isoString: string): string {
  return isoString.slice(0, 10);
}

export function AcademicYearsManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AcademicYearItem | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const yearsQuery = useQuery({
    queryKey: ["admin-academic-years", search, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (search.trim()) params.set("search", search.trim());
      return apiFetch<AcademicYearsResponse>(`/api/admin/academic-years?${params.toString()}`);
    },
  });

  const form = useForm<YearFormValues>({
    resolver: zodResolver(yearFormSchema),
    defaultValues: {
      name: "",
      startDate: "",
      endDate: "",
      isActive: false,
      reason: "",
    },
  });

  function openCreateDialog() {
    setEditing(null);
    setErrorMsg(null);
    form.reset({
      name: "",
      startDate: "",
      endDate: "",
      isActive: false,
      reason: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: AcademicYearItem) {
    setEditing(item);
    setErrorMsg(null);
    form.reset({
      name: item.name,
      startDate: toInputDate(item.startDate),
      endDate: toInputDate(item.endDate),
      isActive: item.isActive,
      reason: "",
    });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: YearFormValues) => {
      if (editing) {
        return apiFetch(`/api/admin/academic-years/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(values),
        });
      }
      return apiFetch("/api/admin/academic-years", {
        method: "POST",
        body: JSON.stringify(values),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-academic-years"] });
      queryClient.invalidateQueries({ queryKey: ["admin-years-options"] });
      setDialogOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan tahun ajaran.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/academic-years/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-academic-years"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus tahun ajaran.");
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
          <CardTitle className="text-lg">Daftar Tahun Ajaran</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Tahun Ajaran</span>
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
              placeholder="Cari tahun ajaran..."
              className="min-h-11 pl-9"
            />
          </div>

          {yearsQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat tahun ajaran...
            </div>
          ) : !yearsQuery.data || yearsQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada data tahun ajaran.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tahun Ajaran</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead>Jumlah Kelas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {yearsQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell className="text-xs sm:text-sm">
                          {toInputDate(item.startDate)} s.d. {toInputDate(item.endDate)}
                        </TableCell>
                        <TableCell>{item._count.classes} kelas</TableCell>
                        <TableCell>
                          {item.isActive ? (
                            <Badge className="gap-1">
                              <CheckCircle2 className="size-3" />
                              Aktif
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Nonaktif</Badge>
                          )}
                        </TableCell>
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
                                if (window.confirm(`Hapus tahun ajaran ${item.name}?`)) {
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

              <PaginationControls meta={yearsQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah Tahun Ajaran" : "Tambah Tahun Ajaran"}</DialogTitle>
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
              <Label htmlFor="name">Nama Tahun Ajaran</Label>
              <Input
                id="name"
                placeholder="Contoh: 2027/2028"
                className="min-h-11"
                {...form.register("name")}
              />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="startDate">Tanggal Mulai</Label>
                <Input
                  id="startDate"
                  type="date"
                  className="min-h-11"
                  {...form.register("startDate")}
                />
                {form.formState.errors.startDate && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.startDate.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="endDate">Tanggal Selesai</Label>
                <Input
                  id="endDate"
                  type="date"
                  className="min-h-11"
                  {...form.register("endDate")}
                />
                {form.formState.errors.endDate && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.endDate.message}
                  </p>
                )}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" {...form.register("isActive")} />
              <span>Jadikan Tahun Ajaran Aktif (menonaktifkan tahun ajaran lain)</span>
            </label>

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
