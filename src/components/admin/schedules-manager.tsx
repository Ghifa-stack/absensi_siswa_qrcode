"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { z } from "zod";
import { DAY_OF_WEEK_LABELS } from "@/lib/attendance-rules/time";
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

interface ScheduleItem {
  id: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  class: {
    id: string;
    name: string;
    academicYear: { id: string; name: string; isActive: boolean };
  };
  subject: { id: string; name: string; code: string | null };
  teacher: { id: string; nip: string; user: { id: string; name: string } };
}

interface SchedulesResponse {
  items: ScheduleItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

interface ClassOption {
  id: string;
  name: string;
  academicYear: { id: string; name: string };
}

interface SubjectOption {
  id: string;
  name: string;
  code: string | null;
}

interface TeacherOption {
  id: string;
  nip: string;
  user: { id: string; name: string };
}

const scheduleFormSchema = z
  .object({
    classId: z.string().min(1, "Kelas wajib dipilih"),
    subjectId: z.string().min(1, "Mata pelajaran wajib dipilih"),
    teacherId: z.string().min(1, "Guru wajib dipilih"),
    dayOfWeek: z.number().int().min(1).max(7),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Format jam mulai HH:mm"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Format jam selesai HH:mm"),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: "Jam selesai harus lebih besar dari jam mulai",
    path: ["endTime"],
  });

type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;

export function SchedulesManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [classFilter, setClassFilter] = React.useState("");
  const [teacherFilter, setTeacherFilter] = React.useState("");
  const [dayFilter, setDayFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ScheduleItem | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const classesQuery = useQuery({
    queryKey: ["admin-classes-options"],
    queryFn: () => apiFetch<{ items: ClassOption[] }>("/api/admin/classes?page=1&pageSize=100"),
  });

  const subjectsQuery = useQuery({
    queryKey: ["admin-subjects-options"],
    queryFn: () => apiFetch<{ items: SubjectOption[] }>("/api/admin/subjects?page=1&pageSize=100"),
  });

  const teachersQuery = useQuery({
    queryKey: ["admin-teachers-options"],
    queryFn: () => apiFetch<{ items: TeacherOption[] }>("/api/admin/teachers?page=1&pageSize=100"),
  });

  const schedulesQuery = useQuery({
    queryKey: ["admin-schedules", search, classFilter, teacherFilter, dayFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (search.trim()) params.set("search", search.trim());
      if (classFilter) params.set("classId", classFilter);
      if (teacherFilter) params.set("teacherId", teacherFilter);
      if (dayFilter) params.set("dayOfWeek", dayFilter);
      return apiFetch<SchedulesResponse>(`/api/admin/schedules?${params.toString()}`);
    },
  });

  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      classId: "",
      subjectId: "",
      teacherId: "",
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "08:30",
      reason: "",
    },
  });

  function openCreateDialog() {
    setEditing(null);
    setErrorMsg(null);
    form.reset({
      classId: classesQuery.data?.items[0]?.id ?? "",
      subjectId: subjectsQuery.data?.items[0]?.id ?? "",
      teacherId: teachersQuery.data?.items[0]?.id ?? "",
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "08:30",
      reason: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: ScheduleItem) {
    setEditing(item);
    setErrorMsg(null);
    form.reset({
      classId: item.classId,
      subjectId: item.subjectId,
      teacherId: item.teacherId,
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: item.endTime,
      reason: "",
    });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: ScheduleFormValues) => {
      if (editing) {
        return apiFetch(`/api/admin/schedules/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(values),
        });
      }
      return apiFetch("/api/admin/schedules", {
        method: "POST",
        body: JSON.stringify(values),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-schedules"] });
      setDialogOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan jadwal pelajaran.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/schedules/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-schedules"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus jadwal pelajaran.");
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
          <CardTitle className="text-lg">Manajemen Jadwal Pelajaran</CardTitle>
          <Button type="button" className="min-h-11 gap-2" onClick={openCreateDialog}>
            <Plus className="size-4" />
            <span>Tambah Jadwal</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari kelas, mapel, atau guru..."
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
              aria-label="Filter guru"
              value={teacherFilter}
              onChange={(e) => {
                setTeacherFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua Guru</option>
              {teachersQuery.data?.items.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.user.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter hari"
              value={dayFilter}
              onChange={(e) => {
                setDayFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua Hari</option>
              {Object.entries(DAY_OF_WEEK_LABELS).map(([num, label]) => (
                <option key={num} value={num}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {schedulesQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Memuat jadwal pelajaran...
            </div>
          ) : !schedulesQuery.data || schedulesQuery.data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada jadwal pelajaran yang sesuai.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Hari &amp; Jam</TableHead>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Mata Pelajaran</TableHead>
                      <TableHead>Guru Pengajar</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedulesQuery.data.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="font-medium">
                            {DAY_OF_WEEK_LABELS[item.dayOfWeek] ?? `Hari ${item.dayOfWeek}`}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {item.startTime} – {item.endTime}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{item.class.name}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{item.subject.name}</TableCell>
                        <TableCell>{item.teacher.user.name}</TableCell>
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
                                if (
                                  window.confirm(
                                    `Hapus jadwal ${item.subject.name} kelas ${item.class.name}?`
                                  )
                                ) {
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

              <PaginationControls meta={schedulesQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah Jadwal Pelajaran" : "Tambah Jadwal Pelajaran"}
            </DialogTitle>
            <DialogDescription>
              Sistem otomatis mendeteksi bentrok jam pelajaran pada kelas maupun guru yang sama.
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

              <div className="space-y-1.5">
                <Label htmlFor="subjectId">Mata Pelajaran</Label>
                <select
                  id="subjectId"
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  {...form.register("subjectId")}
                >
                  <option value="">Pilih Mapel</option>
                  {subjectsQuery.data?.items.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.name}
                    </option>
                  ))}
                </select>
                {form.formState.errors.subjectId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.subjectId.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="teacherId">Guru Pengajar</Label>
              <select
                id="teacherId"
                className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                {...form.register("teacherId")}
              >
                <option value="">Pilih Guru</option>
                {teachersQuery.data?.items.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.user.name} ({t.nip})
                  </option>
                ))}
              </select>
              {form.formState.errors.teacherId && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.teacherId.message}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="dayOfWeek">Hari</Label>
                <select
                  id="dayOfWeek"
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  {...form.register("dayOfWeek", { valueAsNumber: true })}
                >
                  {Object.entries(DAY_OF_WEEK_LABELS).map(([num, label]) => (
                    <option key={num} value={Number(num)}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="startTime">Jam Mulai</Label>
                <Input
                  id="startTime"
                  type="time"
                  className="min-h-11"
                  {...form.register("startTime")}
                />
                {form.formState.errors.startTime && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.startTime.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="endTime">Jam Selesai</Label>
                <Input
                  id="endTime"
                  type="time"
                  className="min-h-11"
                  {...form.register("endTime")}
                />
                {form.formState.errors.endTime && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.endTime.message}
                  </p>
                )}
              </div>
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
