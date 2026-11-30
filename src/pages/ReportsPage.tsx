import React, { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  FileDown,
  FileSpreadsheet,
  Search,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { NavMenuId } from '../types/sipps';
import { formatIndonesianDate, matchPointThreshold } from '../utils/points';
import { exportOfficialPdf, exportRowsToExcel } from '../utils/exportUtils';
import { SchoolCrest } from '../components/SchoolCrest';

type ReportKind =
  | 'all_violations'
  | 'per_student'
  | 'per_class'
  | 'by_violation_type'
  | 'semester_recap'
  | 'yearly_recap'
  | 'historical_recap'
  | 'coaching'
  | 'discipline_progress'
  | 'class_history_x_xii';

const REPORT_OPTIONS: { id: ReportKind; label: string }[] = [
  { id: 'all_violations', label: '1. Laporan Seluruh Pelanggaran' },
  { id: 'per_student', label: '2. Laporan Per Siswa' },
  { id: 'per_class', label: '3. Laporan Per Kelas' },
  { id: 'by_violation_type', label: '4. Laporan Berdasarkan Jenis Pelanggaran' },
  { id: 'semester_recap', label: '5. Rekap Poin Semester' },
  { id: 'yearly_recap', label: '6. Rekap Poin Tahunan' },
  { id: 'historical_recap', label: '7. Rekap Poin Historis' },
  { id: 'coaching', label: '8. Laporan Pembinaan Siswa' },
  { id: 'discipline_progress', label: '9. Laporan Perkembangan Kedisiplinan' },
  { id: 'class_history_x_xii', label: '10. Laporan Riwayat Siswa Kelas X–XII' },
];

type ReportSectionId = Extract<
  NavMenuId,
  | 'laporan-pelanggaran'
  | 'laporan-siswa'
  | 'laporan-kelas'
  | 'laporan-pembinaan'
  | 'laporan-export'
>;

function mapSectionToReportKind(section: ReportSectionId): ReportKind {
  switch (section) {
    case 'laporan-siswa':
      return 'per_student';
    case 'laporan-kelas':
      return 'per_class';
    case 'laporan-pembinaan':
      return 'coaching';
    case 'laporan-pelanggaran':
    case 'laporan-export':
    default:
      return 'all_violations';
  }
}

const CATEGORY_COLORS: Record<string, string> = {
  Ringan: '#0EA5E9',
  Sedang: '#D97706',
  Berat: '#EA580C',
  'Sangat Berat': '#BE123C',
};

const COACHING_STATUS_COLORS: Record<string, string> = {
  Terjadwal: '#D97706',
  'Dalam Proses': '#0284C7',
  Selesai: '#059669',
};

export const ReportsPage: React.FC<{
  initialSection: ReportSectionId;
}> = ({ initialSection }) => {
  const {
    currentUser,
    students,
    classes,
    academicYears,
    semesters,
    violationsMaster,
    violationRecords,
    coachingRecords,
    classHistories,
    pointsMap,
    schoolSettings,
    notify,
  } = useApp();

  const [reportKind, setReportKind] = useState<ReportKind>(() =>
    mapSectionToReportKind(initialSection)
  );
  const [yearFilter, setYearFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [violationFilter, setViolationFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    setReportKind(mapSectionToReportKind(initialSection));
    setPage(1);
  }, [initialSection]);

  const scopedStudents = useMemo(() => {
    if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
      return students.filter((s) => currentUser.assignedClassIds!.includes(s.currentClassId));
    }
    return students;
  }, [currentUser, students]);

  const scopedClasses = useMemo(() => {
    if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
      return classes.filter((c) => currentUser.assignedClassIds!.includes(c.id));
    }
    return classes;
  }, [classes, currentUser]);

  const scopedStudentIds = useMemo(
    () => new Set(scopedStudents.map((s) => s.id)),
    [scopedStudents]
  );

  const filteredViolations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return violationRecords
      .filter((r) => {
        if (r.status === 'Dibatalkan') return false;
        if (currentUser?.role === 'wali_kelas' && !scopedStudentIds.has(r.studentId)) return false;
        if (yearFilter !== 'ALL' && r.academicYearId !== yearFilter) return false;
        if (semesterFilter !== 'ALL' && r.semesterId !== semesterFilter) return false;
        if (classFilter !== 'ALL' && r.classId !== classFilter) return false;
        if (studentFilter !== 'ALL' && r.studentId !== studentFilter) return false;
        if (violationFilter !== 'ALL' && r.violationId !== violationFilter) return false;
        if (dateFrom && r.incidentDate < dateFrom) return false;
        if (dateTo && r.incidentDate > dateTo) return false;
        if (q) {
          return (
            r.studentName.toLowerCase().includes(q) ||
            (r.studentNis || '').toLowerCase().includes(q) ||
            r.violationNameSnapshot.toLowerCase().includes(q) ||
            r.className.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) =>
        sortAsc
          ? a.incidentDate.localeCompare(b.incidentDate)
          : b.incidentDate.localeCompare(a.incidentDate)
      );
  }, [
    classFilter,
    currentUser?.role,
    dateFrom,
    dateTo,
    scopedStudentIds,
    search,
    semesterFilter,
    sortAsc,
    studentFilter,
    violationFilter,
    violationRecords,
    yearFilter,
  ]);

  const filteredCoaching = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coachingRecords
      .filter((c) => {
        if (currentUser?.role === 'wali_kelas' && !scopedStudentIds.has(c.studentId)) return false;
        if (yearFilter !== 'ALL' && c.academicYearId && c.academicYearId !== yearFilter) return false;
        if (semesterFilter !== 'ALL' && c.semesterId && c.semesterId !== semesterFilter) return false;
        if (classFilter !== 'ALL' && c.classId !== classFilter) return false;
        if (studentFilter !== 'ALL' && c.studentId !== studentFilter) return false;
        if (dateFrom && c.coachingDate < dateFrom) return false;
        if (dateTo && c.coachingDate > dateTo) return false;
        if (
          q &&
          !c.studentName.toLowerCase().includes(q) &&
          !c.coachingType.toLowerCase().includes(q) &&
          !(c.className || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortAsc
          ? a.coachingDate.localeCompare(b.coachingDate)
          : b.coachingDate.localeCompare(a.coachingDate)
      );
  }, [
    classFilter,
    coachingRecords,
    currentUser?.role,
    dateFrom,
    dateTo,
    scopedStudentIds,
    search,
    semesterFilter,
    sortAsc,
    studentFilter,
    yearFilter,
  ]);

  // Period-aware student stats from Firestore-synced violationRecords
  const periodStudentStats = useMemo(() => {
    const map: Record<string, { count: number; points: number }> = {};
    for (const v of filteredViolations) {
      if (!map[v.studentId]) {
        map[v.studentId] = { count: 0, points: 0 };
      }
      map[v.studentId].count += 1;
      map[v.studentId].points += v.pointsSnapshot;
    }
    return map;
  }, [filteredViolations]);

  const buildReportTable = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hasCustomPeriodFilter = Boolean(
      yearFilter !== 'ALL' ||
        semesterFilter !== 'ALL' ||
        violationFilter !== 'ALL' ||
        dateFrom ||
        dateTo
    );

    return (kind: ReportKind) => {
      if (kind === 'coaching') {
        return {
          columns: ['Tanggal', 'Siswa', 'Kelas', 'Jenis Pembinaan', 'Poin', 'Pembina', 'Status'],
          rows: filteredCoaching.map((c) => [
            formatIndonesianDate(c.coachingDate),
            c.studentName,
            c.className || '-',
            c.coachingType,
            c.pointsAtCoaching,
            c.coachName,
            c.completionStatus,
          ]),
        };
      }

      if (kind === 'per_student') {
        if (studentFilter !== 'ALL') {
          return {
            columns: [
              'Tanggal',
              'Kode',
              'Pelanggaran',
              'Kategori',
              'Poin',
              'Lokasi',
              'Pencatat',
              'Status',
            ],
            rows: filteredViolations.map((r) => [
              formatIndonesianDate(r.incidentDate),
              r.violationCode || '-',
              r.violationNameSnapshot,
              r.categorySnapshot,
              r.pointsSnapshot,
              r.location || '-',
              r.recorderName,
              r.status,
            ]),
          };
        }

        const hasEventOnlyFilter = Boolean(violationFilter !== 'ALL' || dateFrom || dateTo);
        const list = scopedStudents
          .filter((s) => {
            if (classFilter !== 'ALL' && s.currentClassId !== classFilter) return false;
            if (
              q &&
              !s.fullName.toLowerCase().includes(q) &&
              !s.nis.toLowerCase().includes(q) &&
              !s.currentClassName.toLowerCase().includes(q)
            ) {
              return false;
            }
            if (hasEventOnlyFilter && !periodStudentStats[s.id]) return false;
            return true;
          })
          .sort((a, b) => {
            const ptsB = periodStudentStats[b.id]?.points ?? 0;
            const ptsA = periodStudentStats[a.id]?.points ?? 0;
            if (ptsB !== ptsA) return ptsB - ptsA;
            return a.fullName.localeCompare(b.fullName);
          });

        return {
          columns: [
            'NIS',
            'Nama Siswa',
            'Kelas',
            'Jumlah Kasus',
            'Poin Periode Filter',
            'Poin Aktif Sistem',
            'Kategori Pembinaan',
          ],
          rows: list.map((s) => {
            const p = pointsMap[s.id];
            const st = periodStudentStats[s.id] || { count: 0, points: 0 };
            const threshold = hasCustomPeriodFilter
              ? matchPointThreshold(st.points, schoolSettings.pointThresholds)
              : p?.threshold;
            return [
              s.nis,
              s.fullName,
              s.currentClassName,
              st.count,
              st.points,
              p?.effectivePoints ?? 0,
              threshold?.label || 'Pembinaan awal',
            ];
          }),
        };
      }

      if (kind === 'per_class') {
        const classStats: Record<
          string,
          { offenderIds: Set<string>; cases: number; totalPts: number }
        > = {};
        for (const v of filteredViolations) {
          if (!classStats[v.classId]) {
            classStats[v.classId] = { offenderIds: new Set(), cases: 0, totalPts: 0 };
          }
          classStats[v.classId].offenderIds.add(v.studentId);
          classStats[v.classId].cases += 1;
          classStats[v.classId].totalPts += v.pointsSnapshot;
        }

        const list = scopedClasses
          .filter((c) => {
            if (classFilter !== 'ALL' && c.id !== classFilter) return false;
            if (
              q &&
              !c.name.toLowerCase().includes(q) &&
              !(c.homeroomTeacherName || '').toLowerCase().includes(q)
            ) {
              return false;
            }
            return true;
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        return {
          columns: [
            'Kelas',
            'Tingkat',
            'Wali Kelas',
            'Siswa Aktif',
            'Siswa Melanggar',
            'Jumlah Kasus',
            'Total Poin',
          ],
          rows: list.map((c) => {
            const activeCount = scopedStudents.filter(
              (s) => s.currentClassId === c.id && s.status === 'Aktif'
            ).length;
            const st = classStats[c.id];
            return [
              c.name,
              c.gradeLevel,
              c.homeroomTeacherName || '-',
              activeCount,
              st ? st.offenderIds.size : 0,
              st ? st.cases : 0,
              st ? st.totalPts : 0,
            ];
          }),
        };
      }

      if (kind === 'semester_recap' || kind === 'yearly_recap' || kind === 'historical_recap') {
        const list = scopedStudents
          .filter((s) => {
            if (classFilter !== 'ALL' && s.currentClassId !== classFilter) return false;
            if (studentFilter !== 'ALL' && s.id !== studentFilter) return false;
            if (
              q &&
              !s.fullName.toLowerCase().includes(q) &&
              !s.nis.toLowerCase().includes(q) &&
              !s.currentClassName.toLowerCase().includes(q)
            ) {
              return false;
            }
            return true;
          })
          .sort((a, b) => {
            const valB = hasCustomPeriodFilter
              ? periodStudentStats[b.id]?.points ?? 0
              : kind === 'semester_recap'
              ? pointsMap[b.id]?.semesterPoints ?? 0
              : kind === 'yearly_recap'
              ? pointsMap[b.id]?.yearPoints ?? 0
              : pointsMap[b.id]?.historicalPoints ?? 0;
            const valA = hasCustomPeriodFilter
              ? periodStudentStats[a.id]?.points ?? 0
              : kind === 'semester_recap'
              ? pointsMap[a.id]?.semesterPoints ?? 0
              : kind === 'yearly_recap'
              ? pointsMap[a.id]?.yearPoints ?? 0
              : pointsMap[a.id]?.historicalPoints ?? 0;
            return valB - valA;
          });

        if (kind === 'semester_recap') {
          return {
            columns: ['NIS', 'Nama Siswa', 'Kelas', 'Poin Semester', 'Kategori Pembinaan'],
            rows: list.map((s) => {
              const p = pointsMap[s.id];
              const ptsVal = hasCustomPeriodFilter
                ? periodStudentStats[s.id]?.points ?? 0
                : p?.semesterPoints ?? 0;
              const th = matchPointThreshold(ptsVal, schoolSettings.pointThresholds);
              return [s.nis, s.fullName, s.currentClassName, ptsVal, th.label];
            }),
          };
        }

        if (kind === 'yearly_recap') {
          return {
            columns: ['NIS', 'Nama Siswa', 'Kelas', 'Poin Tahun Pelajaran', 'Kategori Pembinaan'],
            rows: list.map((s) => {
              const p = pointsMap[s.id];
              const ptsVal = hasCustomPeriodFilter
                ? periodStudentStats[s.id]?.points ?? 0
                : p?.yearPoints ?? 0;
              const th = matchPointThreshold(ptsVal, schoolSettings.pointThresholds);
              return [s.nis, s.fullName, s.currentClassName, ptsVal, th.label];
            }),
          };
        }

        return {
          columns: [
            'NIS',
            'Nama Siswa',
            'Kelas',
            'Total Kejadian',
            'Total Poin Historis',
            'Kategori Pembinaan',
          ],
          rows: list.map((s) => {
            const p = pointsMap[s.id];
            return [
              s.nis,
              s.fullName,
              s.currentClassName,
              p?.totalViolationsHistorical ?? 0,
              p?.historicalPoints ?? 0,
              p?.threshold.label || 'Pembinaan awal',
            ];
          }),
        };
      }

      if (kind === 'discipline_progress') {
        const list = scopedStudents.filter((s) => {
          if (classFilter !== 'ALL' && s.currentClassId !== classFilter) return false;
          if (studentFilter !== 'ALL' && s.id !== studentFilter) return false;
          if (
            q &&
            !s.fullName.toLowerCase().includes(q) &&
            !s.nis.toLowerCase().includes(q) &&
            !s.currentClassName.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });
        return {
          columns: [
            'NIS',
            'Nama Siswa',
            'Kelas',
            'Poin Semester',
            'Poin Tahun',
            'Total Historis',
            'Kategori Pembinaan',
          ],
          rows: list.map((s) => {
            const p = pointsMap[s.id];
            return [
              s.nis,
              s.fullName,
              s.currentClassName,
              p?.semesterPoints ?? 0,
              p?.yearPoints ?? 0,
              p?.historicalPoints ?? 0,
              p?.threshold.label || 'Pembinaan awal',
            ];
          }),
        };
      }

      if (kind === 'by_violation_type') {
        const map: Record<
          string,
          { code: string; name: string; cat: string; count: number; totalPts: number }
        > = {};
        for (const v of filteredViolations) {
          if (!map[v.violationId]) {
            map[v.violationId] = {
              code: v.violationCode || '-',
              name: v.violationNameSnapshot,
              cat: v.categorySnapshot,
              count: 0,
              totalPts: 0,
            };
          }
          map[v.violationId].count += 1;
          map[v.violationId].totalPts += v.pointsSnapshot;
        }
        return {
          columns: ['Kode', 'Jenis Pelanggaran', 'Kategori', 'Jumlah Kasus', 'Total Bobot Poin'],
          rows: Object.values(map)
            .sort((a, b) => b.count - a.count || b.totalPts - a.totalPts)
            .map((x) => [x.code, x.name, x.cat, x.count, x.totalPts]),
        };
      }

      if (kind === 'class_history_x_xii') {
        const list = classHistories.filter((ch) => {
          if (currentUser?.role === 'wali_kelas' && !scopedStudentIds.has(ch.studentId)) return false;
          if (yearFilter !== 'ALL' && ch.academicYearId !== yearFilter) return false;
          if (classFilter !== 'ALL' && ch.classId !== classFilter) return false;
          if (studentFilter !== 'ALL' && ch.studentId !== studentFilter) return false;
          if (
            q &&
            !(ch.studentName || '').toLowerCase().includes(q) &&
            !(ch.studentNis || '').toLowerCase().includes(q) &&
            !ch.className.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });
        return {
          columns: ['NIS', 'Nama Siswa', 'Tahun Pelajaran', 'Kelas', 'Tingkat', 'Status'],
          rows: list.map((ch) => [
            ch.studentNis || '-',
            ch.studentName || '-',
            ch.academicYearName || '-',
            ch.className,
            ch.gradeLevel,
            ch.status,
          ]),
        };
      }

      return {
        columns: ['Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Pelanggaran', 'Kategori', 'Poin', 'Pencatat'],
        rows: filteredViolations.map((r) => [
          formatIndonesianDate(r.incidentDate),
          r.studentNis || '-',
          r.studentName,
          r.className,
          r.violationNameSnapshot,
          r.categorySnapshot,
          r.pointsSnapshot,
          r.recorderName,
        ]),
      };
    };
  }, [
    classFilter,
    classHistories,
    currentUser?.role,
    dateFrom,
    dateTo,
    filteredCoaching,
    filteredViolations,
    periodStudentStats,
    pointsMap,
    schoolSettings.pointThresholds,
    scopedClasses,
    scopedStudentIds,
    scopedStudents,
    search,
    semesterFilter,
    studentFilter,
    violationFilter,
    yearFilter,
  ]);

  const tableData = useMemo(() => buildReportTable(reportKind), [buildReportTable, reportKind]);

  // Menu-specific KPI & Recharts visual analytics driven directly by Firestore data
  const reportVisual = useMemo(() => {
    if (reportKind === 'coaching') {
      const statusCounts: Record<string, number> = {
        Terjadwal: 0,
        'Dalam Proses': 0,
        Selesai: 0,
      };
      const typeCounts: Record<string, number> = {};
      for (const c of filteredCoaching) {
        statusCounts[c.completionStatus] = (statusCounts[c.completionStatus] || 0) + 1;
        typeCounts[c.coachingType] = (typeCounts[c.coachingType] || 0) + 1;
      }
      const chartData = Object.entries(statusCounts).map(([name, value]) => ({
        name,
        value,
        color: COACHING_STATUS_COLORS[name] || '#1E3A8A',
      }));
      const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
      return {
        chartTitle: 'Grafik Status Penyelesaian Pembinaan',
        chartSubtitle: 'Sebaran status tindak lanjut pembinaan sesuai filter aktif',
        kpis: [
          { label: 'Total Sesi Pembinaan', value: String(filteredCoaching.length) },
          { label: 'Pembinaan Selesai', value: String(statusCounts['Selesai'] || 0) },
          { label: 'Jenis Terbanyak', value: topType },
        ],
        data: chartData,
        barKey: 'value' as const,
        barLabel: 'Jumlah Pembinaan',
        useCategoryColor: true,
      };
    }

    if (reportKind === 'per_class' || reportKind === 'class_history_x_xii') {
      const classAgg: Record<string, { name: string; poin: number; kasus: number }> = {};
      for (const c of scopedClasses) {
        if (classFilter !== 'ALL' && c.id !== classFilter) continue;
        classAgg[c.id] = { name: c.name, poin: 0, kasus: 0 };
      }
      for (const v of filteredViolations) {
        if (!classAgg[v.classId]) {
          classAgg[v.classId] = { name: v.className, poin: 0, kasus: 0 };
        }
        classAgg[v.classId].poin += v.pointsSnapshot;
        classAgg[v.classId].kasus += 1;
      }
      const chartData = Object.values(classAgg).sort((a, b) => b.poin - a.poin);
      const totalCases = chartData.reduce((sum, x) => sum + x.kasus, 0);
      const topClass = chartData[0] && chartData[0].poin > 0 ? `${chartData[0].name} (${chartData[0].poin})` : '-';
      return {
        chartTitle: 'Grafik Total Poin Pelanggaran Per Kelas',
        chartSubtitle: 'Perbandingan akumulasi poin antar kelas dari data pelanggaran Firestore',
        kpis: [
          { label: 'Kelas Tercakup', value: String(chartData.length) },
          { label: 'Total Kasus Pelanggaran', value: String(totalCases) },
          { label: 'Kelas Poin Tertinggi', value: topClass },
        ],
        data: chartData.map((x) => ({ name: x.name, value: x.poin, color: '#1E3A8A' })),
        barKey: 'value' as const,
        barLabel: 'Total Poin',
        useCategoryColor: false,
      };
    }

    if (
      reportKind === 'per_student' ||
      reportKind === 'semester_recap' ||
      reportKind === 'yearly_recap' ||
      reportKind === 'historical_recap' ||
      reportKind === 'discipline_progress'
    ) {
      if (studentFilter !== 'ALL') {
        const monthly: Record<string, number> = {};
        for (const v of filteredViolations) {
          const ym = v.incidentDate.slice(0, 7);
          monthly[ym] = (monthly[ym] || 0) + v.pointsSnapshot;
        }
        const chartData = Object.entries(monthly)
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([ym, value]) => ({ name: ym, value, color: '#1E3A8A' }));
        const totalPts = filteredViolations.reduce((s, v) => s + v.pointsSnapshot, 0);
        return {
          chartTitle: 'Grafik Tren Poin Pelanggaran Siswa Terpilih',
          chartSubtitle: 'Akumulasi poin per bulan berdasarkan riwayat pelanggaran siswa',
          kpis: [
            { label: 'Jumlah Kejadian', value: String(filteredViolations.length) },
            { label: 'Total Poin (Filter)', value: String(totalPts) },
            {
              label: 'Poin Aktif Sistem',
              value: String(pointsMap[studentFilter]?.effectivePoints ?? 0),
            },
          ],
          data: chartData,
          barKey: 'value' as const,
          barLabel: 'Poin Pelanggaran',
          useCategoryColor: false,
        };
      }

      const ranked = scopedStudents
        .filter((s) => classFilter === 'ALL' || s.currentClassId === classFilter)
        .map((s) => {
          const val =
            reportKind === 'per_student'
              ? periodStudentStats[s.id]?.points ?? 0
              : reportKind === 'semester_recap'
              ? pointsMap[s.id]?.semesterPoints ?? 0
              : reportKind === 'yearly_recap'
              ? pointsMap[s.id]?.yearPoints ?? 0
              : pointsMap[s.id]?.historicalPoints ?? 0;
          return {
            name: s.fullName.split(' ').slice(0, 2).join(' '),
            value: val,
            color: '#1E3A8A',
          };
        })
        .filter((x) => x.value > 0)
        .sort((a, b) => b.value - a.value);

      const totalScoped = scopedStudents.filter(
        (s) => classFilter === 'ALL' || s.currentClassId === classFilter
      ).length;
      const topScore = ranked[0]?.value ?? 0;

      return {
        chartTitle: 'Grafik 10 Siswa dengan Poin Tertinggi',
        chartSubtitle: 'Peringkat akumulasi poin siswa sesuai filter aktif',
        kpis: [
          { label: 'Total Siswa Tercakup', value: String(totalScoped) },
          { label: 'Siswa Memiliki Poin', value: String(ranked.length) },
          { label: 'Poin Tertinggi', value: String(topScore) },
        ],
        data: ranked.slice(0, 10),
        barKey: 'value' as const,
        barLabel: 'Total Poin',
        useCategoryColor: false,
      };
    }

    // Default: all_violations & by_violation_type
    const categories: ('Ringan' | 'Sedang' | 'Berat' | 'Sangat Berat')[] = [
      'Ringan',
      'Sedang',
      'Berat',
      'Sangat Berat',
    ];
    const catStats: Record<string, { kasus: number; poin: number }> = {};
    for (const c of categories) catStats[c] = { kasus: 0, poin: 0 };
    let totalPoints = 0;
    const freq: Record<string, number> = {};
    for (const v of filteredViolations) {
      if (!catStats[v.categorySnapshot]) catStats[v.categorySnapshot] = { kasus: 0, poin: 0 };
      catStats[v.categorySnapshot].kasus += 1;
      catStats[v.categorySnapshot].poin += v.pointsSnapshot;
      totalPoints += v.pointsSnapshot;
      freq[v.violationNameSnapshot] = (freq[v.violationNameSnapshot] || 0) + 1;
    }
    const topViolation = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';

    return {
      chartTitle: 'Grafik Distribusi Pelanggaran Berdasarkan Kategori',
      chartSubtitle: 'Jumlah kasus pelanggaran per tingkat kategori pada periode filter',
      kpis: [
        { label: 'Total Kasus Pelanggaran', value: String(filteredViolations.length) },
        { label: 'Total Akumulasi Poin', value: String(totalPoints) },
        { label: 'Pelanggaran Terbanyak', value: topViolation },
      ],
      data: categories.map((cat) => ({
        name: cat,
        value: catStats[cat].kasus,
        color: CATEGORY_COLORS[cat] || '#1E3A8A',
      })),
      barKey: 'value' as const,
      barLabel: 'Jumlah Kasus',
      useCategoryColor: true,
    };
  }, [
    classFilter,
    filteredCoaching,
    filteredViolations,
    periodStudentStats,
    pointsMap,
    reportKind,
    scopedClasses,
    scopedStudents,
    studentFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(tableData.rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = tableData.rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedStudentObj =
    studentFilter !== 'ALL' ? students.find((s) => s.id === studentFilter) : undefined;
  const selectedClassObj =
    classFilter !== 'ALL' ? classes.find((c) => c.id === classFilter) : undefined;

  const periodLabel = `TA ${
    yearFilter === 'ALL'
      ? schoolSettings.activeAcademicYearName
      : academicYears.find((y) => y.id === yearFilter)?.name || '-'
  } · Semester ${
    semesterFilter === 'ALL'
      ? schoolSettings.activeSemesterName
      : semesters.find((s) => s.id === semesterFilter)?.name || '-'
  }`;

  const getReportTitle = (kind: ReportKind) =>
    REPORT_OPTIONS.find((o) => o.id === kind)?.label.replace(/^\d+\.\s*/, '') || 'Laporan SIPPS';

  const reportTitle = getReportTitle(reportKind);

  const exportPdfForKind = (kind: ReportKind) => {
    const data = buildReportTable(kind);
    if (data.rows.length === 0) {
      notify('error', 'Tidak ada data untuk diekspor ke PDF pada filter saat ini.');
      return;
    }
    exportOfficialPdf({
      title: getReportTitle(kind),
      periodLabel,
      studentIdentity: selectedStudentObj
        ? [
            { label: 'Nama Siswa', value: selectedStudentObj.fullName },
            { label: 'NIS', value: selectedStudentObj.nis },
            { label: 'Kelas', value: selectedStudentObj.currentClassName },
          ]
        : selectedClassObj
        ? [
            { label: 'Kelas', value: selectedClassObj.name },
            { label: 'Wali Kelas', value: selectedClassObj.homeroomTeacherName || '-' },
          ]
        : undefined,
      columns: data.columns,
      rows: data.rows,
      settings: schoolSettings,
      signerLeftName: selectedClassObj?.homeroomTeacherName || '________________________',
      fileName: `SIPPS_${kind}_${new Date().toISOString().slice(0, 10)}`,
    });
    notify('success', 'Laporan resmi PDF berhasil diunduh.');
  };

  const exportExcelForKind = (kind: ReportKind) => {
    const data = buildReportTable(kind);
    if (data.rows.length === 0) {
      notify('error', 'Tidak ada data untuk diekspor ke Excel pada filter saat ini.');
      return;
    }
    const title = getReportTitle(kind);
    const excelRows = data.rows.map((r) => {
      const obj: Record<string, unknown> = {};
      data.columns.forEach((col, i) => {
        obj[col] = r[i];
      });
      return obj;
    });
    exportRowsToExcel(excelRows, title, `SIPPS_${kind}_${new Date().toISOString().slice(0, 10)}`);
    notify('success', 'Laporan berhasil diekspor ke file Excel.');
  };

  const resetFilters = () => {
    setYearFilter('ALL');
    setSemesterFilter('ALL');
    setClassFilter('ALL');
    setStudentFilter('ALL');
    setViolationFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setSearch('');
    setPage(1);
  };

  const quickExportBundles: { kind: ReportKind; title: string; desc: string }[] = [
    {
      kind: 'all_violations',
      title: 'Laporan Seluruh Pelanggaran',
      desc: 'Daftar transaksi pelanggaran sesuai filter periode & kelas.',
    },
    {
      kind: 'per_student',
      title: 'Laporan Per Siswa',
      desc: 'Rekap jumlah kasus dan akumulasi poin per siswa.',
    },
    {
      kind: 'per_class',
      title: 'Laporan Per Kelas',
      desc: 'Statistik pelanggaran dan total poin tiap rombongan belajar.',
    },
    {
      kind: 'coaching',
      title: 'Laporan Pembinaan Siswa',
      desc: 'Catatan tindak lanjut pembinaan dan status penyelesaian.',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {initialSection === 'laporan-export' ? 'Export Laporan PDF & Excel' : reportTitle}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Ekspor PDF ber-kop sekolah, Excel, serta cetak langsung dengan filter lengkap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print Langsung
          </button>
          <button
            type="button"
            onClick={() => exportExcelForKind(reportKind)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => exportPdfForKind(reportKind)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            Cetak PDF Resmi
          </button>
        </div>
      </div>

      {/* Dedicated Quick Export Hub when entering via Export PDF/Excel menu */}
      {initialSection === 'laporan-export' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
          {quickExportBundles.map((item) => {
            const count = buildReportTable(item.kind).rows.length;
            return (
              <div
                key={item.kind}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#1E3A8A] tabular-nums whitespace-nowrap">
                    {count} baris
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setReportKind(item.kind);
                      setPage(1);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
                  >
                    Pratinjau
                  </button>
                  <button
                    type="button"
                    onClick={() => exportExcelForKind(item.kind)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPdfForKind(item.kind)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    PDF Resmi
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Jenis Laporan</label>
            <select
              value={reportKind}
              onChange={(e) => {
                setReportKind(e.target.value as ReportKind);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-medium"
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tahun Pelajaran</label>
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">Semua Tahun Pelajaran</option>
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  TA {y.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Semester</label>
            <select
              value={semesterFilter}
              onChange={(e) => {
                setSemesterFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">Semua Semester</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.academicYearName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kelas</option>
            {scopedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>
          <select
            value={studentFilter}
            onChange={(e) => {
              setStudentFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Siswa</option>
            {scopedStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.currentClassName})
              </option>
            ))}
          </select>
          <select
            value={violationFilter}
            onChange={(e) => {
              setViolationFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Jenis Pelanggaran</option>
            {violationsMaster.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} - {v.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            title="Dari tanggal"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            title="Sampai tanggal"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari dalam laporan..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filter
            </button>
            <button
              type="button"
              onClick={() => setSortAsc((p) => !p)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              Urutan Tanggal: {sortAsc ? 'Terlama → Terbaru' : 'Terbaru → Terlama'}
            </button>
          </div>
        </div>
      </div>

      {/* Menu-specific KPI Cards + Recharts Visualization */}
      <div className="space-y-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {reportVisual.kpis.map((kpi) => (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
              <p className="mt-1 font-display text-lg font-bold text-slate-900 truncate tabular-nums">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {reportVisual.chartTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{reportVisual.chartSubtitle}</p>
          </div>
          <div className="h-60">
            {reportVisual.data.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data grafik untuk filter yang dipilih.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reportVisual.data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey={reportVisual.barKey}
                    name={reportVisual.barLabel}
                    radius={[6, 6, 0, 0]}
                  >
                    {reportVisual.data.map((entry, idx) => (
                      <Cell
                        key={`${entry.name}-${idx}`}
                        fill={reportVisual.useCategoryColor ? entry.color : '#1E3A8A'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Printable Official Report Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        {/* Kop Sekolah */}
        <div className="flex items-center gap-4 pb-4 border-b-2 border-slate-900">
          <SchoolCrest logoUrl={schoolSettings.logoUrl} schoolName={schoolSettings.schoolName} size="lg" />
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 uppercase">
              {schoolSettings.schoolName}
            </h3>
            <p className="text-xs text-slate-600">
              NPSN: {schoolSettings.npsn} · {schoolSettings.address}
            </p>
            <p className="text-xs text-slate-500">Sistem Informasi Poin Pelanggaran Siswa (SIPPS)</p>
          </div>
        </div>

        {/* Report Heading */}
        <div className="text-center space-y-1">
          <h4 className="font-display text-base font-bold text-slate-900 uppercase">{reportTitle}</h4>
          <p className="text-xs text-slate-600">Periode: {periodLabel}</p>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-300 text-slate-700">
                {tableData.columns.map((col) => (
                  <th key={col} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={tableData.columns.length} className="py-8 text-center text-xs text-slate-400">
                    Tidak ada data laporan untuk filter yang dipilih.
                  </td>
                </tr>
              ) : (
                pagedRows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-2.5 px-3 text-slate-800">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-slate-500 no-print">
          <span>
            Menampilkan {pagedRows.length} dari {tableData.rows.length} baris
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-slate-200 rounded disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <span className="font-mono tabular-nums">
              Hal {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 border border-slate-200 rounded disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>

        {/* Signature Blocks */}
        <div className="pt-6 grid grid-cols-2 gap-8 text-xs text-slate-800">
          <div>
            <p>Mengetahui,</p>
            <p className="font-semibold">Wali Kelas</p>
            <div className="h-16" />
            <p className="font-semibold underline">
              {selectedClassObj?.homeroomTeacherName || '________________________'}
            </p>
          </div>
          <div className="text-right">
            <p>Dicetak tanggal {formatIndonesianDate(new Date().toISOString())}</p>
            <p className="font-semibold">Wakasek Bidang Kesiswaan</p>
            <div className="h-16" />
            <p className="font-semibold underline">
              {schoolSettings.vicePrincipalStudentAffairs || '________________________'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

