import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  ArrowLeft,
  Plus,
  HeartHandshake,
  Printer,
  ListFilter,
  Clock,
  Table as TableIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canAccessMenu } from '../types/sipps';
import { formatIndonesianDate, getThresholdBadgeClasses } from '../utils/points';
import { exportOfficialPdf } from '../utils/exportUtils';

export const StudentProfilePage: React.FC = () => {
  const {
    currentUser,
    selectedStudentId,
    students,
    academicYears,
    semesters,
    violationsMaster,
    violationRecords,
    coachingRecords,
    classHistories,
    pointsMap,
    schoolSettings,
    setActiveMenu,
    openQuickInputForStudent,
  } = useApp();

  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterSemester, setFilterSemester] = useState('ALL');
  const [filterClass, setFilterClass] = useState('ALL');
  const [filterViolationType, setFilterViolationType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const student = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || students[0],
    [selectedStudentId, students]
  );

  const studentViolations = useMemo(() => {
    if (!student) return [];
    const q = searchQuery.trim().toLowerCase();
    return violationRecords
      .filter((r) => {
        if (r.studentId !== student.id) return false;
        if (filterYear !== 'ALL' && r.academicYearId !== filterYear) return false;
        if (filterSemester !== 'ALL' && r.semesterId !== filterSemester) return false;
        if (filterClass !== 'ALL' && r.className !== filterClass) return false;
        if (filterViolationType !== 'ALL' && r.violationId !== filterViolationType) return false;
        if (q) {
          return (
            r.violationNameSnapshot.toLowerCase().includes(q) ||
            r.chronology.toLowerCase().includes(q) ||
            r.location.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.incidentDate.localeCompare(a.incidentDate));
  }, [filterClass, filterSemester, filterViolationType, filterYear, searchQuery, student, violationRecords]);

  const studentCoaching = useMemo(() => {
    if (!student) return [];
    return coachingRecords
      .filter((c) => c.studentId === student.id)
      .sort((a, b) => b.coachingDate.localeCompare(a.coachingDate));
  }, [coachingRecords, student]);

  const studentClassHistory = useMemo(() => {
    if (!student) return [];
    return classHistories
      .filter((ch) => ch.studentId === student.id && ch.status !== 'Dibatalkan')
      .sort((a, b) => a.academicYearName?.localeCompare(b.academicYearName || '') || 0);
  }, [classHistories, student]);

  const trendData = useMemo(() => {
    if (!student) return [];
    const activeV = violationRecords
      .filter((r) => r.studentId === student.id && r.status !== 'Dibatalkan')
      .sort((a, b) => a.incidentDate.localeCompare(b.incidentDate));
    let cumulative = 0;
    return activeV.map((v) => {
      cumulative += Number(v.pointsSnapshot) || 0;
      return {
        tanggal: formatIndonesianDate(v.incidentDate),
        poin: v.pointsSnapshot,
        akumulasi: cumulative,
      };
    });
  }, [student, violationRecords]);

  if (!student || !currentUser) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">Pilih siswa dari Data Siswa untuk melihat profil kedisiplinan.</p>
        <button
          type="button"
          onClick={() => setActiveMenu('master-siswa')}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg"
        >
          Buka Data Siswa
        </button>
      </div>
    );
  }

  const pts = pointsMap[student.id];
  const uniqueClassesInHistory = Array.from(
    new Set([student.currentClassName, ...studentClassHistory.map((h) => h.className)])
  );

  const handlePrintStudentPdf = () => {
    exportOfficialPdf({
      title: 'Laporan Riwayat Kedisiplinan Siswa',
      periodLabel: `TA ${schoolSettings.activeAcademicYearName} · Semester ${schoolSettings.activeSemesterName}`,
      studentIdentity: [
        { label: 'Nama Siswa', value: student.fullName },
        { label: 'NIS', value: student.nis },
        { label: 'Kelas Saat Ini', value: student.currentClassName },
        {
          label: 'Ringkasan Poin',
          value: `Semester: ${pts?.semesterPoints ?? 0} | Tahun: ${pts?.yearPoints ?? 0} | Historis: ${pts?.historicalPoints ?? 0}`,
        },
      ],
      columns: ['Tanggal', 'Kelas', 'Jenis Pelanggaran', 'Kategori', 'Poin', 'Pencatat', 'Status'],
      rows: studentViolations.map((v) => [
        formatIndonesianDate(v.incidentDate),
        v.className,
        v.violationNameSnapshot,
        v.categorySnapshot,
        v.pointsSnapshot,
        v.recorderName,
        v.status,
      ]),
      settings: schoolSettings,
      fileName: `SIPPS_Profil_${student.nis}_${student.fullName.replace(/\s+/g, '_')}`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveMenu('master-siswa')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Data Siswa
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintStudentPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Printer className="w-4 h-4" />
            Cetak Profil PDF
          </button>
          {canAccessMenu(currentUser.role, 'transaksi-input') && (
            <button
              type="button"
              onClick={() => openQuickInputForStudent(student.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Input Pelanggaran
            </button>
          )}
        </div>
      </div>

      {/* Identity + QR + Point Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <span className="text-xs font-semibold text-[#1E3A8A]">
                Kelas {student.currentClassName} · Status {student.status}
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {student.fullName}
              </h2>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                NIS: {student.nis}
              </p>
            </div>

            <span
              className={`px-3 py-1 text-xs font-semibold rounded-lg border shrink-0 ${getThresholdBadgeClasses(
                pts?.threshold.level || 'normal'
              )}`}
            >
              {pts?.threshold.label || 'Pembinaan awal'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-500">Jenis Kelamin:</span>{' '}
              <span className="font-medium text-slate-800">
                {student.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Tahun Masuk:</span>{' '}
              <span className="font-mono font-medium text-slate-800">{student.entryYear}</span>
            </div>
          </div>

          {/* 4 Point Metrics */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Kejadian Total</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {pts?.totalViolationsHistorical ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Poin Semester Ini</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {pts?.semesterPoints ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Poin Tahun Berjalan</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {pts?.yearPoints ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
              <p className="text-[11px] text-[#1E3A8A] font-medium">Total Poin Historis</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#1E3A8A] tabular-nums">
                {pts?.historicalPoints ?? 0}
              </p>
            </div>
          </div>
        </div>

        {/* Class History X, XI, XII */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h4 className="font-display text-sm font-bold text-slate-900">
            Riwayat Kelas (X, XI, XII)
          </h4>
            {studentClassHistory.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada catatan riwayat kelas.</p>
            ) : (
              <div className="space-y-2">
                {studentClassHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <span className="font-semibold text-slate-800">
                      Kelas {h.className} ({h.gradeLevel})
                    </span>
                    <span className="text-slate-500">
                      {h.academicYearName || '-'} · {h.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
        </div>
      </div>

      {/* Discipline Trend Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="font-display text-sm font-bold text-slate-900 mb-1">
          Grafik Perkembangan Poin Kedisiplinan
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Akumulasi poin kronologis dari awal masuk sekolah hingga saat ini
        </p>
        <div className="h-56">
          {trendData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              Siswa belum memiliki catatan pelanggaran.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="akumulasi"
                  name="Akumulasi Poin"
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

      {/* Violation History with Filters + Table/Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListFilter className="w-4 h-4 text-[#1E3A8A]" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Riwayat Pelanggaran ({studentViolations.length})
            </h3>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              Tabel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md ${
                viewMode === 'timeline' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Timeline
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari pelanggaran / kronologi..."
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Tahun Pelajaran</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                TA {y.name}
              </option>
            ))}
          </select>
          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Semester</option>
            {semesters.map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.name} ({sem.academicYearName})
              </option>
            ))}
          </select>
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kelas</option>
            {uniqueClassesInHistory.map((cn) => (
              <option key={cn} value={cn}>
                Kelas {cn}
              </option>
            ))}
          </select>
          <select
            value={filterViolationType}
            onChange={(e) => setFilterViolationType(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Jenis Pelanggaran</option>
            {violationsMaster.map((vm) => (
              <option key={vm.id} value={vm.id}>
                {vm.code} - {vm.name}
              </option>
            ))}
          </select>
        </div>

        {studentViolations.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            Tidak ada riwayat pelanggaran yang sesuai dengan filter.
          </p>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">Tanggal</th>
                  <th className="py-2.5 px-3 font-semibold">Periode & Kelas</th>
                  <th className="py-2.5 px-3 font-semibold">Pelanggaran & Kronologi</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Poin</th>
                  <th className="py-2.5 pl-3 font-semibold">Pencatat & Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentViolations.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatIndonesianDate(v.incidentDate)}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                      <div>Kelas {v.className}</div>
                      <div className="text-slate-400">
                        {v.academicYearName} · {v.semesterName}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-900">
                        {v.violationNameSnapshot} ({v.categorySnapshot})
                      </p>
                      {v.chronology && (
                        <p className="text-xs text-slate-600 mt-0.5">{v.chronology}</p>
                      )}
                      {v.location && (
                        <p className="text-[11px] text-slate-400 mt-0.5">Lokasi: {v.location}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-rose-700 tabular-nums">
                      +{v.pointsSnapshot}
                    </td>
                    <td className="py-3 pl-3 text-xs text-slate-600">
                      <div>{v.recorderName}</div>
                      <div className="text-slate-400">{v.status}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-3 pl-4 border-l border-slate-200">
            {studentViolations.map((v) => (
              <div key={v.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#1E3A8A]">
                    {formatIndonesianDate(v.incidentDate)} · Kelas {v.className}
                  </span>
                  <span className="font-mono font-bold text-rose-700">+{v.pointsSnapshot} Poin</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900">{v.violationNameSnapshot}</p>
                {v.chronology && <p className="mt-1 text-xs text-slate-600">{v.chronology}</p>}
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {v.location ? `Lokasi: ${v.location} · ` : ''}Dicatat oleh: {v.recorderName} · Status: {v.status}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Coaching History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-[#1E3A8A]" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Riwayat Pembinaan Siswa ({studentCoaching.length})
            </h3>
          </div>
          {canAccessMenu(currentUser.role, 'transaksi-pembinaan') && (
            <button
              type="button"
              onClick={() => setActiveMenu('transaksi-pembinaan')}
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              Catat Pembinaan Baru
            </button>
          )}
        </div>

        {studentCoaching.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Belum ada catatan pembinaan untuk siswa ini.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {studentCoaching.map((c) => (
              <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {c.coachingType} ·{' '}
                    <span className="text-xs font-normal text-slate-500">
                      {formatIndonesianDate(c.coachingDate)} (Poin saat pembinaan: {c.pointsAtCoaching})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 mt-1">{c.notes || '-'}</p>
                  {c.followUp && (
                    <p className="text-xs text-slate-500 mt-0.5">Tindak lanjut: {c.followUp}</p>
                  )}
                </div>
                <div className="text-xs text-right shrink-0">
                  <span className="font-semibold text-slate-800 block">{c.completionStatus}</span>
                  <span className="text-slate-500">{c.coachName}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
