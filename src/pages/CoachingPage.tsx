import React, { useMemo, useState } from 'react';
import { Plus, Search, Edit3, X, HeartHandshake } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CoachingRecord, CoachingStatus, CoachingType } from '../types/sipps';
import { formatIndonesianDate } from '../utils/points';

const COACHING_TYPES: CoachingType[] = [
  'Teguran lisan',
  'Teguran tertulis',
  'Konseling',
  'Pembinaan wali kelas',
  'Pembinaan kesiswaan',
  'Pemanggilan orang tua/wali',
  'Rapat penanganan bersama pihak sekolah',
];

export const CoachingPage: React.FC = () => {
  const {
    currentUser,
    students,
    coachingRecords,
    pointsMap,
    createCoachingRecord,
    updateCoachingRecord,
    openStudentProfile,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CoachingRecord | null>(null);

  const [form, setForm] = useState<{
    coachingDate: string;
    studentId: string;
    coachingType: CoachingType;
    notes: string;
    followUp: string;
    completionStatus: CoachingStatus;
  }>({
    coachingDate: new Date().toISOString().slice(0, 10),
    studentId: '',
    coachingType: 'Pembinaan wali kelas',
    notes: '',
    followUp: '',
    completionStatus: 'Dalam Proses',
  });

  const scopedStudents = useMemo(() => {
    if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
      return students.filter((s) => currentUser.assignedClassIds!.includes(s.currentClassId));
    }
    return students.filter((s) => s.status === 'Aktif');
  }, [currentUser, students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coachingRecords
      .filter((c) => {
        if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
          if (c.classId && !currentUser.assignedClassIds.includes(c.classId)) return false;
        }
        if (statusFilter !== 'ALL' && c.completionStatus !== statusFilter) return false;
        if (q) {
          return (
            c.studentName.toLowerCase().includes(q) ||
            c.coachingType.toLowerCase().includes(q) ||
            (c.notes || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.coachingDate.localeCompare(a.coachingDate));
  }, [coachingRecords, currentUser, search, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      coachingDate: new Date().toISOString().slice(0, 10),
      studentId: scopedStudents[0]?.id || '',
      coachingType:
        currentUser?.role === 'wali_kelas' ? 'Pembinaan wali kelas' : 'Pembinaan kesiswaan',
      notes: '',
      followUp: '',
      completionStatus: 'Dalam Proses',
    });
    setModalOpen(true);
  };

  const openEdit = (rec: CoachingRecord) => {
    setEditing(rec);
    setForm({
      coachingDate: rec.coachingDate,
      studentId: rec.studentId,
      coachingType: rec.coachingType,
      notes: rec.notes || '',
      followUp: rec.followUp || '',
      completionStatus: rec.completionStatus,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await updateCoachingRecord(editing, {
        coachingType: form.coachingType,
        notes: form.notes,
        followUp: form.followUp,
        completionStatus: form.completionStatus,
      });
    } else {
      if (!form.studentId) {
        notify('error', 'Pilih siswa terlebih dahulu.');
        return;
      }
      await createCoachingRecord(form);
    }
    setModalOpen(false);
  };

  const selectedStudentPoints = form.studentId ? pointsMap[form.studentId] : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Pembinaan & Tindak Lanjut Siswa</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Riwayat pembinaan permanen tetap tersimpan saat siswa naik kelas atau berganti tahun pelajaran.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Catat Pembinaan
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, jenis pembinaan, atau catatan..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Status</option>
          <option value="Terjadwal">Terjadwal</option>
          <option value="Dalam Proses">Dalam Proses</option>
          <option value="Selesai">Selesai</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Tanggal</th>
                <th className="py-3 px-4 font-semibold">Siswa & Kelas</th>
                <th className="py-3 px-4 font-semibold text-right">Poin Saat Itu</th>
                <th className="py-3 px-4 font-semibold">Jenis & Catatan Pembinaan</th>
                <th className="py-3 px-4 font-semibold">Pembina</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    Belum ada catatan pembinaan siswa.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatIndonesianDate(c.coachingDate)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => openStudentProfile(c.studentId)}
                        className="font-semibold text-[#1E3A8A] hover:underline text-left"
                      >
                        {c.studentName}
                      </button>
                      <p className="text-xs text-slate-500">Kelas {c.className || '-'}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {c.pointsAtCoaching}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <HeartHandshake className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                        <span>{c.coachingType}</span>
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{c.notes || '-'}</p>
                      {c.followUp && (
                        <p className="text-[11px] text-slate-500 mt-0.5">Tindak lanjut: {c.followUp}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{c.coachName}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-800">{c.completionStatus}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
                        title="Perbarui Tindak Lanjut"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editing ? 'Perbarui Pembinaan Siswa' : 'Catat Pembinaan Siswa'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Pembinaan *</label>
                  <input
                    type="date"
                    required
                    disabled={Boolean(editing)}
                    value={form.coachingDate}
                    onChange={(e) => setForm({ ...form, coachingDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Penyelesaian</label>
                  <select
                    value={form.completionStatus}
                    onChange={(e) => setForm({ ...form, completionStatus: e.target.value as CoachingStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Terjadwal">Terjadwal</option>
                    <option value="Dalam Proses">Dalam Proses</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Siswa *</label>
                <select
                  required
                  disabled={Boolean(editing)}
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                >
                  {scopedStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.currentClassName}) — {pointsMap[s.id]?.effectivePoints ?? 0} poin
                    </option>
                  ))}
                </select>
                {selectedStudentPoints && (
                  <p className="mt-1 text-xs text-[#1E3A8A]">
                    Rekomendasi sistem: {selectedStudentPoints.threshold.label} —{' '}
                    {selectedStudentPoints.threshold.recommendation}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Pembinaan *</label>
                <select
                  value={form.coachingType}
                  onChange={(e) => setForm({ ...form, coachingType: e.target.value as CoachingType })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {COACHING_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Pembinaan *</label>
                <textarea
                  rows={3}
                  required
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rencana Tindak Lanjut</label>
                <input
                  type="text"
                  value={form.followUp}
                  onChange={(e) => setForm({ ...form, followUp: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg">
                  Simpan Pembinaan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
