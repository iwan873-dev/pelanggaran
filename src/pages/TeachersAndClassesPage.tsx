import React, { useRef, useState } from 'react';
import { Plus, Edit3, X, CheckCircle2, School, UserSquare2, Download, Upload, FileSpreadsheet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { SchoolClass, Teacher } from '../types/sipps';
import { exportRowsToExcel, parseExcelFile } from '../utils/exportUtils';

export const TeachersAndClassesPage: React.FC<{ mode: 'teachers' | 'classes' }> = ({ mode }) => {
  const {
    teachers,
    classes,
    academicYears,
    schoolSettings,
    students,
    saveTeacher,
    bulkImportTeachers,
    saveClass,
    bulkImportClasses,
    notify,
  } = useApp();

  const teacherFileInputRef = useRef<HTMLInputElement>(null);
  const classFileInputRef = useRef<HTMLInputElement>(null);

  const [teacherModal, setTeacherModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [tForm, setTForm] = useState<Partial<Teacher>>({
    nip: '',
    fullName: '',
    canInputViolation: true,
    isActive: true,
  });

  const [classModal, setClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [cForm, setCForm] = useState<Partial<SchoolClass>>({
    name: '',
    gradeLevel: 'X',
    academicYearId: schoolSettings.activeAcademicYearId,
    homeroomTeacherId: '',
    isActive: true,
  });

  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTForm({
      nip: '',
      fullName: '',
      canInputViolation: true,
      isActive: true,
    });
    setTeacherModal(true);
  };

  const openEditTeacher = (t: Teacher) => {
    setEditingTeacher(t);
    setTForm({
      ...t,
    });
    setTeacherModal(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tForm.fullName?.trim()) {
      notify('error', 'Nama guru wajib diisi.');
      return;
    }
    await saveTeacher(tForm, !editingTeacher);
    setTeacherModal(false);
  };

  const openAddClass = () => {
    setEditingClass(null);
    setCForm({
      name: '',
      gradeLevel: 'X',
      academicYearId: schoolSettings.activeAcademicYearId,
      homeroomTeacherId: '',
      isActive: true,
    });
    setClassModal(true);
  };

  const openEditClass = (c: SchoolClass) => {
    setEditingClass(c);
    setCForm({ ...c });
    setClassModal(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cForm.name?.trim()) {
      notify('error', 'Nama kelas wajib diisi.');
      return;
    }
    await saveClass(cForm, !editingClass);
    setClassModal(false);
  };

  const handleExportTeachersExcel = () => {
    const rows =
      teachers.length > 0
        ? teachers.map((t) => ({
            NIP: t.nip || '',
            Nama_Guru: t.fullName,
            Izin_Input: t.canInputViolation ? 'Ya' : 'Tidak',
            Status: t.isActive ? 'Aktif' : 'Nonaktif',
          }))
        : [
            {
              NIP: '198504122010011005',
              Nama_Guru: 'Contoh Nama Guru, S.Pd',
              Izin_Input: 'Ya',
              Status: 'Aktif',
            },
          ];

    exportRowsToExcel(
      rows,
      'Data Guru',
      `SIPPS_Data_Guru_${new Date().toISOString().slice(0, 10)}`
    );
    notify(
      'success',
      teachers.length > 0
        ? 'Data guru berhasil diekspor ke file Excel.'
        : 'Template Excel data guru berhasil diunduh.'
    );
  };

  const handleDownloadTeacherTemplate = () => {
    const templateRows = [
      {
        NIP: '198504122010011005',
        Nama_Guru: 'Contoh Nama Guru Pertama, S.Pd',
        Izin_Input: 'Ya',
        Status: 'Aktif',
      },
      {
        NIP: '199007212019032008',
        Nama_Guru: 'Contoh Nama Guru Kedua, S.Pd',
        Izin_Input: 'Tidak',
        Status: 'Aktif',
      },
    ];
    exportRowsToExcel(templateRows, 'Template Data Guru', 'SIPPS_Template_Import_Guru');
    notify('success', 'Template import Excel data guru berhasil diunduh.');
  };

  const handleImportTeachersExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawRows = await parseExcelFile(file);
      const mapped = rawRows.map((r) => {
        const rawInput = String(
          r.Izin_Input ?? r.izin_input ?? r.Hak_Input ?? r.hak_input ?? 'Ya'
        )
          .trim()
          .toLowerCase();
        const canInputViolation = !['tidak', 'false', '0', 'no'].includes(rawInput);

        const rawStatus = String(r.Status ?? r.status ?? 'Aktif')
          .trim()
          .toLowerCase();
        const isActive = !['nonaktif', 'tidak aktif', 'tidak', 'false', '0', 'no'].includes(
          rawStatus
        );

        return {
          nip: String(r.NIP ?? r.nip ?? '').trim(),
          fullName: String(
            r.Nama_Guru ?? r.nama_guru ?? r.Nama_Lengkap ?? r.Nama ?? r.nama ?? ''
          ).trim(),
          canInputViolation,
          isActive,
        };
      });

      const res = await bulkImportTeachers(mapped);
      notify(
        'success',
        `Import selesai: ${res.added} guru ditambahkan, ${res.skipped} duplikat/tidak valid dilewati.`
      );
    } catch {
      notify('error', 'Gagal membaca berkas Excel. Pastikan format kolom sesuai.');
    } finally {
      if (teacherFileInputRef.current) teacherFileInputRef.current.value = '';
    }
  };

  const handleExportClassesExcel = () => {
    const activeYearName =
      academicYears.find((ay) => ay.id === schoolSettings.activeAcademicYearId)?.name ||
      schoolSettings.activeAcademicYearName ||
      '2025/2026';

    const rows =
      classes.length > 0
        ? classes.map((c) => {
            const yearName =
              academicYears.find((ay) => ay.id === c.academicYearId)?.name || activeYearName;
            return {
              Nama_Kelas: c.name,
              Tingkat: c.gradeLevel,
              Tahun_Pelajaran: yearName,
              Wali_Kelas: c.homeroomTeacherName || '',
              Status: c.isActive ? 'Aktif' : 'Nonaktif',
            };
          })
        : [
            {
              Nama_Kelas: 'X-A',
              Tingkat: 'X',
              Tahun_Pelajaran: activeYearName,
              Wali_Kelas: teachers[0]?.fullName || '',
              Status: 'Aktif',
            },
          ];

    exportRowsToExcel(
      rows,
      'Data Kelas',
      `SIPPS_Data_Kelas_${new Date().toISOString().slice(0, 10)}`
    );
    notify(
      'success',
      classes.length > 0
        ? 'Data kelas berhasil diekspor ke file Excel.'
        : 'Template Excel data kelas berhasil diunduh.'
    );
  };

  const handleDownloadClassTemplate = () => {
    const activeYearName =
      academicYears.find((ay) => ay.id === schoolSettings.activeAcademicYearId)?.name ||
      schoolSettings.activeAcademicYearName ||
      '2025/2026';
    const sampleTeacher = teachers[0]?.fullName || 'Contoh Nama Wali Kelas, S.Pd';

    const templateRows = [
      {
        Nama_Kelas: 'X-A',
        Tingkat: 'X',
        Tahun_Pelajaran: activeYearName,
        Wali_Kelas: sampleTeacher,
        Status: 'Aktif',
      },
      {
        Nama_Kelas: 'XI-A',
        Tingkat: 'XI',
        Tahun_Pelajaran: activeYearName,
        Wali_Kelas: '',
        Status: 'Aktif',
      },
      {
        Nama_Kelas: 'XII-A',
        Tingkat: 'XII',
        Tahun_Pelajaran: activeYearName,
        Wali_Kelas: '',
        Status: 'Aktif',
      },
    ];
    exportRowsToExcel(templateRows, 'Template Data Kelas', 'SIPPS_Template_Import_Kelas');
    notify('success', 'Template import Excel data kelas berhasil diunduh.');
  };

  const handleImportClassesExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawRows = await parseExcelFile(file);
      const mapped = rawRows.map((r) => {
        const rawStatus = String(r.Status ?? r.status ?? 'Aktif')
          .trim()
          .toLowerCase();
        const isActive = !['nonaktif', 'tidak aktif', 'tidak', 'false', '0', 'no'].includes(
          rawStatus
        );

        return {
          name: String(
            r.Nama_Kelas ?? r.nama_kelas ?? r.Kelas ?? r.kelas ?? r.Nama ?? r.nama ?? ''
          ).trim(),
          gradeLevel: String(
            r.Tingkat ?? r.tingkat ?? r.Level ?? r.level ?? r.Grade ?? ''
          ).trim(),
          academicYearName: String(
            r.Tahun_Pelajaran ?? r.tahun_pelajaran ?? r.Tahun ?? r.tahun ?? ''
          ).trim(),
          homeroomTeacherName: String(
            r.Wali_Kelas ?? r.wali_kelas ?? r.WaliKelas ?? ''
          ).trim(),
          isActive,
        };
      });

      const res = await bulkImportClasses(mapped);
      notify(
        'success',
        `Import selesai: ${res.added} kelas ditambahkan, ${res.skipped} duplikat/tidak valid dilewati.`
      );
    } catch {
      notify('error', 'Gagal membaca berkas Excel. Pastikan format kolom sesuai.');
    } finally {
      if (classFileInputRef.current) classFileInputRef.current.value = '';
    }
  };

  if (mode === 'teachers') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-slate-900">Data Guru</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Kelola profil guru dan hak input pelanggaran siswa. Pengaturan wali kelas tersedia pada menu Data Kelas.
            </p>
          </div>
          <div className="flex flex-wrap md:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportTeachersExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleDownloadTeacherTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Template Excel
            </button>
            <input
              ref={teacherFileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportTeachersExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => teacherFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={openAddTeacher}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Tambah Guru
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">NIP</th>
                  <th className="py-3 px-4 font-semibold">Nama Guru</th>
                  <th className="py-3 px-4 font-semibold">Izin Input</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      Belum ada data guru.
                    </td>
                  </tr>
                ) : (
                  teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                        {t.nip || '-'}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <UserSquare2 className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                          <span>{t.fullName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {t.canInputViolation ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Diizinkan
                          </span>
                        ) : (
                          <span className="text-slate-400">Tidak</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">
                        {t.isActive ? 'Aktif' : 'Nonaktif'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditTeacher(t)}
                          className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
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
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            Format kolom Import Excel: <span className="font-semibold text-slate-700">NIP</span>,{' '}
            <span className="font-semibold text-slate-700">Nama_Guru</span>,{' '}
            <span className="font-semibold text-slate-700">Izin_Input</span> (Ya/Tidak),{' '}
            <span className="font-semibold text-slate-700">Status</span> (Aktif/Nonaktif). Gunakan{' '}
            <span className="font-semibold text-slate-700">Template Excel</span> untuk mengunduh contoh format siap isi.
          </div>
        </div>

        {teacherModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-lg">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editingTeacher ? 'Edit Data Guru' : 'Tambah Guru Baru'}
                </h3>
                <button type="button" onClick={() => setTeacherModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveTeacher} className="mt-4 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">NIP</label>
                    <input
                      type="text"
                      value={tForm.nip || ''}
                      onChange={(e) => setTForm({ ...tForm, nip: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      required
                      value={tForm.fullName || ''}
                      onChange={(e) => setTForm({ ...tForm, fullName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-6 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(tForm.canInputViolation)}
                      onChange={(e) => setTForm({ ...tForm, canInputViolation: e.target.checked })}
                    />
                    Berhak mencatat pelanggaran siswa
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(tForm.isActive)}
                      onChange={(e) => setTForm({ ...tForm, isActive: e.target.checked })}
                    />
                    Status Aktif
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button type="button" onClick={() => setTeacherModal(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg">
                    Batal
                  </button>
                  <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg">
                    Simpan Guru
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold text-slate-900">Data Kelas & Rombongan Belajar</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola tingkat kelas (X, XI, XII) dan penetapan wali kelas.
          </p>
        </div>
        <div className="flex flex-wrap md:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportClassesExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleDownloadClassTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Template Excel
          </button>
          <input
            ref={classFileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportClassesExcel}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => classFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={openAddClass}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Kelas
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Nama Kelas</th>
                <th className="py-3 px-4 font-semibold">Tingkat</th>
                <th className="py-3 px-4 font-semibold">Wali Kelas</th>
                <th className="py-3 px-4 font-semibold text-right">Jumlah Siswa Aktif</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    Belum ada data kelas.
                  </td>
                </tr>
              ) : (
                classes.map((c) => {
                  const count = students.filter(
                    (s) => s.currentClassId === c.id && s.status === 'Aktif'
                  ).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <School className="w-4 h-4 text-[#1E3A8A]" />
                          <span>{c.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">Tingkat {c.gradeLevel}</td>
                      <td className="py-3 px-4 text-slate-700">{c.homeroomTeacherName || 'Belum ditentukan'}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {count}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{c.isActive ? 'Aktif' : 'Nonaktif'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditClass(c)}
                          className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-sky-50 rounded-lg"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
          Format kolom Import Excel: <span className="font-semibold text-slate-700">Nama_Kelas</span>,{' '}
          <span className="font-semibold text-slate-700">Tingkat</span> (X/XI/XII),{' '}
          <span className="font-semibold text-slate-700">Tahun_Pelajaran</span> (opsional),{' '}
          <span className="font-semibold text-slate-700">Wali_Kelas</span> (opsional, sesuai nama guru),{' '}
          <span className="font-semibold text-slate-700">Status</span> (Aktif/Nonaktif). Gunakan{' '}
          <span className="font-semibold text-slate-700">Template Excel</span> untuk mengunduh contoh format siap isi.
        </div>
      </div>

      {classModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingClass ? 'Edit Kelas' : 'Tambah Kelas Baru'}
              </h3>
              <button type="button" onClick={() => setClassModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kelas *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: X-A, XI-IPA-1"
                  value={cForm.name || ''}
                  onChange={(e) => setCForm({ ...cForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat Kelas *</label>
                <select
                  value={cForm.gradeLevel || 'X'}
                  onChange={(e) => setCForm({ ...cForm, gradeLevel: e.target.value as SchoolClass['gradeLevel'] })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="X">Tingkat X</option>
                  <option value="XI">Tingkat XI</option>
                  <option value="XII">Tingkat XII</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Pelajaran</label>
                <select
                  value={cForm.academicYearId || schoolSettings.activeAcademicYearId}
                  onChange={(e) => setCForm({ ...cForm, academicYearId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {academicYears.map((ay) => (
                    <option key={ay.id} value={ay.id}>
                      {ay.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Wali Kelas</label>
                <select
                  value={cForm.homeroomTeacherId || ''}
                  onChange={(e) => setCForm({ ...cForm, homeroomTeacherId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Pilih Wali Kelas --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(cForm.isActive)}
                  onChange={(e) => setCForm({ ...cForm, isActive: e.target.checked })}
                />
                Kelas Aktif
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setClassModal(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg">
                  Simpan Kelas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
