"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { KeyRound, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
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

interface StudentOption {
  id: string;
  nis: string;
  user: { name: string };
  class: { name: string };
}

interface ParentItem {
  id: string;
  email: string | null;
  phone: string | null;
  user: {
    id: string;
    name: string;
    identifier: string;
    email: string | null;
    isActive: boolean;
  };
  students: Array<{
    studentId: string;
    relationship: string;
    student: {
      id: string;
      nis: string;
      user: { name: string };
      class: { name: string };
    };
  }>;
}

interface ParentsResponse {
  items: ParentItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const parentFormSchema = z.object({
  name: z.string().trim().min(2, "Nama orang tua wajib diisi").max(120),
  email: z.string().trim().email("Email orang tua wajib valid"),
  phone: z.string().trim().max(30).optional(),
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

type ParentFormValues = z.infer<typeof parentFormSchema>;

export function ParentsManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ParentItem | null>(null);
  const [selectedLinks, setSelectedLinks] = React.useState<
    Array<{ studentId: string; relationship: string }>
  >([]);
  const [studentSearch, setStudentSearch] = React.useState("");
  const [passwordNotice, setPasswordNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const parentsQuery = useQuery({
    queryKey: ["admin-parents", search, statusFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("isActive", statusFilter);
      return apiFetch<ParentsResponse>(`/api/admin/parents?${params.toString()}`);
    },
  });

  const studentsOptionsQuery = useQuery({
    queryKey: ["admin-students-link-options", studentSearch],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", pageSize: "50" });
      if (studentSearch.trim()) params.set("search", studentSearch.trim());
      return apiFetch<{ items: StudentOption[] }>(`/api/admin/students?${params.toString()}`);
    },
  });

  const form = useForm<ParentFormValues>({
    resolver: zodResolver(parentFormSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
      isActive: true,
      reason: "",
    },
  });

  function openCreateDialog() {
    setEditing(null);
    setErrorMsg(null);
    setSelectedLinks([]);
    form.reset({
      name: "",
      email: "",
      phone: "",
      password: "",
      isActive: true,
      reason: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: ParentItem) {
    setEditing(item);
    setErrorMsg(null);
    setSelectedLinks(
      item.students.map((s) => ({
        studentId: s.studentId,
        relationship: s.relationship,
      }))
    );
    form.reset({
      name: item.user.name,
      email: item.email ?? item.user.email ?? "",
      phone: item.phone ?? "",
      password: "",
      isActive: item.user.isActive,
      reason: "",
    });
    setDialogOpen(true);
  }

  function toggleStudentLink(studentId: string) {
    setSelectedLinks((prev) => {
      const exists = prev.some((item) => item.studentId === studentId);
      if (exists) {
        return prev.filter((item) => item.studentId !== studentId);
      }
      return [...prev, { studentId, relationship: "ORANG_TUA" }];
    });
  }

  function updateRelationship(studentId: string, relationship: string) {
    setSelectedLinks((prev) =>
      prev.map((item) => (item.studentId === studentId ? { ...item, relationship } : item))
    );
  }

  const saveMutation = useMutation({
    mutationFn: async (values: ParentFormValues) => {
      const payload = { ...values, studentLinks: selectedLinks };
      if (editing) {
        return apiFetch<ParentItem>(`/api/admin/parents/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<{ parent: ParentItem; initialPassword: string | null }>(
        "/api/admin/parents",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-parents"] });
      setDialogOpen(false);
      if ("initialPassword" in result && result.initialPassword) {
        setPasswordNotice(
          `Akun orang tua ${result.parent.user.name} dibuat dengan kata sandi awal: ${result.initialPassword}`
        );
      }
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan data orang tua.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/parents/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-parents"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus data orang tua.");
    },
  });

  return (
    <div className="space-y-4">
      {passwordNotice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 shrink-0" />
            <span>{passwordNotice}</span>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setPasswordNotice(null)}>
            Tutup
          </Button>
        </div>
      )}

      {errorMsg && !dialogOpen && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Daftar Orang Tua &amp; Relasi Siswa</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Orang Tua</span>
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
                placeholder="Cari nama, email, atau nomor HP..."
                className="min-h-11 pl-9"
              />
            </div>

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

          {parentsQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat data orang tua...
            </div>
          ) : !parentsQuery.data || parentsQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada data orang tua.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Orang Tua</TableHead>
                      <TableHead>Kontak</TableHead>
                      <TableHead>Siswa Terkait</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parentsQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.user.name}</TableCell>
                        <TableCell className="text-xs sm:text-sm">
                          <div>{item.email ?? item.user.email}</div>
                          {item.phone && <div className="text-muted-foreground">{item.phone}</div>}
                        </TableCell>
                        <TableCell>
                          {item.students.length === 0 ? (
                            <span className="text-xs text-muted-foreground">Belum ditautkan</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {item.students.map((link) => (
                                <Badge key={link.studentId} variant="secondary">
                                  {link.student.user.name} ({link.student.class.name})
                                </Badge>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.user.isActive ? "default" : "secondary"}>
                            {item.user.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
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
                                if (window.confirm(`Hapus akun orang tua ${item.user.name}?`)) {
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

              <PaginationControls meta={parentsQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah Orang Tua & Relasi" : "Tambah Orang Tua Baru"}
            </DialogTitle>
            <DialogDescription>
              Satu akun orang tua dapat terhubung ke lebih dari satu siswa, dan sebaliknya.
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Nama Orang Tua</Label>
                <Input id="name" className="min-h-11" {...form.register("name")} />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email (untuk Masuk)</Label>
                <Input id="email" type="email" className="min-h-11" {...form.register("email")} />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="phone">No. HP / WhatsApp</Label>
                <Input id="phone" className="min-h-11" {...form.register("phone")} />
              </div>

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
            </div>

            <div className="space-y-2 rounded-lg border p-3">
              <Label>Hubungkan ke Siswa ({selectedLinks.length} dipilih)</Label>
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Cari siswa berdasarkan nama atau NIS..."
                className="min-h-11"
              />
              <div className="max-h-44 space-y-2 overflow-y-auto pt-1">
                {studentsOptionsQuery.data?.items.map((student) => {
                  const currentLink = selectedLinks.find((l) => l.studentId === student.id);
                  return (
                    <div
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-sm"
                    >
                      <label className="flex min-h-9 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          className="size-4"
                          checked={Boolean(currentLink)}
                          onChange={() => toggleStudentLink(student.id)}
                        />
                        <span>
                          {student.user.name} ({student.nis} • {student.class.name})
                        </span>
                      </label>
                      {currentLink && (
                        <select
                          value={currentLink.relationship}
                          onChange={(e) => updateRelationship(student.id, e.target.value)}
                          className="min-h-9 rounded border border-input bg-background px-2 text-xs"
                        >
                          <option value="ORANG_TUA">ORANG_TUA</option>
                          <option value="AYAH">AYAH</option>
                          <option value="IBU">IBU</option>
                          <option value="WALI">WALI</option>
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" {...form.register("isActive")} />
              <span>Akun Aktif</span>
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
