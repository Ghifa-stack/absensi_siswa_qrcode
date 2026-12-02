"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { apiFetch } from "@/lib/http/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ImportErrorRow {
  rowNumber: number;
  identifier: string;
  errors: string[];
}

interface PreviewResponse {
  totalRows: number;
  validRows: Array<{
    rowNumber: number;
    nis?: string;
    nip?: string;
    name: string;
    className?: string;
    role?: string;
    email: string | null;
  }>;
  errorRows: ImportErrorRow[];
}

interface CommitResponse {
  imported: Array<{
    nis?: string;
    nip?: string;
    name: string;
    className?: string;
    role?: string;
    initialPassword: string;
  }>;
  errorRows: ImportErrorRow[];
}

function ImportTabPanel({ target }: { target: "students" | "teachers" }) {
  const queryClient = useQueryClient();
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<PreviewResponse | null>(null);
  const [committed, setCommitted] = React.useState<CommitResponse | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const label = target === "students" ? "Siswa" : "Guru";

  const previewMutation = useMutation({
    mutationFn: async (selectedFile: File) => {
      const formData = new FormData();
      formData.append("target", target);
      formData.append("file", selectedFile);
      return apiFetch<PreviewResponse>("/api/admin/import/preview", {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: (data) => {
      setErrorMsg(null);
      setCommitted(null);
      setPreview(data);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memvalidasi berkas impor.");
    },
  });

  const commitMutation = useMutation({
    mutationFn: async (selectedFile: File) => {
      const formData = new FormData();
      formData.append("target", target);
      formData.append("file", selectedFile);
      return apiFetch<CommitResponse>("/api/admin/import/commit", {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: (data) => {
      setErrorMsg(null);
      setCommitted(data);
      setPreview(null);
      queryClient.invalidateQueries({
        queryKey: [target === "students" ? "admin-students" : "admin-teachers"],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengeksekusi impor data.");
    },
  });

  function downloadCredentialsCsv() {
    if (!committed || committed.imported.length === 0) return;
    const header =
      target === "students"
        ? "nis,nama,kelas,kata_sandi_awal\n"
        : "nip,nama,peran,kata_sandi_awal\n";
    const lines = committed.imported.map((item) =>
      target === "students"
        ? `${item.nis},"${item.name}","${item.className ?? ""}",${item.initialPassword}`
        : `${item.nip},"${item.name}",${item.role ?? "GURU"},${item.initialPassword}`
    );
    const blob = new Blob([header + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `kredensial-awal-${target === "students" ? "siswa" : "guru"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="size-5 text-primary" />
            <span>Impor Massal {label}</span>
          </CardTitle>
          <CardDescription>
            Unduh template Excel (.xlsx) atau CSV, isi data, lalu unggah untuk pratinjau validasi
            sebelum disimpan. Akun baru otomatis mendapat kata sandi awal yang wajib diganti saat
            login pertama.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2"
              render={
                <a href={`/api/admin/import/template?target=${target}&format=xlsx`} download />
              }
            >
              <Download className="size-4" />
              <span>Unduh Template Excel (.xlsx)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2"
              render={
                <a href={`/api/admin/import/template?target=${target}&format=csv`} download />
              }
            >
              <Download className="size-4" />
              <span>Unduh Template CSV</span>
            </Button>
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center">
            <Input
              type="file"
              accept=".xlsx,.csv"
              className="min-h-11"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                setFile(picked);
                setPreview(null);
                setCommitted(null);
                setErrorMsg(null);
              }}
            />
            <Button
              type="button"
              className="min-h-11 shrink-0 gap-2"
              disabled={!file || previewMutation.isPending}
              onClick={() => file && previewMutation.mutate(file)}
            >
              {previewMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              <span>Pratinjau &amp; Validasi</span>
            </Button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {errorMsg}
            </div>
          )}
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Hasil Pratinjau Validasi</CardTitle>
              <CardDescription>
                Total {preview.totalRows} baris • {preview.validRows.length} valid •{" "}
                {preview.errorRows.length} bermasalah
              </CardDescription>
            </div>

            <Button
              type="button"
              className="min-h-11 gap-2"
              disabled={preview.validRows.length === 0 || commitMutation.isPending}
              onClick={() => file && commitMutation.mutate(file)}
            >
              {commitMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              <span>Impor {preview.validRows.length} Baris Valid</span>
            </Button>
          </CardHeader>

          <CardContent className="space-y-4">
            {preview.errorRows.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-destructive">
                  <AlertTriangle className="size-4" />
                  <span>Laporan Baris Error ({preview.errorRows.length})</span>
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Baris</TableHead>
                        <TableHead>{target === "students" ? "NIS" : "NIP"}</TableHead>
                        <TableHead>Keterangan Error</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.errorRows.map((err) => (
                        <TableRow key={`${err.rowNumber}-${err.identifier}`}>
                          <TableCell>#{err.rowNumber}</TableCell>
                          <TableCell className="font-mono text-xs">{err.identifier}</TableCell>
                          <TableCell className="text-destructive">
                            {err.errors.join("; ")}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {preview.validRows.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">
                  Baris Siap Diimpor ({preview.validRows.length})
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Baris</TableHead>
                        <TableHead>{target === "students" ? "NIS" : "NIP"}</TableHead>
                        <TableHead>Nama</TableHead>
                        <TableHead>{target === "students" ? "Kelas" : "Peran"}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.validRows.map((row) => (
                        <TableRow key={row.rowNumber}>
                          <TableCell>#{row.rowNumber}</TableCell>
                          <TableCell className="font-mono text-xs">{row.nis ?? row.nip}</TableCell>
                          <TableCell>{row.name}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{row.className ?? row.role}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {committed && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base text-emerald-700">
                Impor Selesai ({committed.imported.length} akun dibuat)
              </CardTitle>
              <CardDescription>
                Simpan daftar kata sandi awal di bawah ini. Pengguna wajib menggantinya saat login
                pertama.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2"
              onClick={downloadCredentialsCsv}
            >
              <Download className="size-4" />
              <span>Unduh Kredensial (CSV)</span>
            </Button>
          </CardHeader>

          <CardContent>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{target === "students" ? "NIS" : "NIP"}</TableHead>
                    <TableHead>Nama</TableHead>
                    <TableHead>{target === "students" ? "Kelas" : "Peran"}</TableHead>
                    <TableHead>Kata Sandi Awal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {committed.imported.map((item) => (
                    <TableRow key={item.nis ?? item.nip}>
                      <TableCell className="font-mono text-xs">{item.nis ?? item.nip}</TableCell>
                      <TableCell>{item.name}</TableCell>
                      <TableCell>{item.className ?? item.role}</TableCell>
                      <TableCell className="font-mono font-semibold">
                        {item.initialPassword}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function ImportManager() {
  return (
    <Tabs defaultValue="students" className="space-y-4">
      <TabsList className="h-11">
        <TabsTrigger value="students" className="min-h-9 px-4">
          Impor Siswa
        </TabsTrigger>
        <TabsTrigger value="teachers" className="min-h-9 px-4">
          Impor Guru
        </TabsTrigger>
      </TabsList>

      <TabsContent value="students">
        <ImportTabPanel target="students" />
      </TabsContent>
      <TabsContent value="teachers">
        <ImportTabPanel target="teachers" />
      </TabsContent>
    </Tabs>
  );
}
