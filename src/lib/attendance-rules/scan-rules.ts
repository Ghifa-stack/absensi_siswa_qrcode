/** Determine HADIR or TERLAMBAT based on session openedAt and lateToleranceMinutes. */
export function resolveScanAttendanceStatus(params: {
  openedAt: Date;
  lateToleranceMinutes: number;
  scannedAt: Date;
}): "HADIR" | "TERLAMBAT" {
  const deadlineMs = params.openedAt.getTime() + params.lateToleranceMinutes * 60 * 1000;
  return params.scannedAt.getTime() <= deadlineMs ? "HADIR" : "TERLAMBAT";
}

/** Validate optional network/geofence setting (hook ready for future phases). */
export function checkNetworkValidationRule(params: {
  enabled: boolean;
  clientIp: string;
}): { allowed: true } | { allowed: false; message: string } {
  if (!params.enabled) {
    return { allowed: true };
  }
  if (!params.clientIp || params.clientIp === "unknown") {
    return {
      allowed: false,
      message: "Validasi jaringan sekolah gagal: alamat IP perangkat tidak terdeteksi.",
    };
  }
  return { allowed: true };
}
