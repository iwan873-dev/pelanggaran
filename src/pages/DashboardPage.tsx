import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts';
import {
  Users,
  AlertTriangle,
  FileWarning,
  TrendingUp,
  ArrowRight,
  Database,
  HeartHandshake,
  Plus,
  SlidersHorizontal,
  RotateCcw,
  Check,
  X,
  EyeOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  canAccessMenu,
  DEFAULT_DASHBOARD_PREFERENCES,
  type DashboardWidgetId,
  type DashboardWidgetPreferences,
} from '../types/sipps';
import { formatIndonesianDate, getThresholdBadgeClasses } from '../utils/points';

interface WidgetMeta {
  id: DashboardWidgetId;
  label: string;
  description: string;
  group: 'stats' | 'charts';
}

const WIDGET_OPTIONS: WidgetMeta[] = [
  {
    id: 'kpi_active_students',
    label: 'Total Siswa Aktif',
    description: 'Jumlah siswa berstatus aktif pada periode berjalan',
    group: 'stats',
  },
  {
    id: 'kpi_violating_students',
    label: 'Siswa Pernah Melanggar',
    description: 'Jumlah siswa yang memiliki catatan pelanggaran',
    group: 'stats',
  },
  {
    id: 'kpi_period_incidents',
    label: 'Kejadian Periode Aktif',
    description: 'Total kejadian tercatat pada semester & tahun aktif',
    group: 'stats',
  },
  {
    id: 'kpi_period_points',
    label: 'Akumulasi Poin Periode Aktif',
    description: 'Jumlah seluruh bobot poin pelanggaran periode aktif',
    group: 'stats',
  },
  {
    id: 'category_distribution',
    label: 'Distribusi Kategori Poin Pembinaan',
    description: 'Ringkasan jumlah siswa per ambang kategori poin',
    group: 'stats',
  },
  {
    id: 'chart_monthly',
    label: 'Grafik Pelanggaran Setiap Bulan',
    description: 'Grafik area tren kejadian pelanggaran bulanan',
    group: 'charts',
  },
  {
    id: 'chart_by_class',
    label: 'Grafik Poin Berdasarkan Kelas',
    description: 'Grafik batang akumulasi poin tiap rombongan belajar',
    group: 'charts',
  },
  {
    id: 'chart_top_violations',
    label: 'Grafik Jenis Pelanggaran Terbanyak',
    description: 'Grafik batang horizontal jenis pelanggaran paling sering',
    group: 'charts',
  },
  {
    id: 'table_coaching_needed',
    label: 'Siswa Membutuhkan Pembinaan',
    description: 'Daftar siswa dengan poin melewati batas tindak lanjut',
    group: 'charts',
  },
  {
    id: 'table_top_students',
    label: '10 Siswa dengan Poin Tertinggi',
    description: 'Peringkat siswa dengan akumulasi poin tertinggi',
    group: 'charts',
  },
  {
    id: 'table_recent_violations',
    label: 'Daftar Pelanggaran Terbaru',
    description: 'Log kejadian pelanggaran terkini',
    group: 'charts',
  },
];

export const DashboardPage: React.FC = () => {
  const {
    currentUser,
    appMode,
    students,
    classes,
    violationRecords,
    coachingRecords,
    schoolSettings,
    pointsMap,
    openStudentProfile,
    setActiveMenu,
    seedFirestoreInitialData,
    saveDashboardPreferences,
    loadingData,
  } = useApp();

  const savedPrefs = useMemo<DashboardWidgetPreferences>(
    () => ({
      ...DEFAULT_DASHBOARD_PREFERENCES,
      ...(currentUser?.dashboardPreferences || {}),
    }),
    [currentUser?.dashboardPreferences]
  );

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<DashboardWidgetPreferences>(savedPrefs);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (!isCustomizing) {
      setDraftPrefs(savedPrefs);
    }
  }, [isCustomizing, savedPrefs]);

  const activePrefs = isCustomizing ? draftPrefs : savedPrefs;

  const hasUnsavedChanges = useMemo(
    () =>
      (Object.keys(DEFAULT_DASHBOARD_PREFERENCES) as DashboardWidgetId[]).some(
        (key) => draftPrefs[key] !== savedPrefs[key]
      ),
    [draftPrefs, savedPrefs]
  );

  const enabledCount = useMemo(
    () =>
      (Object.keys(DEFAULT_DASHBOARD_PREFERENCES) as DashboardWidgetId[]).filter(
        (key) => activePrefs[key]
      ).length,
    [activePrefs]
  );

  const toggleWidget = (id: DashboardWidgetId) => {
    setDraftPrefs((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleOpenCustomizer = () => {
    if (isCustomizing) {
      setDraftPrefs(savedPrefs);
      setIsCustomizing(false);
    } else {
      setDraftPrefs(savedPrefs);
      setIsCustomizing(true);
    }
  };

  const handleResetDefault = () => {
    setDraftPrefs({ ...DEFAULT_DASHBOARD_PREFERENCES });
  };

  const handleCancelCustomize = () => {
    setDraftPrefs(savedPrefs);
    setIsCustomizing(false);
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      await saveDashboardPreferences(draftPrefs);
      setIsCustomizing(false);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRestoreAllImmediate = async () => {
    const allOn = { ...DEFAULT_DASHBOARD_PREFERENCES };
    setDraftPrefs(allOn);
    setSavingPrefs(true);
    try {
      await saveDashboardPreferences(allOn);
      setIsCustomizing(false);
    } finally {
      setSavingPrefs(false);
    }
  };

  // Filter data visible for Wali Kelas
  const scopedStudents = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
      return students.filter((s) => currentUser.assignedClassIds!.includes(s.currentClassId));
    }
    return students;
  }, [currentUser, students]);

  const scopedRecords = useMemo(() => {
    const allowedIds = new Set(scopedStudents.map((s) => s.id));
    return violationRecords.filter((r) => {
      if (r.status === 'Dibatalkan') return false;
      if (currentUser?.role === 'wali_kelas') return allowedIds.has(r.studentId);
      return true;
    });
  }, [currentUser?.role, scopedStudents, violationRecords]);

  const activeStudents = useMemo(
    () => scopedStudents.filter((s) => s.status === 'Aktif'),
    [scopedStudents]
  );

  const activePeriodRecords = useMemo(
    () =>
      scopedRecords.filter(
        (r) =>
          r.academicYearId === schoolSettings.activeAcademicYearId &&
          r.semesterId === schoolSettings.activeSemesterId
      ),
    [scopedRecords, schoolSettings.activeAcademicYearId, schoolSettings.activeSemesterId]
  );

  const studentsWithViolationsCount = useMemo(() => {
    const ids = new Set(scopedRecords.map((r) => r.studentId));
    return ids.size;
  }, [scopedRecords]);

  const activePeriodTotalPoints = useMemo(
    () => activePeriodRecords.reduce((acc, r) => acc + (Number(r.pointsSnapshot) || 0), 0),
    [activePeriodRecords]
  );

  // Threshold category distribution
  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, { label: string; count: number; level: string }>();
    for (const th of schoolSettings.pointThresholds) {
      counts.set(th.id, { label: th.label, count: 0, level: th.level });
    }
    for (const s of activeStudents) {
      const p = pointsMap[s.id];
      if (p) {
        const cur = counts.get(p.threshold.id);
        if (cur) cur.count += 1;
      }
    }
    return Array.from(counts.entries()).map(([id, val]) => ({ id, ...val }));
  }, [activeStudents, pointsMap, schoolSettings.pointThresholds]);

  // Monthly chart data
  const monthlyChartData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const buckets: Record<string, { name: string; kejadian: number; poin: number }> = {};
    for (const r of scopedRecords) {
      const d = new Date(r.incidentDate);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${months[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
      if (!buckets[key]) buckets[key] = { name: label, kejadian: 0, poin: 0 };
      buckets[key].kejadian += 1;
      buckets[key].poin += Number(r.pointsSnapshot) || 0;
    }
    return Object.entries(buckets)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [scopedRecords]);

  // Class chart data
  const classChartData = useMemo(() => {
    const map: Record<string, { kelas: string; poin: number; kejadian: number }> = {};
    for (const c of classes) {
      map[c.name] = { kelas: c.name, poin: 0, kejadian: 0 };
    }
    for (const r of activePeriodRecords) {
      if (!map[r.className]) map[r.className] = { kelas: r.className, poin: 0, kejadian: 0 };
      map[r.className].poin += Number(r.pointsSnapshot) || 0;
      map[r.className].kejadian += 1;
    }
    return Object.values(map).filter((x) => x.kejadian > 0 || classes.length <= 12);
  }, [activePeriodRecords, classes]);

  // Top violation types chart
  const topViolationTypesData = useMemo(() => {
    const counts: Record<string, { nama: string; jumlah: number }> = {};
    for (const r of scopedRecords) {
      const shortName =
        r.violationNameSnapshot.length > 28
          ? `${r.violationNameSnapshot.slice(0, 26)}...`
          : r.violationNameSnapshot;
      if (!counts[r.violationId]) counts[r.violationId] = { nama: shortName, jumlah: 0 };
      counts[r.violationId].jumlah += 1;
    }
    return Object.values(counts)
      .sort((a, b) => b.jumlah - a.jumlah)
      .slice(0, 6);
  }, [scopedRecords]);

  // Top 10 highest point students
  const top10Students = useMemo(() => {
    return [...activeStudents]
      .map((s) => ({
        student: s,
        points: pointsMap[s.id],
      }))
      .filter((x) => (x.points?.effectivePoints ?? 0) > 0)
      .sort((a, b) => (b.points?.effectivePoints ?? 0) - (a.points?.effectivePoints ?? 0))
      .slice(0, 10);
  }, [activeStudents, pointsMap]);

  // Students needing coaching follow-up
  const needsCoaching = useMemo(() => {
    return activeStudents
      .map((s) => {
        const p = pointsMap[s.id];
        const latestCoaching = coachingRecords
          .filter((c) => c.studentId === s.id)
          .sort((a, b) => b.coachingDate.localeCompare(a.coachingDate))[0];
        return { student: s, points: p, latestCoaching };
      })
      .filter((x) => (x.points?.effectivePoints ?? 0) >= 21)
      .sort((a, b) => (b.points?.effectivePoints ?? 0) - (a.points?.effectivePoints ?? 0));
  }, [activeStudents, coachingRecords, pointsMap]);

  const recentViolations = useMemo(
    () =>
      [...scopedRecords]
        .sort((a, b) => b.incidentDate.localeCompare(a.incidentDate) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8),
    [scopedRecords]
  );

  if (!currentUser) return null;

  const isEmptyFirestore =
    appMode === 'firebase' &&
    !loadingData &&
    students.length === 0 &&
    currentUser.role === 'super_admin';

  const visibleKpiCount = [
    activePrefs.kpi_active_students,
    activePrefs.kpi_violating_students,
    activePrefs.kpi_period_incidents,
    activePrefs.kpi_period_points,
  ].filter(Boolean).length;

  const kpiGridClass =
    visibleKpiCount === 1
      ? 'grid grid-cols-1 gap-4'
      : visibleKpiCount === 2
      ? 'grid grid-cols-1 sm:grid-cols-2 gap-4'
      : visibleKpiCount === 3
      ? 'grid grid-cols-1 sm:grid-cols-3 gap-4'
      : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4';

  const showTwoChartsRow = activePrefs.chart_monthly || activePrefs.chart_by_class;
  const bothChartsVisible = activePrefs.chart_monthly && activePrefs.chart_by_class;

  const showBottomTablesRow = activePrefs.table_top_students || activePrefs.table_recent_violations;
  const bothBottomTablesVisible = activePrefs.table_top_students && activePrefs.table_recent_violations;

  const statsWidgets = WIDGET_OPTIONS.filter((w) => w.group === 'stats');
  const chartWidgets = WIDGET_OPTIONS.filter((w) => w.group === 'charts');

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Dashboard Kedisiplinan Siswa
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Ringkasan aktual periode TA {schoolSettings.activeAcademicYearName} · Semester{' '}
            {schoolSettings.activeSemesterName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenCustomizer}
            aria-expanded={isCustomizing}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isCustomizing
                ? 'bg-sky-50 border-[#1E3A8A]/40 text-[#1E3A8A]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Atur Widget
          </button>

          {canAccessMenu(currentUser.role, 'transaksi-input') && (
            <button
              type="button"
              onClick={() => setActiveMenu('transaksi-input')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Input Pelanggaran
            </button>
          )}
        </div>
      </div>

      {/* Widget Customization Panel */}
      {isCustomizing && (
        <section
          aria-label="Pengaturan Widget Dashboard"
          className="bg-white border border-slate-200 rounded-xl p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Kustomisasi Tampilan Widget Dashboard
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Aktifkan atau sembunyikan kartu statistik, grafik, dan tabel sesuai kebutuhan Anda. Perubahan langsung dipratinjau di bawah.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelCustomize}
              aria-label="Tutup pengaturan widget"
              className="self-start sm:self-center p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2.5">
                Kartu Statistik & Ringkasan
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {statsWidgets.map((w) => {
                  const checked = draftPrefs[w.id];
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => toggleWidget(w.id)}
                      className="w-full flex items-center justify-between gap-4 px-3.5 py-2.5 text-left bg-white hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{w.label}</p>
                        <p className="text-[11px] text-slate-500 truncate">{w.description}</p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                          checked ? 'bg-[#1E3A8A]' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 ${
                            checked ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2.5">
                Grafik & Daftar Data
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {chartWidgets.map((w) => {
                  const checked = draftPrefs[w.id];
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => toggleWidget(w.id)}
                      className="w-full flex items-center justify-between gap-4 px-3.5 py-2.5 text-left bg-white hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{w.label}</p>
                        <p className="text-[11px] text-slate-500 truncate">{w.description}</p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                          checked ? 'bg-[#1E3A8A]' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 ${
                            checked ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {enabledCount} / {WIDGET_OPTIONS.length} widget ditampilkan
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#1E3A8A] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelCustomize}
                disabled={savingPrefs}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSavePreferences}
                disabled={savingPrefs || !hasUnsavedChanges}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                {savingPrefs ? 'Menyimpan...' : 'Simpan ke Profil'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Empty Firebase Bootstrap Helper */}
      {isEmptyFirestore && (
        <div className="bg-white border border-sky-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-[#1E3A8A] shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Database Firestore Masih Kosong
              </h3>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                Anda masuk sebagai Super Admin pada database Firebase baru. Muat data awal sekolah
                (tahun pelajaran, kelas X–XII, master tata tertib, contoh data siswa & transaksi)
                atau mulai tambahkan data secara manual melalui menu Data Master.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={seedFirestoreInitialData}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Muat Data Awal Sekolah
          </button>
        </div>
      )}

      {/* Empty state when all widgets hidden */}
      {enabledCount === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <div className="w-11 h-11 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mx-auto">
            <EyeOff className="w-5 h-5" />
          </div>
          <h3 className="mt-3 font-display text-sm font-bold text-slate-900">
            Semua Widget Dashboard Disembunyikan
          </h3>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Aktifkan kembali kartu statistik atau grafik melalui pengaturan widget untuk menampilkan ringkasan kedisiplinan.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            {!isCustomizing && (
              <button
                type="button"
                onClick={handleOpenCustomizer}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                Atur Widget
              </button>
            )}
            <button
              type="button"
              onClick={handleRestoreAllImmediate}
              disabled={savingPrefs}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors"
            >
              Tampilkan Semua Widget
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Cards */}
      {visibleKpiCount > 0 && (
        <div className={kpiGridClass}>
          {activePrefs.kpi_active_students && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Total Siswa Aktif</span>
                <Users className="w-4 h-4 text-[#1E3A8A]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {activeStudents.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {currentUser.role === 'wali_kelas' ? 'Pada kelas binaan Anda' : 'Seluruh rombongan belajar'}
              </p>
            </div>
          )}

          {activePrefs.kpi_violating_students && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Siswa Pernah Melanggar</span>
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {studentsWithViolationsCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Dari {scopedStudents.length} siswa terdata
              </p>
            </div>
          )}

          {activePrefs.kpi_period_incidents && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Kejadian Periode Aktif</span>
                <FileWarning className="w-4 h-4 text-sky-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {activePeriodRecords.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Semester {schoolSettings.activeSemesterName} {schoolSettings.activeAcademicYearName}
              </p>
            </div>
          )}

          {activePrefs.kpi_period_points && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Akumulasi Poin Periode Aktif</span>
                <TrendingUp className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {activePeriodTotalPoints}
              </p>
              <p className="mt-1 text-xs text-slate-500">Total bobot poin tercatat</p>
            </div>
          )}
        </div>
      )}

      {/* Point Category Distribution Strip */}
      {activePrefs.category_distribution && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Distribusi Siswa Berdasarkan Kategori Poin Pembinaan
            </h3>
            <span className="text-xs text-slate-500">
              Kebijakan aktif: {schoolSettings.accumulationPolicy.replace(/_/g, ' ')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {categoryBreakdown.map((cat) => (
              <div key={cat.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-600 truncate">{cat.label}</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {cat.count} <span className="text-xs font-sans font-normal text-slate-500">siswa</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Coaching Alert Banner + Action List */}
      {activePrefs.table_coaching_needed && needsCoaching.length > 0 && (
        <div className="bg-white border border-amber-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <HeartHandshake className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Siswa Membutuhkan Tindak Lanjut Pembinaan ({needsCoaching.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Rekomendasi pembinaan otomatis berdasarkan batas poin sekolah. Keputusan tetap oleh pihak sekolah.
                </p>
              </div>
            </div>
            {canAccessMenu(currentUser.role, 'transaksi-pembinaan') && (
              <button
                type="button"
                onClick={() => setActiveMenu('transaksi-pembinaan')}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
              >
                Kelola Pembinaan
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Siswa</th>
                  <th className="py-2 px-3 font-semibold">Kelas</th>
                  <th className="py-2 px-3 font-semibold text-right">Poin Aktif</th>
                  <th className="py-2 px-3 font-semibold">Rekomendasi Tindak Lanjut</th>
                  <th className="py-2 pl-3 font-semibold">Pembinaan Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {needsCoaching.slice(0, 6).map(({ student, points, latestCoaching }) => (
                  <tr key={student.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4">
                      <button
                        type="button"
                        onClick={() => openStudentProfile(student.id)}
                        className="font-semibold text-[#1E3A8A] hover:underline text-left"
                      >
                        {student.fullName}
                      </button>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">{student.nis}</p>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{student.currentClassName}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {points?.effectivePoints ?? 0}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-medium rounded border ${getThresholdBadgeClasses(
                          points?.threshold.level || 'normal'
                        )}`}
                      >
                        {points?.threshold.label}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-xs text-slate-600">
                      {latestCoaching
                        ? `${latestCoaching.coachingType} (${latestCoaching.completionStatus})`
                        : 'Belum tercatat pembinaan'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      {showTwoChartsRow && (
        <div className={bothChartsVisible ? 'grid grid-cols-1 lg:grid-cols-2 gap-6' : 'grid grid-cols-1 gap-6'}>
          {/* Monthly Trend */}
          {activePrefs.chart_monthly && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-1">
                Grafik Pelanggaran Setiap Bulan
              </h3>
              <p className="text-xs text-slate-500 mb-4">Jumlah kejadian pelanggaran terdata per bulan</p>
              <div className="h-64">
                {monthlyChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Belum ada data pelanggaran untuk ditampilkan.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="kejadian"
                        name="Jumlah Kejadian"
                        stroke="#1E3A8A"
                        fill="#93C5FD"
                        fillOpacity={0.35}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* By Class */}
          {activePrefs.chart_by_class && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-1">
                Grafik Poin Pelanggaran Berdasarkan Kelas
              </h3>
              <p className="text-xs text-slate-500 mb-4">Akumulasi poin periode aktif per rombongan belajar</p>
              <div className="h-64">
                {classChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Belum ada data kelas.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={classChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="kelas" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="poin" name="Total Poin" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top Violation Types Chart */}
      {activePrefs.chart_top_violations && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-slate-900 mb-1">
            Jenis Pelanggaran Terbanyak
          </h3>
          <p className="text-xs text-slate-500 mb-4">Frekuensi pelanggaran berdasarkan tata tertib sekolah</p>
          <div className="h-64">
            {topViolationTypesData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data jenis pelanggaran.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topViolationTypesData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <YAxis type="category" dataKey="nama" width={190} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip />
                  <Bar dataKey="jumlah" name="Jumlah Kasus" fill="#0284C7" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* Bottom Tables: Top 10 High Points & Recent Violations */}
      {showBottomTablesRow && (
        <div className={bothBottomTablesVisible ? 'grid grid-cols-1 xl:grid-cols-2 gap-6' : 'grid grid-cols-1 gap-6'}>
          {activePrefs.table_top_students && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  10 Siswa dengan Poin Tertinggi
                </h3>
                {canAccessMenu(currentUser.role, 'rekap-siswa') && (
                  <button
                    type="button"
                    onClick={() => setActiveMenu('rekap-siswa')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    Lihat Semua
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3 font-semibold">#</th>
                      <th className="py-2 px-2 font-semibold">Nama Siswa</th>
                      <th className="py-2 px-2 font-semibold">Kelas</th>
                      <th className="py-2 pl-2 font-semibold text-right">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {top10Students.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-xs text-slate-400">
                          Tidak ada siswa dengan poin pelanggaran.
                        </td>
                      </tr>
                    ) : (
                      top10Students.map(({ student, points }, idx) => (
                        <tr key={student.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-mono text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-2">
                            <button
                              type="button"
                              onClick={() => openStudentProfile(student.id)}
                              className="font-semibold text-[#1E3A8A] hover:underline text-left"
                            >
                              {student.fullName}
                            </button>
                            <p className="text-xs text-slate-500">{points?.threshold.label}</p>
                          </td>
                          <td className="py-2.5 px-2 text-slate-700">{student.currentClassName}</td>
                          <td className="py-2.5 pl-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                            {points?.effectivePoints ?? 0}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activePrefs.table_recent_violations && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Daftar Pelanggaran Terbaru
                </h3>
                {canAccessMenu(currentUser.role, 'transaksi-data') && (
                  <button
                    type="button"
                    onClick={() => setActiveMenu('transaksi-data')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    Data Pelanggaran
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Tanggal</th>
                      <th className="py-2 px-2 font-semibold">Siswa & Pelanggaran</th>
                      <th className="py-2 pl-2 font-semibold text-right">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentViolations.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-xs text-slate-400">
                          Belum ada riwayat pelanggaran terbaru.
                        </td>
                      </tr>
                    ) : (
                      recentViolations.map((vr) => (
                        <tr key={vr.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                            {formatIndonesianDate(vr.incidentDate)}
                          </td>
                          <td className="py-2.5 px-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => openStudentProfile(vr.studentId)}
                              className="font-semibold text-slate-900 hover:text-[#1E3A8A] text-left block truncate max-w-[260px]"
                            >
                              {vr.studentName} ({vr.className})
                            </button>
                            <p className="text-xs text-slate-500 truncate max-w-[260px]">
                              {vr.violationNameSnapshot}
                            </p>
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                            +{vr.pointsSnapshot}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
