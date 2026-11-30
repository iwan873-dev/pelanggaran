import type {
  AccumulationPolicy,
  PointThreshold,
  SchoolSetting,
  Student,
  ViolationRecord,
} from '../types/sipps';

export interface ComputedStudentPoints {
  studentId: string;
  semesterPoints: number;
  oddSemesterPoints: number;
  evenSemesterPoints: number;
  yearPoints: number;
  historicalPoints: number;
  effectivePoints: number;
  totalViolationsActivePeriod: number;
  totalViolationsHistorical: number;
  lastViolationDate: string | null;
  threshold: PointThreshold;
}

export const DEFAULT_THRESHOLD: PointThreshold = {
  id: 'default',
  minPoints: 0,
  maxPoints: 20,
  label: 'Pembinaan awal',
  recommendation: 'Pemantauan rutin dan pencatatan perilaku positif di kelas.',
  level: 'normal',
};

export function matchPointThreshold(
  points: number,
  thresholds: PointThreshold[]
): PointThreshold {
  if (!thresholds || thresholds.length === 0) return DEFAULT_THRESHOLD;
  const sorted = [...thresholds].sort((a, b) => a.minPoints - b.minPoints);
  for (const t of sorted) {
    if (points >= t.minPoints && (t.maxPoints === null || points <= t.maxPoints)) {
      return t;
    }
  }
  return sorted[sorted.length - 1] ?? DEFAULT_THRESHOLD;
}

export function getEffectivePointsByPolicy(
  semesterPoints: number,
  yearPoints: number,
  historicalPoints: number,
  policy: AccumulationPolicy
): number {
  switch (policy) {
    case 'reset_semester':
      return semesterPoints;
    case 'reset_year':
      return yearPoints;
    case 'cumulative_all':
    case 'cumulative_with_history':
    default:
      return historicalPoints;
  }
}

export function computeStudentPointsMap(
  students: Student[],
  records: ViolationRecord[],
  settings: SchoolSetting,
  semesters: { id: string; academicYearId: string; name: 'Ganjil' | 'Genap' }[]
): Record<string, ComputedStudentPoints> {
  const activeYearId = settings.activeAcademicYearId;
  const activeSemesterId = settings.activeSemesterId;
  const policy = settings.accumulationPolicy;

  const oddSemIds = new Set(
    semesters
      .filter((s) => s.academicYearId === activeYearId && s.name === 'Ganjil')
      .map((s) => s.id)
  );
  const evenSemIds = new Set(
    semesters
      .filter((s) => s.academicYearId === activeYearId && s.name === 'Genap')
      .map((s) => s.id)
  );

  const map: Record<string, ComputedStudentPoints> = {};
  for (const s of students) {
    map[s.id] = {
      studentId: s.id,
      semesterPoints: 0,
      oddSemesterPoints: 0,
      evenSemesterPoints: 0,
      yearPoints: 0,
      historicalPoints: 0,
      effectivePoints: 0,
      totalViolationsActivePeriod: 0,
      totalViolationsHistorical: 0,
      lastViolationDate: null,
      threshold: matchPointThreshold(0, settings.pointThresholds),
    };
  }

  for (const r of records) {
    if (r.status === 'Dibatalkan') continue;
    const entry = map[r.studentId];
    if (!entry) continue;

    const pts = Number(r.pointsSnapshot) || 0;
    entry.historicalPoints += pts;
    entry.totalViolationsHistorical += 1;

    if (!entry.lastViolationDate || r.incidentDate > entry.lastViolationDate) {
      entry.lastViolationDate = r.incidentDate;
    }

    if (r.academicYearId === activeYearId) {
      entry.yearPoints += pts;
      if (oddSemIds.has(r.semesterId) || r.semesterName === 'Ganjil') {
        entry.oddSemesterPoints += pts;
      }
      if (evenSemIds.has(r.semesterId) || r.semesterName === 'Genap') {
        entry.evenSemesterPoints += pts;
      }
    }

    if (r.academicYearId === activeYearId && r.semesterId === activeSemesterId) {
      entry.semesterPoints += pts;
      entry.totalViolationsActivePeriod += 1;
    }
  }

  for (const id of Object.keys(map)) {
    const entry = map[id];
    entry.effectivePoints = getEffectivePointsByPolicy(
      entry.semesterPoints,
      entry.yearPoints,
      entry.historicalPoints,
      policy
    );
    entry.threshold = matchPointThreshold(entry.effectivePoints, settings.pointThresholds);
  }

  return map;
}

export function formatIndonesianDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function getThresholdBadgeClasses(level: PointThreshold['level']): string {
  switch (level) {
    case 'normal':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'perhatian':
      return 'text-sky-700 bg-sky-50 border-sky-200';
    case 'peringatan':
      return 'text-amber-700 bg-amber-50 border-amber-200';
    case 'kritis':
      return 'text-orange-700 bg-orange-50 border-orange-200';
    case 'darurat':
      return 'text-rose-700 bg-rose-50 border-rose-200';
    default:
      return 'text-slate-700 bg-slate-50 border-slate-200';
  }
}
