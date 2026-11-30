import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  Upload,
  Edit3,
  UserX,
  UserCheck,
  Eye,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Student } from '../types/sipps';
import { exportRowsToExcel, parseExcelFile } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';

export const StudentsPage: React.FC = () => {
  const {
    currentUser,
    students,
    classes,
    pointsMap,
    saveStudent,
    bulkImportStudents,
    toggleStudentStatus,
    openStudentProfile,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('Aktif');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<Student | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<Partial<Student>>({
    nis: '',
    fullName: '',
    gender: 'L',
    currentClassId: '',
    entryYear: new Date().getFullYear(),
    status: 'Aktif',
  });

  const canManage = currentUser?.role === 'super_admin';

  const scopedStudents = useMemo(() => {
    if (currentUser?.role === 'wali_kelas' && currentUser.assignedClassIds?.length) {
      return students.filter((s) => currentUser.assignedClassIds!.includes(s.currentClassId));
    }
    return students;
  }, [currentUser, students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedStudents.filter((s) => {
      if (classFilter !== 'ALL' && s.currentClassId !== classFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [classFilter, scopedStudents, search, statusFilter]);

  const openAddModal = () => {
    setEditingStudent(null);
    setForm({
      nis: '',
      fullName: '',
      gender: 'L',
      currentClassId: classes[0]?.id || '',
      entryYear: new Date().getFullYear(),
      status: 'Aktif',
    });
    setModalOpen(true);
  };

  const openEditModal = (s: Student) => {
    setEditingStudent(s);
    setForm({ ...s });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nis?.trim() || !form.fullName?.trim() || !form.currentClassId) {
      notify('error', 'NIS, Nama Lengkap, dan Kelas wajib diisi.');
      return;
    }
    const dupNis = students.find(
      (s) => s.nis.trim() === form.nis!.trim() && s.id !== editingStudent?.id
    );
    if (dupNis) {
      notify('error', 'NIS sudah terdaftar pada siswa lain.');
      return;
    }
    await saveStudent(form, !editingStudent);
    setModalOpen(false);
  };

  const handleExportExcel = () => {
    const rows = filtered.map((s) => ({
      NIS: s.nis,
      Nama_Lengkap: s.fullName,
      Jenis_Kelamin: s.gender,
      Kelas: s.currentClassName,
      Tahun_Masuk: s.entryYear,
      Status: s.status,
      Poin_Aktif: pointsMap[s.id]?.effectivePoints ?? 0,
    }));
    exportRowsToExcel(rows, 'Data Siswa', `SIPPS_Data_Siswa_${new Date().toISOString().slice(0, 10)}`);
    notify('success', 'Data siswa berhasil diekspor ke file Excel.');
  };

  const handleDownloadStudentTemplate = () => {
    const currentYear = new Date().getFullYear();
    const sampleClass1 = classes[0]?.name || 'X-A';
    const sampleClass2 = classes[1]?.name || sampleClass1;
    const templateRows = [
      {
        NIS: '2026001',
        Nama_Lengkap: 'Contoh Nama Siswa Pertama',
        Jenis_Kelamin: 'L',
        Kelas: sampleClass1,
        Tahun_Masuk: currentYear,
      },
      {
        NIS: '2026002',
        Nama_Lengkap: 'Contoh Nama Siswa Kedua',
        Jenis_Kelamin: 'P',
        Kelas: sampleClass2,
        Tahun_Masuk: currentYear,
      },
    ];
    exportRowsToExcel(templateRows, 'Template Siswa', 'SIPPS_Template_Import_Siswa');
    notify('success', 'Template import Excel data siswa berhasil diunduh.');
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawRows = await parseExcelFile(file);
      const mapped = rawRows.map((r) => {
        const className = String(r.Kelas || r.kelas || classes[0]?.name || 'X-A').trim();
        const cls = classes.find((c) => c.name.toLowerCase() === className.toLowerCase()) || classes[0];
        return {
          nis: String(r.NIS || r.nis || '').trim(),
          fullName: String(r.Nama_Lengkap || r.Nama || r.nama || '').trim(),
          gender: (String(r.Jenis_Kelamin || r.JK || 'L').toUpperCase().startsWith('P') ? 'P' : 'L') as 'L' | 'P',
          currentClassId: cls?.id || '',
          currentClassName: cls?.name || className,
          entryYear: Number(r.Tahun_Masuk || new Date().getFullYear()),
          status: 'Aktif' as const,
        };
      });
      const res = await bulkImportStudents(mapped);
      notify('success', `Import selesai: ${res.added} siswa ditambahkan, ${res.skipped} duplikat/tidak valid dilewati.`);
    } catch {
      notify('error', 'Gagal membaca berkas Excel. Pastikan format kolom sesuai.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Data Induk Siswa</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Identitas siswa permanen lintas tahun pelajaran dan kenaikan kelas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handleDownloadStudentTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Template Excel
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportExcel}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                Import Excel
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Tambah Siswa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari berdasarkan Nama atau NIS..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
          />
        </div>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="ALL">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              Kelas {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="ALL">Semua Status</option>
          <option value="Aktif">Aktif</option>
          <option value="Nonaktif">Nonaktif</option>
          <option value="Lulus">Lulus</option>
          <option value="Pindah">Pindah</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">NIS</th>
                <th className="py-3 px-4 font-semibold">Nama Lengkap</th>
                <th className="py-3 px-4 font-semibold">Kelas</th>
                <th className="py-3 px-4 font-semibold text-right">Poin Aktif</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada data siswa yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const pts = pointsMap[s.id]?.effectivePoints ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600">
                        {s.nis}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(s.id)}
                          className="font-semibold text-[#1E3A8A] hover:underline text-left"
                        >
                          {s.fullName}
                        </button>
                        <p className="text-xs text-slate-500">
                          {s.gender === 'L' ? 'Laki-laki' : 'Perempuan'} · Masuk {s.entryYear}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{s.currentClassName}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {pts}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">{s.status}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStudentProfile(s.id)}
                            title="Lihat Profil Kedisiplinan"
                            className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                title="Edit Data Siswa"
                                className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmToggle(s)}
                                title={s.status === 'Aktif' ? 'Nonaktifkan Siswa' : 'Aktifkan Siswa'}
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                              >
                                {s.status === 'Aktif' ? (
                                  <UserX className="w-4 h-4" />
                                ) : (
                                  <UserCheck className="w-4 h-4" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {canManage && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            Format kolom Import Excel: <span className="font-semibold text-slate-700">NIS</span>,{' '}
            <span className="font-semibold text-slate-700">Nama_Lengkap</span>,{' '}
            <span className="font-semibold text-slate-700">Jenis_Kelamin</span> (L/P),{' '}
            <span className="font-semibold text-slate-700">Kelas</span> (contoh: {classes[0]?.name || 'X-A'}),{' '}
            <span className="font-semibold text-slate-700">Tahun_Masuk</span>. Gunakan{' '}
            <span className="font-semibold text-slate-700">Template Excel</span> untuk mengunduh contoh format siap isi.
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-lg">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NIS *</label>
                <input
                  type="text"
                  required
                  value={form.nis || ''}
                  onChange={(e) => setForm({ ...form, nis: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas *</label>
                <select
                  required
                  value={form.currentClassId || ''}
                  onChange={(e) => setForm({ ...form, currentClassId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={form.fullName || ''}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
                  <select
                    value={form.gender || 'L'}
                    onChange={(e) => setForm({ ...form, gender: e.target.value as 'L' | 'P' })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Masuk</label>
                  <input
                    type="number"
                    value={form.entryYear || 2025}
                    onChange={(e) => setForm({ ...form, entryYear: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Siswa</label>
                  <select
                    value={form.status || 'Aktif'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as Student['status'] })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                    <option value="Lulus">Lulus</option>
                    <option value="Pindah">Pindah</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg"
                >
                  Simpan Data Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmToggle)}
        title={confirmToggle?.status === 'Aktif' ? 'Nonaktifkan Siswa?' : 'Aktifkan Kembali Siswa?'}
        description={`Apakah Anda yakin ingin mengubah status ${confirmToggle?.fullName} menjadi ${
          confirmToggle?.status === 'Aktif' ? 'Nonaktif' : 'Aktif'
        }? Riwayat poin dan pembinaan tetap tersimpan.`}
        variant={confirmToggle?.status === 'Aktif' ? 'danger' : 'primary'}
        confirmLabel="Ya, Ubah Status"
        onCancel={() => setConfirmToggle(null)}
        onConfirm={async () => {
          if (confirmToggle) {
            await toggleStudentStatus(
              confirmToggle,
              confirmToggle.status === 'Aktif' ? 'Nonaktif' : 'Aktif'
            );
            setConfirmToggle(null);
          }
        }}
      />
    </div>
  );
};
