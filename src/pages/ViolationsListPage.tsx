import React, { useMemo, useState } from 'react';
import { Search, Edit3, X, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canAccessMenu, type ViolationRecord } from '../types/sipps';
import { formatIndonesianDate } from '../utils/points';

export const ViolationsListPage: React.FC = () => {
  const {
    currentUser,
    violationRecords,
    classes,
    academicYears,
    updateViolationRecord,
    openStudentProfile,
    setActiveMenu,
  } = useApp();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [editing, setEditing] = useState<ViolationRecord | null>(null);
  const [editForm, setEditForm] = useState<{
    incidentDate: string;
    location: string;
    chronology: string;
    notes: string;
    status: ViolationRecord['status'];
  }>({
    incidentDate: '',
    location: '',
    chronology: '',
    notes: '',
    status: 'Tercatat',
  });

  const scopedRecords = useMemo(() => {
    if (!currentUser) return [];
    return violationRecords.filter((r) => {
      if (currentUser.role === 'guru') {
        return r.recorderUserId === currentUser.uid;
      }
      if (currentUser.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
        return currentUser.assignedClassIds.includes(r.classId);
      }
      return true;
    });
  }, [currentUser, violationRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedRecords
      .filter((r) => {
        if (classFilter !== 'ALL' && r.classId !== classFilter) return false;
        if (categoryFilter !== 'ALL' && r.categorySnapshot !== categoryFilter) return false;
        if (yearFilter !== 'ALL' && r.academicYearId !== yearFilter) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (q) {
          return (
            r.studentName.toLowerCase().includes(q) ||
            (r.studentNis || '').toLowerCase().includes(q) ||
            r.violationNameSnapshot.toLowerCase().includes(q) ||
            r.recorderName.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.incidentDate.localeCompare(a.incidentDate) || b.createdAt.localeCompare(a.createdAt));
  }, [categoryFilter, classFilter, scopedRecords, search, statusFilter, yearFilter]);

  const canEditRecord = (r: ViolationRecord): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'super_admin' || currentUser.role === 'admin_kesiswaan') return true;
    if (currentUser.role === 'guru' && r.recorderUserId === currentUser.uid && r.status !== 'Dibatalkan') {
      return true;
    }
    return false;
  };

  const openEdit = (r: ViolationRecord) => {
    setEditing(r);
    setEditForm({
      incidentDate: r.incidentDate,
      location: r.location,
      chronology: r.chronology,
      notes: r.notes || '',
      status: r.status,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await updateViolationRecord(editing, editForm);
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Data Pelanggaran Siswa</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {currentUser?.role === 'guru'
              ? 'Menampilkan pelanggaran yang Anda catat.'
              : currentUser?.role === 'wali_kelas'
              ? 'Menampilkan pelanggaran pada kelas binaan Anda.'
              : 'Seluruh transaksi pelanggaran siswa dengan pencarian dan koreksi.'}
          </p>
        </div>

        {currentUser && canAccessMenu(currentUser.role, 'transaksi-input') && (
          <button
            type="button"
            onClick={() => setActiveMenu('transaksi-input')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Input Pelanggaran
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, NIS, jenis pelanggaran..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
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
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Kategori</option>
          <option value="Ringan">Ringan</option>
          <option value="Sedang">Sedang</option>
          <option value="Berat">Berat</option>
          <option value="Sangat Berat">Sangat Berat</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Status</option>
          <option value="Tercatat">Tercatat</option>
          <option value="Dikoreksi">Dikoreksi</option>
          <option value="Dibatalkan">Dibatalkan</option>
        </select>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 px-1">
        <span>Menampilkan {filtered.length} catatan</span>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-2.5 py-1 border border-slate-200 rounded bg-white text-slate-700"
        >
          <option value="ALL">Semua Tahun Pelajaran</option>
          {academicYears.map((y) => (
            <option key={y.id} value={y.id}>
              TA {y.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Tanggal</th>
                <th className="py-3 px-4 font-semibold">Siswa & Kelas</th>
                <th className="py-3 px-4 font-semibold">Pelanggaran (Snapshot)</th>
                <th className="py-3 px-4 font-semibold text-right">Poin</th>
                <th className="py-3 px-4 font-semibold">Pencatat</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    Tidak ada catatan pelanggaran.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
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
                      <p className="text-xs text-slate-500">
                        Kelas {r.className} · {r.academicYearName} {r.semesterName}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">
                        {r.violationNameSnapshot}{' '}
                        <span className="text-xs text-slate-500">({r.categorySnapshot})</span>
                      </p>
                      <p className="text-xs text-slate-500 line-clamp-1">{r.chronology}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-700 tabular-nums">
                      {r.status === 'Dibatalkan' ? (
                        <span className="line-through text-slate-400">{r.pointsSnapshot}</span>
                      ) : (
                        `+${r.pointsSnapshot}`
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{r.recorderName}</td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700">{r.status}</td>
                    <td className="py-3 px-4 text-right">
                      {canEditRecord(r) && (
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
                          title="Koreksi / Edit Pelanggaran"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                Koreksi Catatan Pelanggaran
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <p className="font-semibold text-slate-900">{editing.studentName} ({editing.className})</p>
                <p className="text-slate-600 mt-0.5">
                  {editing.violationNameSnapshot} (+{editing.pointsSnapshot} poin)
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Kejadian</label>
                  <input
                    type="date"
                    value={editForm.incidentDate}
                    onChange={(e) => setEditForm({ ...editForm, incidentDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Catatan</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as ViolationRecord['status'] })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Tercatat">Tercatat</option>
                    <option value="Dikoreksi">Dikoreksi</option>
                    <option value="Dibatalkan">Dibatalkan</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  required
                  value={editForm.location}
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kronologi</label>
                <textarea
                  rows={3}
                  required
                  value={editForm.chronology}
                  onChange={(e) => setEditForm({ ...editForm, chronology: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Koreksi</label>
                <input
                  type="text"
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg">
                  Simpan Koreksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
