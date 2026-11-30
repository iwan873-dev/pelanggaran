import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, RotateCcw, Search, UserCheck, UserMinus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PromotionTransaction } from '../types/sipps';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatIndonesianDate } from '../utils/points';

type MutationType = 'Pindah Sekolah' | 'Pindah Kelas';

export const MutationPage: React.FC = () => {
  const {
    academicYears,
    classes,
    students,
    classHistories,
    promotionTransactions,
    schoolSettings,
    executeManualPromotion,
    revertPromotionTransaction,
    openStudentProfile,
    notify,
  } = useApp();

  const [sourceYearId, setSourceYearId] = useState(
    schoolSettings.activeAcademicYearId || academicYears[0]?.id || ''
  );
  const [targetYearId, setTargetYearId] = useState(
    schoolSettings.activeAcademicYearId ||
      academicYears.find((y) => y.isActive)?.id ||
      academicYears[0]?.id ||
      ''
  );

  const [studentQuery, setStudentQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const [mutationType, setMutationType] = useState<MutationType>('Pindah Sekolah');
  const [targetClassId, setTargetClassId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [historyFilter, setHistoryFilter] = useState('');
  const [revertTarget, setRevertTarget] = useState<PromotionTransaction | null>(null);

  const effectiveSourceYearId =
    sourceYearId || schoolSettings.activeAcademicYearId || academicYears[0]?.id || '';
  const effectiveTargetYearId =
    targetYearId ||
    schoolSettings.activeAcademicYearId ||
    academicYears.find((y) => y.isActive)?.id ||
    academicYears[0]?.id ||
    '';

  const eligibleStudents = useMemo(
    () => students.filter((s) => s.status === 'Aktif'),
    [students]
  );

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [selectedStudentId, students]
  );

  const filteredStudentSuggestions = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const list = q
      ? eligibleStudents.filter(
          (s) =>
            s.fullName.toLowerCase().includes(q) ||
            s.nis.toLowerCase().includes(q) ||
            s.currentClassName.toLowerCase().includes(q)
        )
      : eligibleStudents;
    return list.slice(0, 12);
  }, [eligibleStudents, studentQuery]);

  const effectiveTargetClassId = useMemo(() => {
    if (targetClassId && classes.some((c) => c.id === targetClassId)) {
      return targetClassId;
    }
    const fallback = classes.find((c) => c.id !== selectedStudent?.currentClassId);
    return fallback?.id || classes[0]?.id || '';
  }, [classes, selectedStudent?.currentClassId, targetClassId]);

  const mutationLogs = useMemo(() => {
    const txMap = new Map(promotionTransactions.map((tx) => [tx.id, tx]));
    return classHistories
      .filter((ch) => {
        if (ch.status === 'Pindah Sekolah') return true;
        const tx = ch.promotionTransactionId ? txMap.get(ch.promotionTransactionId) : undefined;
        return Boolean(tx?.notes?.startsWith('[Mutasi Pindah Kelas]'));
      })
      .map((ch) => {
        const tx = ch.promotionTransactionId ? txMap.get(ch.promotionTransactionId) : undefined;
        return {
          history: ch,
          transaction: tx,
        };
      });
  }, [classHistories, promotionTransactions]);

  const filteredMutationLogs = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return mutationLogs;
    return mutationLogs.filter(
      ({ history, transaction }) =>
        (history.studentName || '').toLowerCase().includes(q) ||
        (history.studentNis || '').toLowerCase().includes(q) ||
        history.className.toLowerCase().includes(q) ||
        (transaction?.notes || '').toLowerCase().includes(q)
    );
  }, [historyFilter, mutationLogs]);

  const mutatedStudentsCount = useMemo(
    () => students.filter((s) => s.status === 'Pindah').length,
    [students]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) {
      notify('error', 'Pilih siswa yang akan dimutasi terlebih dahulu.');
      return;
    }
    if (!effectiveSourceYearId || !effectiveTargetYearId) {
      notify('error', 'Pilih tahun pelajaran asal dan tujuan.');
      return;
    }
    if (mutationType === 'Pindah Kelas') {
      if (!effectiveTargetClassId || effectiveTargetClassId === selectedStudent.currentClassId) {
        notify('error', 'Pilih kelas tujuan yang berbeda dari kelas siswa saat ini.');
        return;
      }
    }
    setConfirmOpen(true);
  };

  const handleConfirmMutation = async () => {
    if (!selectedStudent) return;
    setSubmitting(true);
    try {
      if (mutationType === 'Pindah Sekolah') {
        await executeManualPromotion({
          sourceAcademicYearId: effectiveSourceYearId,
          targetAcademicYearId: effectiveTargetYearId,
          studentId: selectedStudent.id,
          actionStatus: 'Pindah Sekolah',
          notes: notes.trim() || `Mutasi keluar (Pindah Sekolah): ${selectedStudent.fullName}`,
        });
      } else {
        const dstClass = classes.find((c) => c.id === effectiveTargetClassId);
        const cleanNote = notes.trim();
        await executeManualPromotion({
          sourceAcademicYearId: effectiveSourceYearId,
          targetAcademicYearId: effectiveTargetYearId,
          studentId: selectedStudent.id,
          actionStatus: 'Naik Kelas',
          targetClassId: effectiveTargetClassId,
          notes: cleanNote
            ? `[Mutasi Pindah Kelas] ${selectedStudent.currentClassName} → ${dstClass?.name || ''} (${cleanNote})`
            : `[Mutasi Pindah Kelas] ${selectedStudent.currentClassName} → ${dstClass?.name || ''}`,
        });
      }
      setConfirmOpen(false);
      setSelectedStudentId('');
      setStudentQuery('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const targetClassObj = classes.find((c) => c.id === effectiveTargetClassId);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Mutasi Siswa</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Pencatatan siswa pindah sekolah maupun perpindahan kelas internal tanpa menghapus riwayat pelanggaran dan pembinaan.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-right">
            <p className="text-[11px] font-medium text-slate-500">Siswa Berstatus Pindah</p>
            <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {mutatedStudentsCount} siswa
            </p>
          </div>
        </div>
      </div>

      {/* Mutation Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-[#1E3A8A]">
            {mutationType === 'Pindah Sekolah' ? (
              <UserMinus className="w-4 h-4" />
            ) : (
              <ArrowRightLeft className="w-4 h-4" />
            )}
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Formulir Mutasi Siswa
            </h3>
            <p className="text-xs text-slate-500">
              Pilih siswa aktif, jenis mutasi, serta keterangan atau nomor surat mutasi.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tahun Pelajaran Asal
            </label>
            <select
              value={effectiveSourceYearId}
              onChange={(e) => setSourceYearId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  TA {y.name} ({y.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tahun Pelajaran Berlaku
            </label>
            <select
              value={effectiveTargetYearId}
              onChange={(e) => setTargetYearId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  TA {y.name} ({y.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Autocomplete Student Picker */}
        <div className="relative">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Cari & Pilih Siswa Aktif *
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={
                selectedStudent
                  ? `${selectedStudent.fullName} — NIS ${selectedStudent.nis} (${selectedStudent.currentClassName})`
                  : studentQuery
              }
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSelectedStudentId('');
                setStudentQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Ketik nama siswa, NIS, atau kelas..."
              className="w-full pl-9 pr-9 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
            />
            {(selectedStudent || studentQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStudentId('');
                  setStudentQuery('');
                  setDropdownOpen(true);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                aria-label="Hapus pilihan siswa"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {dropdownOpen && !selectedStudent && (
            <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
              {filteredStudentSuggestions.length === 0 ? (
                <p className="px-3.5 py-3 text-xs text-slate-400">
                  Tidak ada siswa aktif yang cocok dengan pencarian.
                </p>
              ) : (
                filteredStudentSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedStudentId(s.id);
                      setStudentQuery(s.fullName);
                      setDropdownOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{s.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono">NIS {s.nis}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded shrink-0">
                      {s.currentClassName}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {selectedStudent && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <UserCheck className="w-4 h-4 text-[#1E3A8A]" />
                <span>
                  Siswa terpilih:{' '}
                  <strong className="text-slate-900">{selectedStudent.fullName}</strong> (NIS{' '}
                  <span className="font-mono">{selectedStudent.nis}</span>)
                </span>
              </div>
              <span className="text-slate-600">
                Kelas saat ini: <strong className="text-slate-900">{selectedStudent.currentClassName}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Mutation Type & Optional Target Class */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Jenis Mutasi *
            </label>
            <select
              value={mutationType}
              onChange={(e) => setMutationType(e.target.value as MutationType)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Pindah Sekolah">Mutasi Keluar (Pindah Sekolah)</option>
              <option value="Pindah Kelas">Mutasi Internal (Pindah Kelas / Rombel)</option>
            </select>
          </div>

          {mutationType === 'Pindah Kelas' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kelas Tujuan *
              </label>
              <select
                required
                value={effectiveTargetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {classes.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    disabled={c.id === selectedStudent?.currentClassId}
                  >
                    {c.name} (Tingkat {c.gradeLevel})
                    {c.id === selectedStudent?.currentClassId ? ' — Kelas Saat Ini' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dampak Status Siswa
              </label>
              <div className="px-3 py-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg">
                Status siswa berubah menjadi <strong className="text-slate-900">Pindah</strong> dan tidak lagi aktif pada absensi kelas berjalan.
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nomor Surat / Alasan Mutasi
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: No. Surat 421/108/2026 — Pindah domisili orang tua ke Bandung"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={!selectedStudent || submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg disabled:opacity-50"
          >
            {mutationType === 'Pindah Sekolah' ? (
              <UserMinus className="w-4 h-4" />
            ) : (
              <ArrowRightLeft className="w-4 h-4" />
            )}
            Proses Mutasi Siswa
          </button>
        </div>
      </form>

      {/* Mutation History Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Riwayat Mutasi Siswa ({filteredMutationLogs.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar siswa yang telah diproses mutasi pindah sekolah maupun pindah kelas internal.
            </p>
          </div>
          <input
            type="text"
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            placeholder="Cari nama, NIS, atau keterangan..."
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg sm:w-64"
          />
        </div>

        {filteredMutationLogs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Belum ada data mutasi siswa yang tercatat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Tanggal</th>
                  <th className="py-2 px-3 font-semibold">NIS</th>
                  <th className="py-2 px-3 font-semibold">Nama Siswa</th>
                  <th className="py-2 px-3 font-semibold">Jenis / Tujuan</th>
                  <th className="py-2 px-3 font-semibold">Keterangan</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                  <th className="py-2 pl-3 font-semibold text-right">Pemulihan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMutationLogs.map(({ history, transaction }) => {
                  const isReverted = transaction?.status === 'Dibatalkan';
                  const isInternalMove = transaction?.notes?.startsWith('[Mutasi Pindah Kelas]');
                  return (
                    <tr key={history.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatIndonesianDate(history.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 tabular-nums">
                        {history.studentNis || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(history.studentId)}
                          className="font-semibold text-[#1E3A8A] hover:underline text-left"
                        >
                          {history.studentName || history.studentId}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-slate-800">
                        {isInternalMove ? `Pindah Kelas → ${history.className}` : 'Pindah Sekolah'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 max-w-xs truncate">
                        {transaction?.notes || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-semibold ${
                            isReverted
                              ? 'bg-slate-100 text-slate-500'
                              : isInternalMove
                              ? 'bg-sky-50 text-[#1E3A8A]'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isReverted ? 'Dibatalkan' : 'Selesai'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        {transaction && transaction.status === 'Selesai' && (
                          <button
                            type="button"
                            onClick={() => setRevertTarget(transaction)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Batalkan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Modals */}
      <ConfirmModal
        open={confirmOpen}
        title={
          mutationType === 'Pindah Sekolah'
            ? 'Konfirmasi Mutasi Pindah Sekolah'
            : 'Konfirmasi Mutasi Pindah Kelas'
        }
        description={
          selectedStudent
            ? mutationType === 'Pindah Sekolah'
              ? `Siswa ${selectedStudent.fullName} (kelas ${selectedStudent.currentClassName}) akan diubah statusnya menjadi Pindah. Riwayat pelanggaran dan pembinaan tetap tersimpan.`
              : `Siswa ${selectedStudent.fullName} akan dipindahkan dari kelas ${selectedStudent.currentClassName} ke kelas ${targetClassObj?.name || '-'}.`
            : ''
        }
        variant={mutationType === 'Pindah Sekolah' ? 'danger' : 'primary'}
        confirmLabel="Ya, Proses Mutasi"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmMutation}
      />

      <ConfirmModal
        open={Boolean(revertTarget)}
        title="Batalkan Transaksi Mutasi?"
        description="Status dan kelas siswa pada transaksi mutasi ini akan dikembalikan ke kondisi sebelumnya."
        variant="danger"
        confirmLabel="Ya, Batalkan & Pulihkan"
        onCancel={() => setRevertTarget(null)}
        onConfirm={async () => {
          if (revertTarget) {
            await revertPromotionTransaction(revertTarget);
            setRevertTarget(null);
          }
        }}
      />
    </div>
  );
};
