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

interface TeacherItem {
  id: string;
  nip: string;
  user: {
    id: string;
    name: string;
    identifier: string;
    email: string | null;
    role: "GURU" | "WALI_KELAS";
    isActive: boolean;
    activeSessionId: string | null;
  };
  homeroomClasses: Array<{ id: string; name: string }>;
}

interface TeachersResponse {
  items: TeacherItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const teacherFormSchema = z.object({
  nip: z.string().trim().min(5, "NIP minimal 5 karakter").max(30),
  name: z.string().trim().min(2, "Nama guru wajib diisi").max(120),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
  role: z.enum(["GURU", "WALI_KELAS"]),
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

type TeacherFormValues = z.infer<typeof teacherFormSchema>;

export function TeachersManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TeacherItem | null>(null);
  const [passwordNotice, setPasswordNotice] = React.useState<string | null>(null);
  const [feedbackError, setFeedbackError] = React.useState<string | null>(null);

  const teachersQuery = useQuery({
    queryKey: ["admin-teachers", search, roleFilter, statusFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("isActive", statusFilter);
      return apiFetch<TeachersResponse>(`/api/admin/teachers?${params.toString()}`);
    },
  });

  const form = useForm<TeacherFormValues>({
    resolver: zodResolver(teacherFormSchema),
    defaultValues: {
      nip: "",
      name: "",
      email: "",
      role: "GURU",
      password: "",
      isActive: true,
      reason: "",
    },
  });

  function openCreateDialog() {
    setEditing(null);
    setFeedbackError(null);
    form.reset({
      nip: "",
      name: "",
      email: "",
      role: "GURU",
      password: "",
      isActive: true,
      reason: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: TeacherItem) {
    setEditing(item);
    setFeedbackError(null);
    form.reset({
      nip: item.nip,
      name: item.user.name,
      email: item.user.email ?? "",
      role: item.user.role,
      password: "",
      isActive: item.user.isActive,
      reason: "",
    });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: TeacherFormValues) => {
      if (editing) {
        return apiFetch<TeacherItem>(`/api/admin/teachers/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(values),
        });
      }
      return apiFetch<{ teacher: TeacherItem; initialPassword: string | null }>(
        "/api/admin/teachers",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
      setDialogOpen(false);
      if ("initialPassword" in result && result.initialPassword) {
        setPasswordNotice(
          `Guru ${result.teacher.user.name} (${result.teacher.nip}) dibuat dengan kata sandi awal: ${result.initialPassword}`
        );
      }
    },
    onError: (err) => {
      setFeedbackError(err instanceof Error ? err.message : "Gagal menyimpan data guru.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/teachers/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
    },
    onError: (err) => {
      setFeedbackError(err instanceof Error ? err.message : "Gagal menghapus data guru.");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/admin/users/${userId}/revoke-session`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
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

      {feedbackError && !dialogOpen && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {feedbackError}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Daftar Guru &amp; Wali Kelas</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Guru</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama, NIP, atau email..."
                className="min-h-11 pl-9"
              />
            </div>

            <select
              aria-label="Filter peran guru"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua Peran</option>
              <option value="GURU">Guru Mapel</option>
              <option value="WALI_KELAS">Wali Kelas</option>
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

          {teachersQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat data guru...
            </div>
          ) : teachersQuery.isError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {teachersQuery.error.message}
            </div>
          ) : !teachersQuery.data || teachersQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada data guru yang sesuai.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>NIP</TableHead>
                      <TableHead>Nama Guru</TableHead>
                      <TableHead>Peran</TableHead>
                      <TableHead>Wali Kelas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teachersQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs sm:text-sm">{item.nip}</TableCell>
                        <TableCell>
                          <div className="font-medium">{item.user.name}</div>
                          {item.user.email && (
                            <div className="text-xs text-muted-foreground">{item.user.email}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{item.user.role}</Badge>
                        </TableCell>
                        <TableCell>
                          {item.homeroomClasses.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {item.homeroomClasses.map((cls) => (
                                <Badge key={cls.id} variant="secondary">
                                  {cls.name}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.user.isActive ? "default" : "secondary"}>
                            {item.user.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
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
                                if (window.confirm(`Hapus guru ${item.user.name}?`)) {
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
                meta={teachersQuery.data.meta}
                onPageChange={(next) => setPage(next)}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah Data Guru" : "Tambah Guru Baru"}</DialogTitle>
            <DialogDescription>
              Penunjukan wali kelas juga dapat diatur langsung dari menu Kelas &amp; Wali Kelas.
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
                <Label htmlFor="nip">NIP</Label>
                <Input id="nip" className="min-h-11" {...form.register("nip")} />
                {form.formState.errors.nip && (
                  <p className="text-xs text-destructive">{form.formState.errors.nip.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="role">Peran</Label>
                <select
                  id="role"
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  {...form.register("role")}
                >
                  <option value="GURU">GURU</option>
                  <option value="WALI_KELAS">WALI_KELAS</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name">Nama Lengkap &amp; Gelar</Label>
              <Input id="name" className="min-h-11" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email (Opsional)</Label>
                <Input id="email" type="email" className="min-h-11" {...form.register("email")} />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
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
