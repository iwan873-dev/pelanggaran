export type UserRole = 'super_admin' | 'admin_kesiswaan' | 'guru' | 'wali_kelas';

export type AppMode = 'firebase' | 'sandbox';

export type ViolationCategory = 'Ringan' | 'Sedang' | 'Berat' | 'Sangat Berat';

export type StudentStatus = 'Aktif' | 'Nonaktif' | 'Lulus' | 'Pindah';

export type AccumulationPolicy =
  | 'reset_semester'
  | 'reset_year'
  | 'cumulative_all'
  | 'cumulative_with_history';

export type CoachingType =
  | 'Teguran lisan'
  | 'Teguran tertulis'
  | 'Konseling'
  | 'Pembinaan wali kelas'
  | 'Pembinaan kesiswaan'
  | 'Pemanggilan orang tua/wali'
  | 'Rapat penanganan bersama pihak sekolah';

export type CoachingStatus = 'Terjadwal' | 'Dalam Proses' | 'Selesai';

export type DashboardWidgetId =
  | 'kpi_active_students'
  | 'kpi_violating_students'
  | 'kpi_period_incidents'
  | 'kpi_period_points'
  | 'category_distribution'
  | 'chart_monthly'
  | 'chart_by_class'
  | 'chart_top_violations'
  | 'table_coaching_needed'
  | 'table_top_students'
  | 'table_recent_violations';

export type DashboardWidgetPreferences = Record<DashboardWidgetId, boolean>;

export const DEFAULT_DASHBOARD_PREFERENCES: DashboardWidgetPreferences = {
  kpi_active_students: true,
  kpi_violating_students: true,
  kpi_period_incidents: true,
  kpi_period_points: true,
  category_distribution: true,
  chart_monthly: true,
  chart_by_class: true,
  chart_top_violations: true,
  table_coaching_needed: true,
  table_top_students: true,
  table_recent_violations: true,
};

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  teacherId?: string;
  inviteId?: string;
  assignedClassIds?: string[];
  dashboardPreferences?: Partial<DashboardWidgetPreferences>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserInvite {
  id: string;
  email?: string;
  displayName: string;
  role: UserRole;
  teacherId?: string;
  assignedClassIds?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  nis: string;
  nisn?: string;
  fullName: string;
  gender: 'L' | 'P';
  birthPlace?: string;
  birthDate?: string;
  address?: string;
  currentClassId: string;
  currentClassName: string;
  homeroomTeacherUid?: string;
  entryYear: number;
  parentName?: string;
  parentPhone?: string;
  status: StudentStatus;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface Teacher {
  id: string;
  nip?: string;
  fullName: string;
  email?: string;
  phone?: string;
  subject?: string;
  canInputViolation: boolean;
  homeroomClassId?: string;
  accessibleClassIds?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  gradeLevel: 'X' | 'XI' | 'XII';
  academicYearId: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  homeroomTeacherUid?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: 'Aktif' | 'Arsip' | 'Mendatang';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Semester {
  id: string;
  academicYearId: string;
  academicYearName?: string;
  name: 'Ganjil' | 'Genap';
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ViolationMaster {
  id: string;
  code: string;
  name: string;
  category: ViolationCategory;
  description?: string;
  points: number;
  severityLevel?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface ViolationRecord {
  id: string;
  incidentDate: string;
  studentId: string;
  studentNis?: string;
  studentName: string;
  classId: string;
  className: string;
  homeroomTeacherUid?: string;
  academicYearId: string;
  academicYearName?: string;
  semesterId: string;
  semesterName?: string;
  violationId: string;
  violationCode?: string;
  violationNameSnapshot: string;
  categorySnapshot: ViolationCategory;
  pointsSnapshot: number;
  severitySnapshot?: string;
  chronology: string;
  location: string;
  recorderUserId: string;
  recorderName: string;
  evidenceUrl?: string;
  notes?: string;
  status: 'Tercatat' | 'Dikoreksi' | 'Dibatalkan';
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface StudentClassHistory {
  id: string;
  studentId: string;
  studentNis?: string;
  studentName?: string;
  academicYearId: string;
  academicYearName?: string;
  classId: string;
  className: string;
  gradeLevel: 'X' | 'XI' | 'XII' | 'Lulus' | 'Pindah';
  status: 'Aktif' | 'Naik Kelas' | 'Tinggal Kelas' | 'Lulus' | 'Pindah Sekolah' | 'Dibatalkan';
  promotionTransactionId?: string;
  createdAt: string;
  createdBy: string;
}

export interface StudentPointSummary {
  id: string;
  studentId: string;
  academicYearId: string;
  semesterId: string;
  classId?: string;
  semesterPoints: number;
  yearPoints: number;
  historicalPoints: number;
  violationCount: number;
  reconciledAt?: string;
  updatedAt: string;
}

export interface CoachingRecord {
  id: string;
  coachingDate: string;
  studentId: string;
  studentNis?: string;
  studentName: string;
  classId?: string;
  className?: string;
  homeroomTeacherUid?: string;
  academicYearId?: string;
  semesterId?: string;
  pointsAtCoaching: number;
  coachingType: CoachingType;
  coachUserId: string;
  coachName: string;
  notes?: string;
  followUp?: string;
  completionStatus: CoachingStatus;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface PointThreshold {
  id: string;
  minPoints: number;
  maxPoints: number | null;
  label: string;
  recommendation: string;
  level: 'normal' | 'perhatian' | 'peringatan' | 'kritis' | 'darurat';
}

export interface SchoolSetting {
  id: string;
  schoolName: string;
  npsn: string;
  address: string;
  logoUrl: string;
  principalName: string;
  vicePrincipalStudentAffairs: string;
  activeAcademicYearId: string;
  activeAcademicYearName: string;
  activeSemesterId: string;
  activeSemesterName: string;
  accumulationPolicy: AccumulationPolicy;
  pointThresholds: PointThreshold[];
  updatedAt: string;
  updatedBy?: string;
}

export interface PromotionTransaction {
  id: string;
  type: 'Massal' | 'Manual';
  sourceAcademicYearId: string;
  targetAcademicYearId: string;
  sourceClassId?: string;
  targetClassId?: string;
  studentIds?: string[];
  itemCount: number;
  status: 'Selesai' | 'Dibatalkan';
  notes?: string;
  executedBy: string;
  executedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  module: string;
  targetId?: string;
  targetLabel?: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  details: string;
  createdAt: string;
}

export type NavMenuId =
  | 'dashboard'
  | 'master-siswa'
  | 'master-guru'
  | 'master-kelas'
  | 'master-pelanggaran'
  | 'transaksi-input'
  | 'transaksi-data'
  | 'transaksi-pembinaan'
  | 'rekap-siswa'
  | 'rekap-kelas'
  | 'rekap-semester'
  | 'rekap-tahun'
  | 'rekap-historis'
  | 'rekap-riwayat'
  | 'manajemen-kenaikan'
  | 'manajemen-mutasi'
  | 'manajemen-riwayat-kelas'
  | 'laporan-pelanggaran'
  | 'laporan-siswa'
  | 'laporan-kelas'
  | 'laporan-pembinaan'
  | 'laporan-export'
  | 'pengaturan-pengguna'
  | 'pengaturan-sekolah'
  | 'pengaturan-tahun'
  | 'pengaturan-semester'
  | 'pengaturan-kebijakan'
  | 'pengaturan-batas-poin'
  | 'pengaturan-audit'
  | 'pengaturan-hapus-data'
  | 'profil-siswa';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin_kesiswaan: 'Admin Kesiswaan',
  guru: 'Guru',
  wali_kelas: 'Wali Kelas',
};

export const ACCUMULATION_POLICY_LABELS: Record<AccumulationPolicy, { title: string; description: string }> = {
  reset_semester: {
    title: 'Reset Setiap Semester',
    description: 'Perhitungan poin aktif hanya menghitung pelanggaran pada semester berjalan. Histori tetap tersimpan.',
  },
  reset_year: {
    title: 'Reset Setiap Tahun Pelajaran',
    description: 'Perhitungan poin aktif menghitung akumulasi semester ganjil dan genap pada tahun pelajaran aktif.',
  },
  cumulative_all: {
    title: 'Akumulasi Sepanjang Masa Sekolah',
    description: 'Seluruh poin pelanggaran dijumlahkan secara berkelanjutan sejak siswa masuk hingga lulus.',
  },
  cumulative_with_history: {
    title: 'Akumulasi dengan Riwayat Periode',
    description: 'Menampilkan poin semester berjalan, tahun berjalan, dan total akumulasi historis secara transparan.',
  },
};

const ROLE_MENU_PERMISSIONS: Record<UserRole, NavMenuId[]> = {
  super_admin: [
    'dashboard',
    'master-siswa', 'master-guru', 'master-kelas', 'master-pelanggaran',
    'transaksi-input', 'transaksi-data', 'transaksi-pembinaan',
    'rekap-siswa', 'rekap-kelas', 'rekap-semester', 'rekap-tahun', 'rekap-historis', 'rekap-riwayat',
    'manajemen-kenaikan', 'manajemen-mutasi', 'manajemen-riwayat-kelas',
    'laporan-pelanggaran', 'laporan-siswa', 'laporan-kelas', 'laporan-pembinaan', 'laporan-export',
    'pengaturan-pengguna', 'pengaturan-sekolah', 'pengaturan-tahun', 'pengaturan-semester',
    'pengaturan-kebijakan', 'pengaturan-batas-poin', 'pengaturan-audit', 'pengaturan-hapus-data',
    'profil-siswa',
  ],
  admin_kesiswaan: [
    'dashboard',
    'master-siswa',
    'transaksi-input', 'transaksi-data', 'transaksi-pembinaan',
    'rekap-siswa', 'rekap-kelas', 'rekap-semester', 'rekap-tahun', 'rekap-historis', 'rekap-riwayat',
    'laporan-pelanggaran', 'laporan-siswa', 'laporan-kelas', 'laporan-pembinaan', 'laporan-export',
    'profil-siswa',
  ],
  guru: [
    'dashboard',
    'master-siswa',
    'transaksi-input', 'transaksi-data',
    'rekap-riwayat',
    'profil-siswa',
  ],
  wali_kelas: [
    'dashboard',
    'master-siswa',
    'transaksi-data', 'transaksi-pembinaan',
    'rekap-siswa', 'rekap-kelas', 'rekap-riwayat',
    'laporan-siswa', 'laporan-kelas', 'laporan-pembinaan', 'laporan-export',
    'profil-siswa',
  ],
};

export function canAccessMenu(role: UserRole, menuId: NavMenuId): boolean {
  return ROLE_MENU_PERMISSIONS[role]?.includes(menuId) ?? false;
}
