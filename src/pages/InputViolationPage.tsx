import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  CheckCircle2,
  Upload,
  FilePlus2,
  Users,
  X,
  Plus,
  Check,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { matchPointThreshold } from '../utils/points';

export const InputViolationPage: React.FC = () => {
  const {
    currentUser,
    students,
    classes,
    violationsMaster,
    schoolSettings,
    pointsMap,
    createBulkViolationRecords,
    uploadFileToStorage,
    quickInputStudentId,
    clearQuickInputStudentId,
    openStudentProfile,
    notify,
  } = useApp();

  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [studentQuery, setStudentQuery] = useState('');
  const [classFilterId, setClassFilterId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const [selectedViolationId, setSelectedViolationId] = useState('');
  const [violationQuery, setViolationQuery] = useState('');
  const [showViolationDropdown, setShowViolationDropdown] = useState(false);
  const [chronology, setChronology] = useState('');
  const [location, setLocation] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const violationDropdownRef = useRef<HTMLDivElement>(null);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'Aktif'),
    [students]
  );

  const activeClasses = useMemo(
    () =>
      classes
        .filter((c) => c.isActive && c.academicYearId === schoolSettings.activeAcademicYearId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [classes, schoolSettings.activeAcademicYearId]
  );

  const activeViolations = useMemo(
    () => violationsMaster.filter((v) => v.isActive),
    [violationsMaster]
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
      if (violationDropdownRef.current && !violationDropdownRef.current.contains(e.target as Node)) {
        setShowViolationDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (quickInputStudentId) {
      const stu = students.find((s) => s.id === quickInputStudentId);
      if (stu) {
        setSelectedStudentIds((prev) => (prev.includes(stu.id) ? prev : [...prev, stu.id]));
      }
      clearQuickInputStudentId();
    }
  }, [clearQuickInputStudentId, quickInputStudentId, students]);

  const selectedStudents = useMemo(
    () =>
      selectedStudentIds
        .map((id) => students.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s)),
    [selectedStudentIds, students]
  );

  const selectedIdSet = useMemo(() => new Set(selectedStudentIds), [selectedStudentIds]);

  const selectedViolation = useMemo(
    () => violationsMaster.find((v) => v.id === selectedViolationId) || null,
    [selectedViolationId, violationsMaster]
  );

  const violationMatches = useMemo(() => {
    const q = violationQuery.trim().toLowerCase();
    if (!q) return activeViolations;
    return activeViolations.filter(
      (v) =>
        v.code.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        (v.description || '').toLowerCase().includes(q)
    );
  }, [activeViolations, violationQuery]);

  const classFilteredStudents = useMemo(() => {
    if (!classFilterId) return activeStudents;
    return activeStudents.filter((s) => s.currentClassId === classFilterId);
  }, [activeStudents, classFilterId]);

  const autocompleteMatches = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const base = classFilteredStudents;
    if (!q) return base.slice(0, 12);
    return base
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.currentClassName.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [classFilteredStudents, studentQuery]);

  const toggleStudentSelection = (studentId: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleAddClassStudents = () => {
    if (!classFilterId) return;
    const classStudents = activeStudents.filter((s) => s.currentClassId === classFilterId);
    if (classStudents.length === 0) {
      notify('error', 'Tidak ada siswa aktif pada kelas yang dipilih.');
      return;
    }
    const newIds = classStudents.map((s) => s.id).filter((id) => !selectedIdSet.has(id));
    if (newIds.length === 0) {
      notify('info', 'Seluruh siswa di kelas tersebut sudah masuk daftar.');
      return;
    }
    setSelectedStudentIds((prev) => [...prev, ...newIds]);
    notify('success', `${newIds.length} siswa ditambahkan ke daftar input.`);
  };

  const handleEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFileToStorage(file, 'evidence');
      setEvidenceUrl(url);
      notify('success', `Bukti "${file.name}" berhasil dilampirkan.`);
    } catch {
      notify('error', 'Gagal mengunggah berkas bukti.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStudents.length === 0) {
      notify('error', 'Harap pilih minimal satu siswa terlebih dahulu.');
      return;
    }
    if (!selectedViolation) {
      notify('error', 'Harap pilih jenis pelanggaran dari daftar autocomplete.');
      return;
    }

    setSubmitting(true);
    try {
      const savedCount = await createBulkViolationRecords({
        incidentDate,
        studentIds: selectedStudents.map((s) => s.id),
        violationId: selectedViolation.id,
        chronology,
        location,
        evidenceUrl,
      });
      if (savedCount > 0) {
        setSelectedStudentIds([]);
        setStudentQuery('');
        setSelectedViolationId('');
        setViolationQuery('');
        setChronology('');
        setLocation('');
        setEvidenceUrl('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">Input Pelanggaran Siswa</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Tahun Pelajaran {schoolSettings.activeAcademicYearName} · Semester{' '}
          {schoolSettings.activeSemesterName} · Pencatat: {currentUser?.displayName}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Incident Date */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Kejadian *
            </label>
            <input
              type="date"
              required
              value={incidentDate}
              onChange={(e) => setIncidentDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {/* Recorder (Read Only) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Guru Pencatat (Otomatis)
            </label>
            <input
              type="text"
              readOnly
              value={currentUser?.displayName || ''}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-700"
            />
          </div>
        </div>

        {/* Multi-Student Picker */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              Cari & Pilih Siswa (Bisa Lebih dari 1 Siswa) *
            </label>
            <span className="text-xs text-slate-500">
              Klik siswa dari daftar untuk menambah ke transaksi ini
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            {/* Search Autocomplete */}
            <div ref={dropdownRef} className="relative md:col-span-7">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentQuery}
                  onFocus={() => setShowDropdown(true)}
                  onChange={(e) => {
                    setStudentQuery(e.target.value);
                    setShowDropdown(true);
                  }}
                  placeholder="Ketik nama siswa, NIS, atau kelas..."
                  className="w-full pl-9 pr-8 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
                {studentQuery && (
                  <button
                    type="button"
                    onClick={() => setStudentQuery('')}
                    aria-label="Hapus kata kunci"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {showDropdown && (
                <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
                  <div className="px-3.5 py-2 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500 sticky top-0 border-b border-slate-100">
                    <span>Klik nama untuk memilih atau membatalkan</span>
                    <button
                      type="button"
                      onClick={() => setShowDropdown(false)}
                      className="font-semibold text-[#1E3A8A] hover:underline"
                    >
                      Selesai
                    </button>
                  </div>
                  {autocompleteMatches.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500">Siswa tidak ditemukan.</div>
                  ) : (
                    autocompleteMatches.map((s) => {
                      const isPicked = selectedIdSet.has(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleStudentSelection(s.id)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between text-sm transition-colors ${
                            isPicked ? 'bg-sky-50/90' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-semibold text-slate-900">{s.fullName}</span>
                            <span className="ml-2 text-xs text-slate-500 font-mono tabular-nums">
                              {s.nis}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-medium text-[#1E3A8A]">
                              Kelas {s.currentClassName}
                            </span>
                            {isPicked ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1E3A8A] text-white">
                                <Check className="w-3 h-3" />
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-slate-300 text-slate-500">
                                <Plus className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Optional Class Filter + Bulk Add Class */}
            <div className="md:col-span-5 flex gap-2">
              <select
                value={classFilterId}
                onChange={(e) => setClassFilterId(e.target.value)}
                aria-label="Filter berdasarkan kelas"
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white min-w-0"
              >
                <option value="">Semua Kelas</option>
                {activeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name}
                  </option>
                ))}
              </select>
              {classFilterId && (
                <button
                  type="button"
                  onClick={handleAddClassStudents}
                  className="px-3 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg whitespace-nowrap"
                >
                  + Sekelas
                </button>
              )}
            </div>
          </div>

          {/* Selected Students Summary Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1E3A8A]" />
                <span className="text-xs font-semibold text-slate-800">
                  Siswa Terpilih ({selectedStudents.length} Siswa)
                </span>
              </div>
              {selectedStudents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds([])}
                  className="text-xs font-medium text-rose-700 hover:underline whitespace-nowrap"
                >
                  Kosongkan Daftar
                </button>
              )}
            </div>

            {selectedStudents.length === 0 ? (
              <div className="px-4 py-4 text-xs text-slate-500">
                Belum ada siswa dipilih. Gunakan kolom pencarian di atas untuk memilih satu atau
                beberapa siswa sekaligus.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 bg-white max-h-64 overflow-y-auto">
                {selectedStudents.map((stu, idx) => {
                  const currentPts = pointsMap[stu.id]?.effectivePoints ?? 0;
                  const projectedPts = currentPts + (selectedViolation?.points ?? 0);
                  const projectedThreshold = matchPointThreshold(
                    projectedPts,
                    schoolSettings.pointThresholds
                  );
                  return (
                    <div
                      key={stu.id}
                      className="px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-slate-400 font-mono tabular-nums w-5">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-900 truncate">
                            {stu.fullName}
                          </span>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {stu.nis}
                          </span>
                          <span className="text-xs font-medium text-[#1E3A8A]">
                            Kelas {stu.currentClassName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <p className="text-[11px] text-slate-500">Poin Sekarang</p>
                          <p className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                            {currentPts}
                          </p>
                        </div>
                        <div className="text-right min-w-[110px]">
                          <p className="text-[11px] text-slate-500">Proyeksi Poin</p>
                          <p className="font-mono text-xs font-bold text-[#1E3A8A] tabular-nums">
                            {selectedViolation
                              ? `${projectedPts} (${projectedThreshold.label})`
                              : '-'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openStudentProfile(stu.id)}
                          className="text-xs text-[#1E3A8A] hover:underline font-medium whitespace-nowrap"
                        >
                          Riwayat
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStudentSelection(stu.id)}
                          aria-label={`Hapus ${stu.fullName}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Violation Master Autocomplete */}
        <div ref={violationDropdownRef} className="relative">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Cari & Pilih Jenis Pelanggaran (Autocomplete) *
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={violationQuery}
              onFocus={() => setShowViolationDropdown(true)}
              onChange={(e) => {
                setViolationQuery(e.target.value);
                if (selectedViolationId) setSelectedViolationId('');
                setShowViolationDropdown(true);
              }}
              placeholder="Ketik kode, nama pelanggaran, atau kategori (mis. Terlambat, Atribut, Berat)..."
              className="w-full pl-9 pr-8 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
            />
            {(violationQuery || selectedViolationId) && (
              <button
                type="button"
                onClick={() => {
                  setViolationQuery('');
                  setSelectedViolationId('');
                  setShowViolationDropdown(true);
                }}
                aria-label="Hapus pilihan pelanggaran"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {showViolationDropdown && (
            <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
              {violationMatches.length === 0 ? (
                <div className="p-3 text-xs text-slate-500">
                  Jenis pelanggaran tidak ditemukan.
                </div>
              ) : (
                violationMatches.map((v) => {
                  const isSelected = v.id === selectedViolationId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedViolationId(v.id);
                        setViolationQuery(`[${v.code}] ${v.name}`);
                        setShowViolationDropdown(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 text-sm transition-colors ${
                        isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-slate-500">
                            [{v.code}]
                          </span>
                          <span className="font-semibold text-slate-900">{v.name}</span>
                        </div>
                        {v.description && (
                          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                            {v.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-xs font-medium text-slate-600">{v.category}</span>
                        <span className="font-mono text-xs font-bold text-rose-700 tabular-nums">
                          +{v.points} poin
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-[#1E3A8A]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Auto-filled Category, Points, & Batch Info */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-sky-50/70 border border-sky-200">
          <div>
            <p className="text-[11px] font-medium text-slate-600">Kategori Pelanggaran</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {selectedViolation?.category || '-'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-600">Bobot Poin per Siswa</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-rose-700 tabular-nums">
              {selectedViolation ? `+${selectedViolation.points}` : '-'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-600">Jumlah Siswa Dicatat</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-[#1E3A8A] tabular-nums">
              {selectedStudents.length} Siswa
            </p>
          </div>
        </div>

        {/* Chronology & Location (Optional) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kronologi Kejadian (Opsional)
            </label>
            <textarea
              rows={3}
              value={chronology}
              onChange={(e) => setChronology(e.target.value)}
              placeholder="Jelaskan kronologi kejadian secara objektif dan jelas (boleh dikosongkan)..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Lokasi Kejadian (Opsional)
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Mis. Gerbang Utama, Ruang X-A, Kantin"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bukti Pendukung (Opsional)
            </label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Mengunggah...' : 'Unggah File / Foto'}</span>
                <input type="file" onChange={handleEvidenceUpload} className="hidden" />
              </label>
              {evidenceUrl && (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Terlampir
                  </span>
                  <button
                    type="button"
                    onClick={() => setEvidenceUrl('')}
                    aria-label="Hapus lampiran"
                    className="text-xs text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg disabled:opacity-60 whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            {submitting
              ? 'Menyimpan...'
              : selectedStudents.length > 1
              ? `Simpan Catatan Pelanggaran (${selectedStudents.length} Siswa)`
              : 'Simpan Catatan Pelanggaran'}
          </button>
        </div>
      </form>
    </div>
  );
};

