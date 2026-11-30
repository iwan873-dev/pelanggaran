import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Archive,
  Upload,
  Shield,
  Trash2,
  Save,
  RotateCcw,
  UserPlus,
  Search,
  X,
  Check,
  AlertTriangle,
  Users,
  UserSquare2,
  BookOpenCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  ACCUMULATION_POLICY_LABELS,
  ROLE_LABELS,
  type AccumulationPolicy,
  type NavMenuId,
  type PointThreshold,
} from '../types/sipps';
import { formatIndonesianDate } from '../utils/points';

type SettingsSection = Extract<
  NavMenuId,
  | 'pengaturan-pengguna'
  | 'pengaturan-sekolah'
  | 'pengaturan-tahun'
  | 'pengaturan-semester'
  | 'pengaturan-kebijakan'
  | 'pengaturan-batas-poin'
  | 'pengaturan-audit'
  | 'pengaturan-hapus-data'
>;

export const SettingsPage: React.FC<{ section: SettingsSection }> = ({ section }) => {
  const {
    appMode,
    users,
    userInvites,
    students,
    teachers,
    violationsMaster,
    violationRecords,
    academicYears,
    semesters,
    schoolSettings,
    auditLogs,
    saveUserOrInvite,
    removeAdminAccess,
    purgeSchoolData,
    saveSchoolSettings,
    updateAccumulationPolicy,
    updatePointThresholds,
    saveAcademicYear,
    activateAcademicYear,
    archiveAcademicYear,
    saveSemester,
    activateSemester,
    uploadFileToStorage,
    resetSandboxData,
    seedFirestoreInitialData,
    notify,
  } = useApp();

  // Admin Kesiswaan teacher autocomplete state
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [teacherQuery, setTeacherQuery] = useState('');
  const [teacherDropdownOpen, setTeacherDropdownOpen] = useState(false);
  const teacherAutocompleteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        teacherAutocompleteRef.current &&
        !teacherAutocompleteRef.current.contains(e.target as Node)
      ) {
        setTeacherDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // School Identity form
  const [sForm, setSForm] = useState({
    schoolName: schoolSettings.schoolName,
    npsn: schoolSettings.npsn,
    address: schoolSettings.address,
    logoUrl: schoolSettings.logoUrl,
    principalName: schoolSettings.principalName,
    vicePrincipalStudentAffairs: schoolSettings.vicePrincipalStudentAffairs,
  });

  // Academic Year form
  const [ayForm, setAyForm] = useState({
    name: '',
    startDate: '',
    endDate: '',
  });

  // Semester form
  const [semForm, setSemForm] = useState({
    academicYearId: schoolSettings.activeAcademicYearId,
    name: 'Ganjil' as 'Ganjil' | 'Genap',
    startDate: '',
    endDate: '',
  });

  // Thresholds editor
  const [thresholds, setThresholds] = useState<PointThreshold[]>(schoolSettings.pointThresholds);

  // Audit log filter
  const [auditSearch, setAuditSearch] = useState('');

  // Purge data state
  const [purgeTargets, setPurgeTargets] = useState({
    students: true,
    teachers: true,
    violations: true,
  });
  const [purgePhrase, setPurgePhrase] = useState('');
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purging, setPurging] = useState(false);

  if (section === 'pengaturan-pengguna') {
    const adminUsers = users.filter((u) => u.role === 'admin_kesiswaan');
    const adminInvites = userInvites.filter((inv) => inv.role === 'admin_kesiswaan');

    const assignedTeacherIds = new Set<string>();
    const assignedNames = new Set<string>();
    for (const u of adminUsers) {
      if (u.teacherId) assignedTeacherIds.add(u.teacherId);
      assignedNames.add(u.displayName.trim().toLowerCase());
    }
    for (const inv of adminInvites) {
      if (inv.teacherId) assignedTeacherIds.add(inv.teacherId);
      assignedNames.add(inv.displayName.trim().toLowerCase());
    }

    const availableTeachers = teachers.filter(
      (t) =>
        t.isActive &&
        !assignedTeacherIds.has(t.id) &&
        !assignedNames.has(t.fullName.trim().toLowerCase())
    );

    const adminRows = [
      ...adminUsers.map((u) => ({
        key: `user-${u.uid}`,
        uid: u.uid,
        inviteId: undefined as string | undefined,
        displayName: u.displayName,
        teacherId: u.teacherId || '',
        nip: teachers.find((t) => t.id === u.teacherId)?.nip || '',
        isActive: u.isActive,
      })),
      ...adminInvites.map((inv) => ({
        key: `inv-${inv.id}`,
        uid: undefined as string | undefined,
        inviteId: inv.id,
        displayName: inv.displayName,
        teacherId: inv.teacherId || '',
        nip: teachers.find((t) => t.id === inv.teacherId)?.nip || '',
        isActive: inv.isActive,
      })),
    ];

    const filteredTeacherSuggestions = availableTeachers.filter((t) => {
      const q = teacherQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        (t.nip || '').toLowerCase().includes(q)
      );
    });

    const selectedTeacherObj = teachers.find((t) => t.id === selectedTeacherId);

    const handleAddAdminFromTeacher = async (e: React.FormEvent) => {
      e.preventDefault();
      const teacher = teachers.find((t) => t.id === selectedTeacherId);
      if (!teacher) {
        notify('error', 'Pilih guru dari daftar autocomplete terlebih dahulu.');
        return;
      }
      const existingUser = users.find((u) => u.teacherId === teacher.id);
      const existingInvite = !existingUser
        ? userInvites.find((inv) => inv.teacherId === teacher.id)
        : undefined;

      await saveUserOrInvite({
        displayName: teacher.fullName,
        role: 'admin_kesiswaan',
        teacherId: teacher.id,
        isActive: true,
        existingUid: existingUser?.uid,
        existingInviteId: existingInvite?.id,
      });
      setSelectedTeacherId('');
      setTeacherQuery('');
      setTeacherDropdownOpen(false);
    };

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Pengguna & Hak Akses — Admin Kesiswaan
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Pilih satu atau lebih guru dari daftar Data Guru untuk diberi hak akses sebagai Admin Kesiswaan.
          </p>
        </div>

        <form
          onSubmit={handleAddAdminFromTeacher}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <h3 className="font-display text-sm font-bold text-slate-900">
            Tambah Guru sebagai Admin Kesiswaan
          </h3>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <div ref={teacherAutocompleteRef} className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={teacherQuery}
                disabled={teachers.length === 0 || availableTeachers.length === 0}
                onFocus={() => setTeacherDropdownOpen(true)}
                onChange={(e) => {
                  const val = e.target.value;
                  setTeacherQuery(val);
                  if (selectedTeacherId) {
                    setSelectedTeacherId('');
                  }
                  setTeacherDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setTeacherDropdownOpen(false);
                  }
                }}
                placeholder={
                  teachers.length === 0
                    ? 'Belum ada data guru di menu Data Guru'
                    : availableTeachers.length === 0
                    ? 'Semua guru aktif sudah menjadi Admin Kesiswaan'
                    : 'Ketik nama guru atau NIP untuk mencari...'
                }
                className="w-full pl-9 pr-9 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                autoComplete="off"
              />
              {(teacherQuery || selectedTeacherId) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTeacherId('');
                    setTeacherQuery('');
                    setTeacherDropdownOpen(true);
                  }}
                  aria-label="Hapus pencarian guru"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {teacherDropdownOpen && availableTeachers.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 z-30 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {filteredTeacherSuggestions.length === 0 ? (
                    <div className="px-3.5 py-3 text-xs text-slate-500">
                      Tidak ada guru yang cocok dengan "{teacherQuery}".
                    </div>
                  ) : (
                    filteredTeacherSuggestions.map((t) => {
                      const isSelected = t.id === selectedTeacherId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSelectedTeacherId(t.id);
                            setTeacherQuery(t.fullName);
                            setTeacherDropdownOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-sm transition-colors ${
                            isSelected ? 'bg-sky-50 text-[#1E3A8A]' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{t.fullName}</p>
                            {t.nip && (
                              <p className="text-xs font-mono text-slate-500 tabular-nums">
                                NIP: {t.nip}
                              </p>
                            )}
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-[#1E3A8A] shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!selectedTeacherId}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <UserPlus className="w-4 h-4" />
              Tambah Admin Kesiswaan
            </button>
          </div>
          {selectedTeacherObj && (
            <p className="text-xs text-emerald-700 font-medium">
              Guru terpilih: <span className="font-semibold">{selectedTeacherObj.fullName}</span>
              {selectedTeacherObj.nip ? ` (NIP: ${selectedTeacherObj.nip})` : ''}
            </p>
          )}
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#1E3A8A]" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Daftar Admin Kesiswaan
              </h3>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
              {adminRows.length} Guru
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">NIP</th>
                  <th className="py-3 px-4 font-semibold">Nama Guru</th>
                  <th className="py-3 px-4 font-semibold">Hak Akses</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      Belum ada guru yang ditetapkan sebagai Admin Kesiswaan.
                    </td>
                  </tr>
                ) : (
                  adminRows.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600">
                        {row.nip || '-'}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {row.displayName}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#1E3A8A]">
                        {ROLE_LABELS.admin_kesiswaan}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">
                        {row.isActive ? 'Aktif' : 'Nonaktif'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              saveUserOrInvite({
                                displayName: row.displayName,
                                role: 'admin_kesiswaan',
                                teacherId: row.teacherId,
                                isActive: !row.isActive,
                                existingUid: row.uid,
                                existingInviteId: row.inviteId,
                              })
                            }
                            className="px-2.5 py-1 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
                          >
                            {row.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              removeAdminAccess({
                                uid: row.uid,
                                inviteId: row.inviteId,
                                displayName: row.displayName,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg"
                            title="Hapus hak akses Admin Kesiswaan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus Akses
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'pengaturan-sekolah') {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Identitas Sekolah</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Digunakan pada header aplikasi, halaman login, serta Kop Surat resmi laporan PDF.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveSchoolSettings(sForm);
          }}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Sekolah *</label>
              <input
                type="text"
                required
                value={sForm.schoolName}
                onChange={(e) => setSForm({ ...sForm, schoolName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN *</label>
              <input
                type="text"
                required
                value={sForm.npsn}
                onChange={(e) => setSForm({ ...sForm, npsn: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Sekolah</label>
              <input
                type="text"
                value={sForm.address}
                onChange={(e) => setSForm({ ...sForm, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
              <input
                type="text"
                value={sForm.principalName}
                onChange={(e) => setSForm({ ...sForm, principalName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Wakasek Kesiswaan</label>
              <input
                type="text"
                value={sForm.vicePrincipalStudentAffairs}
                onChange={(e) => setSForm({ ...sForm, vicePrincipalStudentAffairs: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Logo Sekolah (Unggah / URL)</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={sForm.logoUrl}
                  onChange={(e) => setSForm({ ...sForm, logoUrl: e.target.value })}
                  placeholder="URL logo atau unggah berkas..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-4 h-4" />
                  <span>Unggah Logo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadFileToStorage(f, 'school-assets');
                      setSForm({ ...sForm, logoUrl: url });
                      notify('success', 'Logo sekolah siap disimpan.');
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            {appMode === 'sandbox' ? (
              <button
                type="button"
                onClick={resetSandboxData}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Data Simulasi
              </button>
            ) : (
              <button
                type="button"
                onClick={seedFirestoreInitialData}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E3A8A] border border-sky-200 bg-sky-50 rounded-lg hover:bg-sky-100"
              >
                Muat Data Awal Sekolah ke Firestore
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg"
            >
              <Save className="w-4 h-4" />
              Simpan Identitas
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (section === 'pengaturan-tahun') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Pengaturan Tahun Pelajaran</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Hanya satu tahun pelajaran yang boleh aktif pada satu waktu. Mengaktifkan tahun baru tidak menghapus histori atau menaikkan kelas otomatis.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ayForm.name.trim()) return;
            await saveAcademicYear({ ...ayForm, status: 'Mendatang', isActive: false }, true);
            setAyForm({ name: '', startDate: '', endDate: '' });
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Pelajaran *</label>
            <input
              type="text"
              required
              placeholder="Mis. 2027/2028"
              value={ayForm.name}
              onChange={(e) => setAyForm({ ...ayForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Mulai</label>
            <input
              type="date"
              required
              value={ayForm.startDate}
              onChange={(e) => setAyForm({ ...ayForm, startDate: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Selesai</label>
            <input
              type="date"
              required
              value={ayForm.endDate}
              onChange={(e) => setAyForm({ ...ayForm, endDate: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Tahun
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Tahun Pelajaran</th>
                <th className="py-3 px-4 font-semibold">Periode</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {academicYears.map((y) => (
                <tr key={y.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{y.name}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    {formatIndonesianDate(y.startDate)} – {formatIndonesianDate(y.endDate)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {y.isActive ? (
                      <span className="text-emerald-700">Aktif</span>
                    ) : (
                      <span className="text-slate-600">{y.status}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {!y.isActive && (
                      <button
                        type="button"
                        onClick={() => activateAcademicYear(y)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 rounded-lg"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Aktifkan
                      </button>
                    )}
                    {!y.isActive && y.status !== 'Arsip' && (
                      <button
                        type="button"
                        onClick={() => archiveAcademicYear(y)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Arsipkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'pengaturan-semester') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Pengaturan Semester</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Hanya satu semester (Ganjil atau Genap) yang aktif dalam satu waktu untuk transaksi pencatatan baru.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveSemester({ ...semForm, isActive: false }, true);
            setSemForm({ ...semForm, startDate: '', endDate: '' });
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Pelajaran</label>
            <select
              value={semForm.academicYearId}
              onChange={(e) => setSemForm({ ...semForm, academicYearId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
            <select
              value={semForm.name}
              onChange={(e) => setSemForm({ ...semForm, name: e.target.value as 'Ganjil' | 'Genap' })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mulai</label>
            <input
              type="date"
              required
              value={semForm.startDate}
              onChange={(e) => setSemForm({ ...semForm, startDate: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Selesai</label>
            <input
              type="date"
              required
              value={semForm.endDate}
              onChange={(e) => setSemForm({ ...semForm, endDate: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Semester
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Tahun Pelajaran</th>
                <th className="py-3 px-4 font-semibold">Semester</th>
                <th className="py-3 px-4 font-semibold">Periode</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {semesters.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-medium text-slate-800">{s.academicYearName || s.academicYearId}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">Semester {s.name}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    {formatIndonesianDate(s.startDate)} – {formatIndonesianDate(s.endDate)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {s.isActive ? (
                      <span className="text-emerald-700">Aktif</span>
                    ) : (
                      <span className="text-slate-500">Nonaktif</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {!s.isActive && (
                      <button
                        type="button"
                        onClick={() => activateSemester(s)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 rounded-lg"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Aktifkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'pengaturan-kebijakan') {
    const policies: AccumulationPolicy[] = [
      'reset_semester',
      'reset_year',
      'cumulative_all',
      'cumulative_with_history',
    ];
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Kebijakan Akumulasi Poin</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Reset hanya mengubah perhitungan periode berjalan pada dashboard dan tindak lanjut tanpa menghapus histori pelanggaran maupun pembinaan.
          </p>
        </div>

        <div className="space-y-3">
          {policies.map((pol) => {
            const info = ACCUMULATION_POLICY_LABELS[pol];
            const selected = schoolSettings.accumulationPolicy === pol;
            return (
              <button
                key={pol}
                type="button"
                onClick={() => updateAccumulationPolicy(pol)}
                className={`w-full text-left p-5 rounded-xl border transition-colors ${
                  selected
                    ? 'border-[#1E3A8A] bg-sky-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-slate-900">{info.title}</span>
                  {selected && (
                    <span className="text-xs font-bold text-[#1E3A8A]">Kebijakan Aktif</span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{info.description}</p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'pengaturan-batas-poin') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Batas Poin & Rekomendasi Pembinaan
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Konfigurasi rentang poin untuk memicu notifikasi rekomendasi tindak lanjut sekolah.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setThresholds((prev) => [
                ...prev,
                {
                  id: `th-${Date.now()}`,
                  minPoints: 0,
                  maxPoints: null,
                  label: 'Kategori Baru',
                  recommendation: '',
                  level: 'peringatan',
                },
              ])
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Tambah Rentang
          </button>
        </div>

        <div className="space-y-3">
          {thresholds.map((t, idx) => (
            <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min Poin</label>
                <input
                  type="number"
                  value={t.minPoints}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, minPoints: Number(e.target.value) } : row))
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Maks (Kosong = ∞)</label>
                <input
                  type="number"
                  value={t.maxPoints ?? ''}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? { ...row, maxPoints: e.target.value === '' ? null : Number(e.target.value) }
                          : row
                      )
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Label Kategori</label>
                <input
                  type="text"
                  value={t.label}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rekomendasi Tindak Lanjut</label>
                <input
                  type="text"
                  value={t.recommendation}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, recommendation: e.target.value } : row))
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-1 flex justify-end pt-4">
                <button
                  type="button"
                  onClick={() => setThresholds((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                  title="Hapus rentang"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => updatePointThresholds(thresholds)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg"
          >
            <Save className="w-4 h-4" />
            Simpan Batas Poin
          </button>
        </div>
      </div>
    );
  }

  if (section === 'pengaturan-hapus-data') {
    const anySelected = purgeTargets.students || purgeTargets.teachers || purgeTargets.violations;
    const allSelected = purgeTargets.students && purgeTargets.teachers && purgeTargets.violations;
    const phraseValid = purgePhrase.trim().toUpperCase() === 'HAPUS';

    const selectedSummaryList = [
      purgeTargets.students ? `Data Siswa (${students.length})` : null,
      purgeTargets.teachers ? `Data Guru (${teachers.length})` : null,
      purgeTargets.violations
        ? `Data Pelanggaran (${violationRecords.length} catatan & ${violationsMaster.length} jenis)`
        : null,
    ].filter(Boolean) as string[];

    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Hapus Semua Data</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Hapus seluruh data siswa, data guru, dan data pelanggaran sekaligus secara permanen. Data kelas, tahun pelajaran, semester, dan identitas sekolah tetap dipertahankan.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-900 leading-relaxed space-y-1">
            <p className="font-bold text-sm">Peringatan: Tindakan Permanen</p>
            <p>
              Data yang sudah dihapus tidak dapat dikembalikan. Gunakan menu ini apabila Anda ingin membersihkan data lama atau data awal sebelum mengimpor data sekolah yang sebenarnya.
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Pilih Kategori Data yang Akan Dihapus
            </h3>
            <button
              type="button"
              onClick={() =>
                setPurgeTargets({
                  students: !allSelected,
                  teachers: !allSelected,
                  violations: !allSelected,
                })
              }
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              {allSelected ? 'Kosongkan Pilihan' : 'Pilih Semua Kategori'}
            </button>
          </div>

          <div className="space-y-3">
            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                purgeTargets.students
                  ? 'border-rose-300 bg-rose-50/40'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={purgeTargets.students}
                onChange={(e) =>
                  setPurgeTargets((prev) => ({ ...prev, students: e.target.checked }))
                }
                className="mt-1"
              />
              <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-[#1E3A8A] shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">Data Siswa</span>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {students.length} siswa
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Menghapus seluruh profil siswa beserta riwayat kelas, catatan pembinaan, catatan pelanggaran siswa, dan ringkasan poin siswa.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                purgeTargets.teachers
                  ? 'border-rose-300 bg-rose-50/40'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={purgeTargets.teachers}
                onChange={(e) =>
                  setPurgeTargets((prev) => ({ ...prev, teachers: e.target.checked }))
                }
                className="mt-1"
              />
              <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-[#1E3A8A] shrink-0">
                <UserSquare2 className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">Data Guru</span>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {teachers.length} guru
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Menghapus seluruh daftar guru serta melepaskan relasi wali kelas pada data kelas yang ada.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                purgeTargets.violations
                  ? 'border-rose-300 bg-rose-50/40'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={purgeTargets.violations}
                onChange={(e) =>
                  setPurgeTargets((prev) => ({ ...prev, violations: e.target.checked }))
                }
                className="mt-1"
              />
              <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-[#1E3A8A] shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">Data Pelanggaran</span>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {violationRecords.length} catatan · {violationsMaster.length} jenis
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Menghapus seluruh riwayat transaksi pelanggaran siswa, ringkasan poin pelanggaran, serta master jenis pelanggaran dan bobot poin.
                </p>
              </div>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Konfirmasi Keamanan — Ketik <code className="font-mono font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">HAPUS</code> untuk melanjutkan
              </label>
              <input
                type="text"
                value={purgePhrase}
                onChange={(e) => setPurgePhrase(e.target.value)}
                placeholder="Ketik HAPUS"
                className="w-full sm:w-64 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500">
                {anySelected
                  ? `Akan menghapus: ${selectedSummaryList.join(', ')}`
                  : 'Pilih minimal satu kategori data terlebih dahulu.'}
              </p>
              <button
                type="button"
                disabled={!anySelected || !phraseValid || purging}
                onClick={() => setPurgeConfirmOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Hapus Semua Data Terpilih
              </button>
            </div>
          </div>
        </div>

        <ConfirmModal
          open={purgeConfirmOpen}
          title="Konfirmasi Hapus Semua Data?"
          description={`Anda akan menghapus secara permanen: ${selectedSummaryList.join(', ')}. Tindakan ini tidak dapat dibatalkan.`}
          variant="danger"
          confirmLabel="Ya, Hapus Permanen"
          loading={purging}
          onCancel={() => setPurgeConfirmOpen(false)}
          onConfirm={async () => {
            setPurging(true);
            try {
              await purgeSchoolData(purgeTargets);
              setPurgeConfirmOpen(false);
              setPurgePhrase('');
            } finally {
              setPurging(false);
            }
          }}
        />
      </div>
    );
  }

  // Audit Log
  const filteredLogs = auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.module.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Audit Log Sistem</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Catatan permanen (append-only) seluruh perubahan poin, data siswa, kenaikan kelas, dan konfigurasi.
          </p>
        </div>
        <input
          type="text"
          value={auditSearch}
          onChange={(e) => setAuditSearch(e.target.value)}
          placeholder="Cari aksi, modul, atau pelaku..."
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg sm:w-72"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Waktu</th>
                <th className="py-3 px-4 font-semibold">Pengguna</th>
                <th className="py-3 px-4 font-semibold">Modul & Aksi</th>
                <th className="py-3 px-4 font-semibold">Rincian Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-400">
                    Tidak ada entri audit log.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(log.createdAt).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-slate-900">{log.actorName}</div>
                      <div className="text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-[#1E3A8A]">{log.action}</div>
                      <div className="text-slate-500">{log.module}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
