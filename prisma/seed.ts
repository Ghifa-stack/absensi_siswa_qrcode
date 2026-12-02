import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";
import { DEFAULT_SETTINGS } from "../src/lib/attendance-rules/constants";

const prisma = new PrismaClient();

const DEFAULT_DEV_PASSWORD = "Sekolah123!";

const STUDENT_NAMES = [
  "Aditya Pratama",
  "Aisyah Rahmawati",
  "Alif Nugroho",
  "Amanda Putri",
  "Bagas Saputra",
  "Bunga Lestari",
  "Cahya Ramadhan",
  "Citra Kusuma",
  "Dimas Wijaya",
  "Dina Permata",
  "Eka Santoso",
  "Fajar Hidayat",
  "Farah Azzahra",
  "Galih Permana",
  "Gita Maharani",
  "Hafiz Maulana",
  "Hana Puspita",
  "Ilham Kurniawan",
  "Indah Sari",
  "Joko Susilo",
  "Kayla Salsabila",
  "Lutfi Hakim",
  "Maya Anggraini",
  "Nabilah Utami",
  "Oki Setiawan",
  "Putri Wulandari",
  "Rafi Akbar",
  "Rina Oktaviani",
  "Satria Wibowo",
  "Tiara Novita",
] as const;

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEFAULT_DEV_PASSWORD, 10);

  // 1. Default application settings
  const settingsData = [
    {
      key: "SCHOOL_NAME",
      value: "SMA Negeri 1 Nusantara",
      description: "Nama resmi sekolah yang tampil di portal dan laporan",
    },
    {
      key: "SCHOOL_LOGO_URL",
      value: "",
      description: "Path atau URL logo sekolah",
    },
    {
      key: "LATE_TOLERANCE_MINUTES",
      value: DEFAULT_SETTINGS.LATE_TOLERANCE_MINUTES,
      description: "Toleransi keterlambatan dalam menit setelah sesi dibuka",
    },
    {
      key: "MIN_ATTENDANCE_PERCENTAGE",
      value: DEFAULT_SETTINGS.MIN_ATTENDANCE_PERCENTAGE,
      description: "Ambang batas minimum persentase kehadiran siswa",
    },
    {
      key: "CONSECUTIVE_ABSENT_ALERT_DAYS",
      value: DEFAULT_SETTINGS.CONSECUTIVE_ABSENT_ALERT_DAYS,
      description: "Jumlah hari alpa berturut-turut untuk memicu peringatan",
    },
    {
      key: "SCHOOL_TIMEZONE",
      value: DEFAULT_SETTINGS.SCHOOL_TIMEZONE,
      description: "Zona waktu sekolah (Asia/Jakarta, Asia/Makassar, Asia/Jayapura)",
    },
    {
      key: "NETWORK_VALIDATION_ENABLED",
      value: DEFAULT_SETTINGS.NETWORK_VALIDATION_ENABLED,
      description: "Aktifkan validasi jaringan atau geofence saat scan QR",
    },
    {
      key: "EXCLUDE_APPROVED_LEAVE_FROM_TOTAL",
      value: DEFAULT_SETTINGS.EXCLUDE_APPROVED_LEAVE_FROM_TOTAL,
      description: "Kurangi sesi izin/sakit yang disetujui dari total pembagi rekap",
    },
  ];

  for (const setting of settingsData) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: { value: setting.value, description: setting.description },
      create: setting,
    });
  }

  // 2. 1 Admin + 1 Pimpinan sample account
  await prisma.user.upsert({
    where: { identifier: "admin@sekolah.sch.id" },
    update: {
      name: "Admin Tata Usaha",
      email: "admin@sekolah.sch.id",
      role: Role.ADMIN,
      passwordHash,
      isActive: true,
      mustChangePassword: false,
    },
    create: {
      role: Role.ADMIN,
      identifier: "admin@sekolah.sch.id",
      email: "admin@sekolah.sch.id",
      name: "Admin Tata Usaha",
      passwordHash,
      isActive: true,
      mustChangePassword: false,
    },
  });

  await prisma.user.upsert({
    where: { identifier: "kepsek@sekolah.sch.id" },
    update: {
      name: "Drs. Hendro Wijanarko, M.Pd.",
      email: "kepsek@sekolah.sch.id",
      role: Role.PIMPINAN,
      passwordHash,
      isActive: true,
      mustChangePassword: false,
    },
    create: {
      role: Role.PIMPINAN,
      identifier: "kepsek@sekolah.sch.id",
      email: "kepsek@sekolah.sch.id",
      name: "Drs. Hendro Wijanarko, M.Pd.",
      passwordHash,
      isActive: true,
      mustChangePassword: false,
    },
  });

  // 3. 3 Teachers (2 homeroom teachers + 1 subject teacher)
  const teacherSeeds = [
    {
      identifier: "198001012005011001",
      nip: "198001012005011001",
      email: "budi.santoso@sekolah.sch.id",
      name: "Budi Santoso, S.Pd.",
      role: Role.WALI_KELAS,
    },
    {
      identifier: "198205142008012002",
      nip: "198205142008012002",
      email: "siti.aminah@sekolah.sch.id",
      name: "Siti Aminah, M.Pd.",
      role: Role.WALI_KELAS,
    },
    {
      identifier: "198709222011011003",
      nip: "198709222011011003",
      email: "andi.prasetyo@sekolah.sch.id",
      name: "Andi Prasetyo, S.Si.",
      role: Role.GURU,
    },
  ] as const;

  const teachers = [];
  for (const item of teacherSeeds) {
    const user = await prisma.user.upsert({
      where: { identifier: item.identifier },
      update: {
        name: item.name,
        email: item.email,
        role: item.role,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      create: {
        role: item.role,
        identifier: item.identifier,
        email: item.email,
        name: item.name,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const teacher = await prisma.teacher.upsert({
      where: { nip: item.nip },
      update: { userId: user.id },
      create: { userId: user.id, nip: item.nip },
    });
    teachers.push(teacher);
  }

  const [homeroomTeacherOne, homeroomTeacherTwo, subjectTeacher] = teachers;
  if (!homeroomTeacherOne || !homeroomTeacherTwo || !subjectTeacher) {
    throw new Error("Failed to seed required teachers");
  }

  // 4. 1 Active Academic Year
  const academicYear = await prisma.academicYear.upsert({
    where: { name: "2026/2027" },
    update: {
      startDate: new Date("2026-07-13T00:00:00.000Z"),
      endDate: new Date("2027-06-18T23:59:59.000Z"),
      isActive: true,
    },
    create: {
      name: "2026/2027",
      startDate: new Date("2026-07-13T00:00:00.000Z"),
      endDate: new Date("2027-06-18T23:59:59.000Z"),
      isActive: true,
    },
  });

  // 5. 2 Classes
  const classOne = await prisma.class.upsert({
    where: {
      name_academicYearId: {
        name: "X-IPA-1",
        academicYearId: academicYear.id,
      },
    },
    update: { homeroomTeacherId: homeroomTeacherOne.id },
    create: {
      name: "X-IPA-1",
      academicYearId: academicYear.id,
      homeroomTeacherId: homeroomTeacherOne.id,
    },
  });

  const classTwo = await prisma.class.upsert({
    where: {
      name_academicYearId: {
        name: "X-IPA-2",
        academicYearId: academicYear.id,
      },
    },
    update: { homeroomTeacherId: homeroomTeacherTwo.id },
    create: {
      name: "X-IPA-2",
      academicYearId: academicYear.id,
      homeroomTeacherId: homeroomTeacherTwo.id,
    },
  });

  // 6. 30 Dummy Students (15 per class)
  const seededStudents = [];
  for (let index = 0; index < STUDENT_NAMES.length; index += 1) {
    const name = STUDENT_NAMES[index];
    if (!name) continue;

    const nis = `2026${String(index + 1).padStart(3, "0")}`;
    const targetClass = index < 15 ? classOne : classTwo;
    const parentContact = `08120000${String(index + 1).padStart(4, "0")}`;

    const user = await prisma.user.upsert({
      where: { identifier: nis },
      update: {
        name,
        role: Role.SISWA,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      create: {
        role: Role.SISWA,
        identifier: nis,
        name,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const student = await prisma.student.upsert({
      where: { nis },
      update: {
        userId: user.id,
        classId: targetClass.id,
        parentContact,
      },
      create: {
        userId: user.id,
        nis,
        classId: targetClass.id,
        parentContact,
      },
    });

    seededStudents.push(student);
  }

  // 7. Subjects & Sample Schedules
  const subjectSeeds = [
    { name: "Matematika", code: "MTK" },
    { name: "Bahasa Indonesia", code: "IND" },
    { name: "Fisika", code: "FIS" },
    { name: "Bahasa Inggris", code: "ING" },
  ] as const;

  const subjects: Record<string, string> = {};
  for (const item of subjectSeeds) {
    const subject = await prisma.subject.upsert({
      where: { name: item.name },
      update: { code: item.code },
      create: { name: item.name, code: item.code },
    });
    subjects[item.code] = subject.id;
  }

  const mtkId = subjects["MTK"];
  const indId = subjects["IND"];
  const fisId = subjects["FIS"];
  const ingId = subjects["ING"];

  if (!mtkId || !indId || !fisId || !ingId) {
    throw new Error("Failed to seed required subjects");
  }

  await prisma.schedule.deleteMany({
    where: { classId: { in: [classOne.id, classTwo.id] } },
  });

  await prisma.schedule.createMany({
    data: [
      {
        classId: classOne.id,
        subjectId: mtkId,
        teacherId: homeroomTeacherOne.id,
        dayOfWeek: 1,
        startTime: "07:00",
        endTime: "08:30",
      },
      {
        classId: classOne.id,
        subjectId: fisId,
        teacherId: subjectTeacher.id,
        dayOfWeek: 1,
        startTime: "08:45",
        endTime: "10:15",
      },
      {
        classId: classOne.id,
        subjectId: indId,
        teacherId: homeroomTeacherTwo.id,
        dayOfWeek: 2,
        startTime: "07:00",
        endTime: "08:30",
      },
      {
        classId: classTwo.id,
        subjectId: indId,
        teacherId: homeroomTeacherTwo.id,
        dayOfWeek: 1,
        startTime: "07:00",
        endTime: "08:30",
      },
      {
        classId: classTwo.id,
        subjectId: ingId,
        teacherId: homeroomTeacherOne.id,
        dayOfWeek: 2,
        startTime: "08:45",
        endTime: "10:15",
      },
      {
        classId: classTwo.id,
        subjectId: fisId,
        teacherId: subjectTeacher.id,
        dayOfWeek: 3,
        startTime: "07:00",
        endTime: "08:30",
      },
    ],
  });

  // 8. 2 Parents linked to sample students
  const parentSeeds = [
    {
      identifier: "orangtua1@contoh.sch.id",
      name: "Hendra Pratama",
      phone: "081234567801",
      email: "orangtua1@contoh.sch.id",
      studentIndices: [0, 1],
    },
    {
      identifier: "orangtua2@contoh.sch.id",
      name: "Dewi Maulida",
      phone: "081234567802",
      email: "orangtua2@contoh.sch.id",
      studentIndices: [15],
    },
  ] as const;

  for (const item of parentSeeds) {
    const user = await prisma.user.upsert({
      where: { identifier: item.identifier },
      update: {
        name: item.name,
        email: item.email,
        role: Role.ORANG_TUA,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      create: {
        role: Role.ORANG_TUA,
        identifier: item.identifier,
        email: item.email,
        name: item.name,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const parent = await prisma.parent.upsert({
      where: { userId: user.id },
      update: { phone: item.phone, email: item.email },
      create: { userId: user.id, phone: item.phone, email: item.email },
    });

    for (const studentIdx of item.studentIndices) {
      const student = seededStudents[studentIdx];
      if (!student) continue;

      await prisma.parentStudent.upsert({
        where: {
          parentId_studentId: {
            parentId: parent.id,
            studentId: student.id,
          },
        },
        update: { relationship: "ORANG_TUA" },
        create: {
          parentId: parent.id,
          studentId: student.id,
          relationship: "ORANG_TUA",
        },
      });
    }
  }

  console.log(
    "Seed selesai: 1 admin, 1 pimpinan, 3 guru, 1 tahun ajaran aktif, 2 kelas, 30 siswa, 4 mata pelajaran, 6 jadwal contoh, 2 orang tua, 8 pengaturan default."
  );
}

main()
  .catch((error) => {
    console.error("Seed gagal:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
