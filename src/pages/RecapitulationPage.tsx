import React, { useMemo, useState } from 'react';
import { RefreshCw, Search, Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavMenuId } from '../types/sipps';
import { formatIndonesianDate, getThresholdBadgeClasses } from '../utils/points';
import { exportRowsToExcel } from '../utils/exportUtils';

interface RecapitulationPageProps {
  section: Extract<
    NavMenuId,
    | 'rekap-siswa'
    | 'rekap-kelas'
    | 'rekap-semester'
    | 'rekap-tahun'
    | 'rekap-historis'
    | 'rekap-riwayat'
  >;
}

export const RecapitulationPage: React.FC<RecapitulationPageProps> = ({ section }) => {
  const {
    currentUser,
    students,
    classes,
    academicYears,
    semesters,
    violationRecords,
    schoolSettings,
    pointsMap,
    openStudentProfile,
    reconcileAllPointSummaries,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState(schoolSettings.activeAcademicYearId || 'ALL');
  const [semesterFilter, setSemesterFilter] = useState(schoolSettings.activeSemesterId || 'ALL');
  const [reconciling, setReconciling] = useState(false);

  const scopedStudents = useMemo(() => {
    if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
      return students.filter((s) => currentUser.assignedClassIds!.includes(s.currentClassId));
    }
    return students;
  }, [currentUser, students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedStudents.filter((s) => {
      if (classFilter !== 'ALL' && s.currentClassId !== classFilter) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.currentClassName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [classFilter, scopedStudents, search]);

  const classRecapRows = useMemo(() => {
    return classes
      .filter((c) => {
        if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
          return currentUser.assignedClassIds.includes(c.id);
        }
        return true;
      })
      .map((c) => {
        const stuInClass = students.filter(
          (s) => s.currentClassId === c.id && s.status === 'Aktif'
        );
        let semPts = 0;
        let yrPts = 0;
        let histPts = 0;
        let countCases = 0;
        for (const s of stuInClass) {
          const p = pointsMap[s.id];
          if (p) {
            semPts += p.semesterPoints;
            yrPts += p.yearPoints;
            histPts += p.historicalPoints;
            countCases += p.totalViolationsHistorical;
          }
        }
        return {
          cls: c,
          studentCount: stuInClass.length,
          semesterPoints: semPts,
          yearPoints: yrPts,
          historicalPoints: histPts,
          caseCount: countCases,
        };
      });
  }, [classes, currentUser, pointsMap, students]);

  const periodFilteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return violationRecords
      .filter((r) => {
        if (r.status === 'Dibatalkan') return false;
        if (currentUser?.role === 'guru' && r.recorderUserId !== currentUser.uid) return false;
        if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
          if (!currentUser.assignedClassIds.includes(r.classId)) return false;
        }
        if (section === 'rekap-semester') {
          if (yearFilter !== 'ALL' && r.academicYearId !== yearFilter) return false;
          if (semesterFilter !== 'ALL' && r.semesterId !== semesterFilter) return false;
        } else if (section === 'rekap-tahun') {
          if (yearFilter !== 'ALL' && r.academicYearId !== yearFilter) return false;
        }
        if (classFilter !== 'ALL' && r.classId !== classFilter) return false;
        if (q) {
          return (
            r.studentName.toLowerCase().includes(q) ||
            r.violationNameSnapshot.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.incidentDate.localeCompare(a.incidentDate));
  }, [classFilter, currentUser, search, section, semesterFilter, violationRecords, yearFilter]);

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      await reconcileAllPointSummaries();
    } finally {
      setReconciling(false);
    }
  };

  const handleExport = () => {
    if (section === 'rekap-kelas') {
      exportRowsToExcel(
        classRecapRows.map((r) => ({
          Kelas: r.cls.name,
          Tingkat: r.cls.gradeLevel,
          Wali_Kelas: r.cls.homeroomTeacherName || '-',
          Siswa_Aktif: r.studentCount,
          Poin_Semester: r.semesterPoints,
          Poin_Tahun_Berjalan: r.yearPoints,
          Poin_Historis: r.historicalPoints,
          Total_Kejadian: r.caseCount,
        })),
        'Rekap Per Kelas',
        `SIPPS_Rekap_Kelas_${new Date().toISOString().slice(0, 10)}`
      );
    } else {
      exportRowsToExcel(
        filteredStudents.map((s) => {
          const p = pointsMap[s.id];
          return {
            NIS: s.nis,
            Nama_Siswa: s.fullName,
            Kelas: s.currentClassName,
            Poin_Ganjil: p?.oddSemesterPoints ?? 0,
            Poin_Genap: p?.evenSemesterPoints ?? 0,
            Poin_Semester_Aktif: p?.semesterPoints ?? 0,
            Poin_Tahun_Berjalan: p?.yearPoints ?? 0,
            Poin_Historis: p?.historicalPoints ?? 0,
            Poin_Aktif_Kebijakan: p?.effectivePoints ?? 0,
            Kategori_Pembinaan: p?.threshold.label || '-',
          };
        }),
        'Rekap Poin Siswa',
        `SIPPS_Rekap_Poin_Siswa_${new Date().toISOString().slice(0, 10)}`
      );
    }
    notify('success', 'Data rekapitulasi berhasil diekspor ke Excel.');
  };

  const titleMap: Record<RecapitulationPageProps['section'], { title: string; desc: string }> = {
    'rekap-siswa': {
      title: 'Rekapitulasi Poin Siswa',
      desc: 'Rincian poin semester ganjil, genap, tahun berjalan, serta akumulasi historis yang ditelusuri langsung ke catatan pelanggaran.',
    },
    'rekap-kelas': {
      title: 'Rekapitulasi Poin Per Kelas',
      desc: 'Perbandingan akumulasi poin dan kejadian pelanggaran antar rombongan belajar.',
    },
    'rekap-semester': {
      title: 'Rekapitulasi Per Semester',
      desc: 'Tinjauan kejadian dan poin pelanggaran berdasarkan semester yang dipilih.',
    },
    'rekap-tahun': {
      title: 'Rekapitulasi Per Tahun Pelajaran',
      desc: 'Tinjauan kejadian dan poin pelanggaran berdasarkan tahun pelajaran.',
    },
    'rekap-historis': {
      title: 'Rekapitulasi Poin Historis Sepanjang Masa Sekolah',
      desc: 'Akumulasi poin kumulatif setiap siswa sejak awal masuk sekolah tanpa terhapus oleh pergantian tahun pelajaran.',
    },
    'rekap-riwayat': {
      title: 'Riwayat Pelanggaran Seluruh Periode',
      desc: 'Log kronologis seluruh pelanggaran terdata beserta informasi periode dan kelas saat kejadian.',
    },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {titleMap[section].title}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">{titleMap[section].desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(currentUser?.role === 'super_admin' || currentUser?.role === 'admin_kesiswaan') && (
            <button
              type="button"
              onClick={handleReconcile}
              disabled={reconciling}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
            >
              <RefreshCw className={`w-4 h-4 ${reconciling ? 'animate-spin' : ''}`} />
              Rekonsiliasi Poin
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, NIS, atau pelanggaran..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        {section !== 'rekap-kelas' && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>
        )}
        {(section === 'rekap-semester' || section === 'rekap-tahun') && (
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Tahun Pelajaran</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                TA {y.name}
              </option>
            ))}
          </select>
        )}
        {section === 'rekap-semester' && (
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Semester</option>
            {semesters.map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.name} ({sem.academicYearName})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Content View */}
      {section === 'rekap-kelas' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">Kelas</th>
                  <th className="py-3 px-4 font-semibold">Wali Kelas</th>
                  <th className="py-3 px-4 font-semibold text-right">Siswa Aktif</th>
                  <th className="py-3 px-4 font-semibold text-right">Poin Semester</th>
                  <th className="py-3 px-4 font-semibold text-right">Poin Tahun Berjalan</th>
                  <th className="py-3 px-4 font-semibold text-right">Poin Historis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classRecapRows.map((row) => (
                  <tr key={row.cls.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{row.cls.name}</td>
                    <td className="py-3 px-4 text-slate-600">{row.cls.homeroomTeacherName || '-'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.studentCount}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.semesterPoints}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.yearPoints}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#1E3A8A] tabular-nums">
                      {row.historicalPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : section === 'rekap-semester' || section === 'rekap-tahun' || section === 'rekap-riwayat' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">Tanggal</th>
                  <th className="py-3 px-4 font-semibold">Siswa & Kelas Kejadian</th>
                  <th className="py-3 px-4 font-semibold">Periode</th>
                  <th className="py-3 px-4 font-semibold">Jenis Pelanggaran</th>
                  <th className="py-3 px-4 font-semibold text-right">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodFilteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      Tidak ada catatan pelanggaran pada periode ini.
                    </td>
                  </tr>
                ) : (
                  periodFilteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatIndonesianDate(r.incidentDate)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(r.studentId)}
                          className="font-semibold text-[#1E3A8A] hover:underline text-left"
                        >
                          {r.studentName}
                        </button>
                        <p className="text-xs text-slate-500">Kelas {r.className}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        TA {r.academicYearName} · {r.semesterName}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{r.violationNameSnapshot}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-rose-700 tabular-nums">
                        +{r.pointsSnapshot}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">NIS</th>
                  <th className="py-3 px-4 font-semibold">Nama Siswa & Kelas</th>
                  <th className="py-3 px-4 font-semibold text-right">Ganjil</th>
                  <th className="py-3 px-4 font-semibold text-right">Genap</th>
                  <th className="py-3 px-4 font-semibold text-right">Tahun Berjalan</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Historis</th>
                  <th className="py-3 px-4 font-semibold">Kategori Pembinaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((s) => {
                  const p = pointsMap[s.id];
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">{s.nis}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(s.id)}
                          className="font-semibold text-[#1E3A8A] hover:underline text-left"
                        >
                          {s.fullName}
                        </button>
                        <p className="text-xs text-slate-500">Kelas {s.currentClassName}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{p?.oddSemesterPoints ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{p?.evenSemesterPoints ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">{p?.yearPoints ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#1E3A8A] tabular-nums">
                        {p?.historicalPoints ?? 0}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 text-xs font-medium rounded border ${getThresholdBadgeClasses(
                            p?.threshold.level || 'normal'
                          )}`}
                        >
                          {p?.threshold.label || 'Pembinaan awal'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
