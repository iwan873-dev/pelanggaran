import React, { useMemo, useRef, useState } from 'react';
import { Plus, Edit3, Download, Upload, Search, X, ShieldCheck, FileSpreadsheet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ViolationCategory, ViolationMaster } from '../types/sipps';
import { exportRowsToExcel, parseExcelFile } from '../utils/exportUtils';
import { compareViolationCodes, getNextViolationCode } from '../utils/violationCode';

const CATEGORIES: ViolationCategory[] = ['Ringan', 'Sedang', 'Berat', 'Sangat Berat'];

export const ViolationsMasterPage: React.FC = () => {
  const {
    violationsMaster,
    saveViolationMaster,
    bulkImportViolationsMaster,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ViolationMaster | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<Partial<ViolationMaster>>({
    code: '',
    name: '',
    category: 'Ringan',
    description: '',
    points: 5,
    severityLevel: 'Ringan',
    isActive: true,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return violationsMaster
      .filter((v) => {
        if (catFilter !== 'ALL' && v.category !== catFilter) return false;
        if (q) {
          return (
            v.code.toLowerCase().includes(q) ||
            v.name.toLowerCase().includes(q) ||
            (v.description || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort(compareViolationCodes);
  }, [catFilter, search, violationsMaster]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      code: getNextViolationCode(violationsMaster),
      name: '',
      category: 'Ringan',
      description: '',
      points: 5,
      severityLevel: 'Ringan',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (item: ViolationMaster) => {
    setEditing(item);
    setForm({ ...item });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name?.trim()) {
      notify('error', 'Nama pelanggaran wajib diisi.');
      return;
    }
    const payload = editing
      ? form
      : { ...form, code: getNextViolationCode(violationsMaster) };
    await saveViolationMaster(payload, !editing);
    setModalOpen(false);
  };

  const handleExport = () => {
    exportRowsToExcel(
      filtered.map((v) => ({
        Kode: v.code,
        Nama_Pelanggaran: v.name,
        Kategori: v.category,
        Deskripsi: v.description || '',
        Bobot_Poin: v.points,
        Tingkat: v.severityLevel || v.category,
        Status: v.isActive ? 'Aktif' : 'Nonaktif',
      })),
      'Master Pelanggaran',
      `SIPPS_Master_Pelanggaran_${new Date().toISOString().slice(0, 10)}`
    );
    notify('success', 'Master jenis pelanggaran berhasil diekspor ke Excel.');
  };

  const handleDownloadTemplate = () => {
    const templateRows = [
      {
        Nama_Pelanggaran: 'Terlambat hadir lebih dari 15 menit',
        Kategori: 'Ringan',
        Deskripsi: 'Siswa hadir melewati batas toleransi jam masuk sekolah',
        Bobot_Poin: 5,
        Tingkat: 'Ringan',
      },
      {
        Nama_Pelanggaran: 'Membolos saat jam pelajaran berlangsung',
        Kategori: 'Sedang',
        Deskripsi: 'Meninggalkan kelas atau lingkungan sekolah tanpa izin guru piket',
        Bobot_Poin: 20,
        Tingkat: 'Sedang',
      },
    ];
    exportRowsToExcel(
      templateRows,
      'Template Pelanggaran',
      'SIPPS_Template_Import_Master_Pelanggaran'
    );
    notify('success', 'Template import Excel master jenis pelanggaran berhasil diunduh.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      const mapped = rows.map((r) => {
        const rawCat = String(r.Kategori ?? r.kategori ?? 'Ringan').trim();
        const matchedCat =
          CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || 'Ringan';
        const rawPoints = Number(r.Bobot_Poin ?? r.bobot_poin ?? r.Poin ?? r.poin ?? 5);
        const points = Number.isFinite(rawPoints) ? Math.max(0, Math.min(1000, Math.round(rawPoints))) : 5;
        const rawStatus = String(r.Status ?? r.status ?? 'Aktif').trim().toLowerCase();
        const isActive = !['nonaktif', 'tidak aktif', 'tidak', 'false', '0', 'no'].includes(rawStatus);
        return {
          code: String(r.Kode ?? r.kode ?? '').trim(),
          name: String(r.Nama_Pelanggaran ?? r.nama_pelanggaran ?? r.Nama ?? r.nama ?? '').trim(),
          category: matchedCat,
          description: String(r.Deskripsi ?? r.deskripsi ?? '').trim(),
          points,
          severityLevel: String(r.Tingkat ?? r.tingkat ?? matchedCat).trim(),
          isActive,
        };
      });
      const res = await bulkImportViolationsMaster(mapped);
      notify('success', `Import selesai: ${res.added} jenis pelanggaran ditambahkan, ${res.skipped} dilewati.`);
    } catch {
      notify('error', 'Gagal membaca file Excel master pelanggaran.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Master Jenis Pelanggaran & Bobot Poin
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Atur daftar tata tertib sekolah secara dinamis. Perubahan bobot tidak mengubah transaksi historis.
          </p>
        </div>

        <div className="flex flex-wrap md:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Template Excel
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Pelanggaran
          </button>
        </div>
      </div>

      {/* Snapshot Integrity Banner */}
      <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-4 py-3 flex items-center gap-3 text-xs text-slate-700">
        <ShieldCheck className="w-4 h-4 text-[#1E3A8A] shrink-0" />
        <span>
          Seluruh transaksi pelanggaran menyimpan snapshot nama, kategori, dan bobot poin saat kejadian dicatat.
          Mengubah bobot poin di sini hanya berlaku untuk pencatatan baru ke depan.
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode atau nama pelanggaran..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Kategori</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Kode</th>
                <th className="py-3 px-4 font-semibold">Nama Pelanggaran</th>
                <th className="py-3 px-4 font-semibold">Kategori</th>
                <th className="py-3 px-4 font-semibold text-right">Bobot Poin</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    Tidak ada jenis pelanggaran yang ditemukan.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1E3A8A]">
                      {v.code}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{v.name}</p>
                      {v.description && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{v.description}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700">{v.category}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {v.points}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {v.isActive ? 'Aktif' : 'Nonaktif'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(v)}
                          className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
                          title="Edit Jenis Pelanggaran"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            saveViolationMaster({ ...v, isActive: !v.isActive }, false)
                          }
                          className="px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded"
                        >
                          {v.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
          Format kolom Import Excel: <span className="font-semibold text-slate-700">Nama_Pelanggaran</span>,{' '}
          <span className="font-semibold text-slate-700">Kategori</span> (Ringan/Sedang/Berat/Sangat Berat),{' '}
          <span className="font-semibold text-slate-700">Deskripsi</span>,{' '}
          <span className="font-semibold text-slate-700">Bobot_Poin</span>,{' '}
          <span className="font-semibold text-slate-700">Tingkat</span>. Kolom{' '}
          <span className="font-semibold text-slate-700">Kode</span> dibuat otomatis berurutan (P-01, P-02, dst.). Gunakan{' '}
          <span className="font-semibold text-slate-700">Template Excel</span> untuk mengunduh contoh format siap isi.
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editing ? 'Edit Jenis Pelanggaran' : 'Tambah Jenis Pelanggaran'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode (Otomatis)
                  </label>
                  <input
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={form.code || ''}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono bg-slate-50 text-slate-600 cursor-not-allowed"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    {editing ? 'Kode otomatis tetap' : 'Dibuat otomatis berurutan'}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bobot Poin *</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    required
                    value={form.points ?? 0}
                    onChange={(e) => setForm({ ...form, points: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pelanggaran *</label>
                <input
                  type="text"
                  required
                  value={form.name || ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
                  <select
                    value={form.category || 'Ringan'}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as ViolationCategory,
                        severityLevel: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat Pelanggaran</label>
                  <input
                    type="text"
                    value={form.severityLevel || ''}
                    onChange={(e) => setForm({ ...form, severityLevel: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi</label>
                <textarea
                  rows={3}
                  value={form.description || ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(form.isActive)}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Status Aktif (ditampilkan saat input pelanggaran)
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg">
                  Simpan Master
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
