"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { KeyRound, Loader2, Pencil, Plus, Search, ShieldOff, Trash2 } from "lucide-react";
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

interface ClassOption {
  id: string;
  name: string;
  academicYear: { id: string; name: string };
}

interface AcademicYearOption {
  id: string;
  name: string;
}

interface StudentItem {
  id: string;
  nis: string;
  classId: string;
  parentContact: string;
  user: {
    id: string;
    name: string;
    identifier: string;
    email: string | null;
    isActive: boolean;
    mustChangePassword: boolean;
    activeSessionId: string | null;
  };
  class: {
    id: string;
    name: string;
    academicYear: { id: string; name: string };
  };
}

interface StudentsResponse {
  items: StudentItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const studentFormSchema = z.object({
  nis: z.string().trim().min(4, "NIS minimal 4 karakter").max(30),
  name: z.string().trim().min(2, "Nama siswa wajib diisi").max(120),
  classId: z.string().min(1, "Kelas wajib dipilih"),
  parentContact: z.string().trim().min(6, "Kontak orang tua minimal 6 karakter").max(30),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
  password: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine((val) => !val || (val.length >= 8 && /[A-Za-z]/.test(val) && /[0-9]/.test(val)), {
      message: "Kata sandi minimal 8 karakter dengan huruf dan angka",
    }),
  isActive: z.boolean(),
  reason: z.string().trim().max(200).optional(),
});

type StudentFormValues = z.infer<typeof studentFormSchema>;

export function StudentsManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [classFilter, setClassFilter] = React.useState("");
  const [yearFilter, setYearFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StudentItem | null>(null);
  const [generatedPasswordNotice, setGeneratedPasswordNotice] = React.useState<string | null>(null);
  const [feedbackError, setFeedbackError] = React.useState<string | null>(null);

  const classesQuery = useQuery({
    queryKey: ["admin-classes-options"],
    queryFn: () => apiFetch<{ items: ClassOption[] }>("/api/admin/classes?page=1&pageSize=100"),
  });

  const yearsQuery = useQuery({
    queryKey: ["admin-years-options"],
    queryFn: () =>
      apiFetch<{ items: AcademicYearOption[] }>("/api/admin/academic-years?page=1&pageSize=50"),
  });

  const studentsQuery = useQuery({
    queryKey: ["admin-students", search, classFilter, yearFilter, statusFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "10",
      });
      if (search.trim()) params.set("search", search.trim());
      if (classFilter) params.set("classId", classFilter);
      if (yearFilter) params.set("academicYearId", yearFilter);
      if (statusFilter) params.set("isActive", statusFilter);
      return apiFetch<StudentsResponse>(`/api/admin/students?${params.toString()}`);
    },
  });

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      nis: "",
      name: "",
      classId: "",
      parentContact: "",
      email: "",
      password: "",
      isActive: true,
      reason: "",
    },
  });

  function openCreateDialog() {
    setEditing(null);
    setFeedbackError(null);
    form.reset({
      nis: "",
      name: "",
      classId: classesQuery.data?.items[0]?.id ?? "",
      parentContact: "",
      email: "",
      password: "",
      isActive: true,
      reason: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: StudentItem) {
    setEditing(item);
    setFeedbackError(null);
    form.reset({
      nis: item.nis,
      name: item.user.name,
      classId: item.classId,
      parentContact: item.parentContact,
      email: item.user.email ?? "",
      password: "",
      isActive: item.user.isActive,
      reason: "",
    });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: StudentFormValues) => {
      if (editing) {
        return apiFetch<StudentItem>(`/api/admin/students/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(values),
        });
      }
      return apiFetch<{ student: StudentItem; initialPassword: string | null }>(
        "/api/admin/students",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
      setDialogOpen(false);
      if ("initialPassword" in result && result.initialPassword) {
        setGeneratedPasswordNotice(
          `Siswa ${result.student.user.name} (${result.student.nis}) dibuat dengan kata sandi awal: ${result.initialPassword}`
        );
      }
    },
    onError: (err) => {
      setFeedbackError(err instanceof Error ? err.message : "Gagal menyimpan data siswa.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/students/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
    },
    onError: (err) => {
      setFeedbackError(err instanceof Error ? err.message : "Gagal menghapus data siswa.");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/admin/users/${userId}/revoke-session`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
    },
  });

  return (
    <div className="space-y-4">
      {generatedPasswordNotice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 shrink-0" />
            <span>{generatedPasswordNotice}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setGeneratedPasswordNotice(null)}
          >
            Tutup
          </Button>
        </div>
      )}

      {feedbackError && !dialogOpen && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {feedbackError}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Daftar Siswa</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Siswa</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Search & Filters */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama, NIS, atau kontak..."
                className="min-h-11 pl-9"
              />
            </div>

            <select
              aria-label="Filter kelas"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua Kelas</option>
              {classesQuery.data?.items.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.academicYear.name})
                </option>
              ))}
            </select>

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
              {yearsQuery.data?.items.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status aktif"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua Status</option>
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </select>
          </div>

          {studentsQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat data siswa...
            </div>
          ) : studentsQuery.isError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {studentsQuery.error.message}
            </div>
          ) : !studentsQuery.data || studentsQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Tidak ada data siswa yang sesuai dengan filter.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>NIS</TableHead>
                      <TableHead>Nama Siswa</TableHead>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Kontak Orang Tua</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {studentsQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs sm:text-sm">{item.nis}</TableCell>
                        <TableCell>
                          <div className="font-medium">{item.user.name}</div>
                          {item.user.email && (
                            <div className="text-xs text-muted-foreground">{item.user.email}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{item.class.name}</Badge>
                        </TableCell>
                        <TableCell>{item.parentContact}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            <Badge variant={item.user.isActive ? "default" : "secondary"}>
                              {item.user.isActive ? "Aktif" : "Nonaktif"}
                            </Badge>
                            {item.user.activeSessionId && (
                              <Badge variant="outline">Sedang Login</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            {item.user.activeSessionId && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-11"
                                title="Cabut sesi perangkat"
                                aria-label={`Cabut sesi ${item.user.name}`}
                                onClick={() => revokeMutation.mutate(item.user.id)}
                              >
                                <ShieldOff className="size-4" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11"
                              aria-label={`Ubah ${item.user.name}`}
                              onClick={() => openEditDialog(item)}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-destructive"
                              aria-label={`Hapus ${item.user.name}`}
                              onClick={() => {
                                if (window.confirm(`Hapus siswa ${item.user.name}?`)) {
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

              <PaginationControls
                meta={studentsQuery.data.meta}
                onPageChange={(next) => setPage(next)}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah Data Siswa" : "Tambah Siswa Baru"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Perbarui informasi siswa. Kosongkan kata sandi jika tidak ingin mengubahnya."
                : "Kosongkan kata sandi untuk membuat kata sandi awal acak secara otomatis."}
            </DialogDescription>
          </DialogHeader>

          {feedbackError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {feedbackError}
            </div>
          )}

          <form
            onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nis">NIS</Label>
                <Input id="nis" className="min-h-11" {...form.register("nis")} />
                {form.formState.errors.nis && (
                  <p className="text-xs text-destructive">{form.formState.errors.nis.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="classId">Kelas</Label>
                <select
                  id="classId"
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  {...form.register("classId")}
                >
                  <option value="">Pilih Kelas</option>
                  {classesQuery.data?.items.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.academicYear.name})
                    </option>
                  ))}
                </select>
                {form.formState.errors.classId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.classId.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name">Nama Lengkap</Label>
              <Input id="name" className="min-h-11" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="parentContact">Kontak Orang Tua</Label>
                <Input
                  id="parentContact"
                  className="min-h-11"
                  {...form.register("parentContact")}
                />
                {form.formState.errors.parentContact && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.parentContact.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email (Opsional)</Label>
                <Input id="email" type="email" className="min-h-11" {...form.register("email")} />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi (Opsional)</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Otomatis jika kosong"
                  className="min-h-11"
                  {...form.register("password")}
                />
                {form.formState.errors.password && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex items-end pb-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" {...form.register("isActive")} />
                  <span>Akun Aktif</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason">Alasan Perubahan (untuk Audit Log)</Label>
              <Input
                id="reason"
                placeholder="Contoh: Penambahan siswa pindahan"
                className="min-h-11"
                {...form.register("reason")}
              />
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
