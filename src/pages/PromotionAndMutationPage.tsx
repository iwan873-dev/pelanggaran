import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, RotateCcw, CheckSquare, Square, Users, Layers } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavMenuId, PromotionTransaction } from '../types/sipps';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatIndonesianDate } from '../utils/points';

interface PromotionAndMutationPageProps {
  section: Extract<NavMenuId, 'manajemen-kenaikan' | 'manajemen-riwayat-kelas'>;
}

interface ClassMappingRow {
  id: string;
  sourceClassId: string;
  targetClassId: string;
}

export const PromotionAndMutationPage: React.FC<PromotionAndMutationPageProps> = ({ section }) => {
  const {
    academicYears,
    classes,
    students,
    classHistories,
    promotionTransactions,
    schoolSettings,
    executeMassPromotion,
    executeManualPromotion,
    revertPromotionTransaction,
    openStudentProfile,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'massal' | 'manual'>('massal');

  const [sourceYearId, setSourceYearId] = useState(
    schoolSettings.activeAcademicYearId || academicYears[0]?.id || ''
  );
  const [targetYearId, setTargetYearId] = useState(
    academicYears.find((y) => !y.isActive && y.status === 'Mendatang')?.id ||
      academicYears[0]?.id ||
      ''
  );

  // Multi-rombel mass promotion mappings
  const [mappings, setMappings] = useState<ClassMappingRow[]>([
    {
      id: 'map-1',
      sourceClassId: classes.find((c) => c.name === 'X-A')?.id || classes[0]?.id || '',
      targetClassId: classes.find((c) => c.name === 'XI-A')?.id || classes[1]?.id || '',
    },
  ]);

  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [massNotes, setMassNotes] = useState('');
  const [confirmMassOpen, setConfirmMassOpen] = useState(false);

  // Manual promotion / graduation state
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualStatus, setManualStatus] = useState<'Naik Kelas' | 'Tinggal Kelas' | 'Lulus'>(
    'Naik Kelas'
  );
  const [manualTargetClassId, setManualTargetClassId] = useState('');
  const [manualNotes, setManualNotes] = useState('');

  const [revertTarget, setRevertTarget] = useState<PromotionTransaction | null>(null);
  const [historyFilterStudent, setHistoryFilterStudent] = useState('');

  const effectiveSourceYearId =
    sourceYearId || schoolSettings.activeAcademicYearId || academicYears[0]?.id || '';
  const effectiveTargetYearId =
    targetYearId ||
    academicYears.find((y) => !y.isActive && y.status === 'Mendatang')?.id ||
    academicYears[0]?.id ||
    '';
  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'Aktif'),
    [students]
  );
  const effectiveManualStudentId =
    manualStudentId && students.some((s) => s.id === manualStudentId)
      ? manualStudentId
      : activeStudents[0]?.id || students[0]?.id || '';
  const effectiveManualTargetClassId =
    manualTargetClassId && classes.some((c) => c.id === manualTargetClassId)
      ? manualTargetClassId
      : classes[0]?.id || '';

  const activeStudentsByClass = useMemo(() => {
    const map: Record<string, typeof students> = {};
    for (const m of mappings) {
      map[m.id] = students.filter(
        (s) => s.currentClassId === m.sourceClassId && s.status === 'Aktif'
      );
    }
    return map;
  }, [mappings, students]);

  const totalSelectedCount = useMemo(() => {
    let count = 0;
    for (const m of mappings) {
      const list = activeStudentsByClass[m.id] || [];
      for (const s of list) {
        if (selectedMap[`${m.id}:${s.id}`]) count += 1;
      }
    }
    return count;
  }, [activeStudentsByClass, mappings, selectedMap]);

  const handleSelectAllForMapping = (mapRowId: string, select: boolean) => {
    const list = activeStudentsByClass[mapRowId] || [];
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const s of list) {
        next[`${mapRowId}:${s.id}`] = select;
      }
      return next;
    });
  };

  const handleAddMappingRow = () => {
    setMappings((prev) => [
      ...prev,
      {
        id: `map-${Date.now()}`,
        sourceClassId: classes[0]?.id || '',
        targetClassId: classes[1]?.id || classes[0]?.id || '',
      },
    ]);
  };

  const handleConfirmMassPromotion = async () => {
    if (!effectiveSourceYearId || !effectiveTargetYearId) {
      notify('error', 'Pilih tahun pelajaran asal dan tujuan.');
      return;
    }
    const payloadMappings = mappings
      .map((m) => ({
        sourceClassId: m.sourceClassId,
        targetClassId: m.targetClassId,
        studentIds: (activeStudentsByClass[m.id] || [])
          .filter((s) => selectedMap[`${m.id}:${s.id}`])
          .map((s) => s.id),
      }))
      .filter((m) => m.studentIds.length > 0);

    await executeMassPromotion({
      sourceAcademicYearId: effectiveSourceYearId,
      targetAcademicYearId: effectiveTargetYearId,
      mappings: payloadMappings,
      notes: massNotes,
    });
    setConfirmMassOpen(false);
    setSelectedMap({});
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveManualStudentId) {
      notify('error', 'Pilih siswa terlebih dahulu.');
      return;
    }
    await executeManualPromotion({
      sourceAcademicYearId: effectiveSourceYearId,
      targetAcademicYearId: effectiveTargetYearId,
      studentId: effectiveManualStudentId,
      actionStatus: manualStatus,
      targetClassId:
        manualStatus === 'Naik Kelas' || manualStatus === 'Tinggal Kelas'
          ? effectiveManualTargetClassId
          : undefined,
      notes: manualNotes,
    });
    setManualNotes('');
  };

  if (section === 'manajemen-riwayat-kelas') {
    const q = historyFilterStudent.trim().toLowerCase();
    const filteredHistories = classHistories.filter(
      (ch) =>
        !q ||
        (ch.studentName || '').toLowerCase().includes(q) ||
        ch.className.toLowerCase().includes(q)
    );

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Riwayat Kelas & Log Transaksi Kenaikan
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Pelacakan penempatan kelas X–XII secara permanen serta pemulihan transaksi jika terjadi kesalahan.
          </p>
        </div>

        {/* Promotion Transaction History with Revert */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Log Transaksi Kenaikan Kelas & Mutasi ({promotionTransactions.length})
          </h3>
          {promotionTransactions.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">Belum ada transaksi kenaikan kelas yang diproses.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Tanggal</th>
                    <th className="py-2 px-3 font-semibold">Metode</th>
                    <th className="py-2 px-3 font-semibold">Jumlah Siswa</th>
                    <th className="py-2 px-3 font-semibold">Keterangan</th>
                    <th className="py-2 px-3 font-semibold">Status</th>
                    <th className="py-2 pl-3 font-semibold text-right">Pemulihan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {promotionTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-600 tabular-nums">
                        {formatIndonesianDate(tx.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-slate-800">{tx.type}</td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{tx.itemCount} siswa</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">{tx.notes || '-'}</td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-slate-800">{tx.status}</td>
                      <td className="py-2.5 pl-3 text-right">
                        {tx.status === 'Selesai' && (
                          <button
                            type="button"
                            onClick={() => setRevertTarget(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Batalkan
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Full Class History Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Riwayat Penempatan Kelas Siswa ({filteredHistories.length})
            </h3>
            <input
              type="text"
              value={historyFilterStudent}
              onChange={(e) => setHistoryFilterStudent(e.target.value)}
              placeholder="Filter nama siswa atau kelas..."
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg sm:w-64"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3 font-semibold">NIS</th>
                  <th className="py-2 px-3 font-semibold">Nama Siswa</th>
                  <th className="py-2 px-3 font-semibold">Tahun Pelajaran</th>
                  <th className="py-2 px-3 font-semibold">Kelas</th>
                  <th className="py-2 pl-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistories.map((ch) => (
                  <tr key={ch.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-600 tabular-nums">
                      {ch.studentNis || '-'}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => openStudentProfile(ch.studentId)}
                        className="font-semibold text-[#1E3A8A] hover:underline text-left"
                      >
                        {ch.studentName || ch.studentId}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{ch.academicYearName || ch.academicYearId}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      {ch.className} ({ch.gradeLevel})
                    </td>
                    <td className="py-2.5 pl-3 text-xs text-slate-700">{ch.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <ConfirmModal
          open={Boolean(revertTarget)}
          title="Batalkan Transaksi Kenaikan Kelas?"
          description="Kelas seluruh siswa dalam transaksi ini akan dikembalikan ke kelas sebelumnya dan histori transaksi ditandai Dibatalkan."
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
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Manajemen Kenaikan Kelas
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            ID siswa, NIS, riwayat pelanggaran, dan pembinaan tetap terjaga saat siswa naik kelas atau lulus.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('massal')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'massal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Kenaikan Massal
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'manual' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Perorangan / Kelulusan
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            Tahun Pelajaran Tujuan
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

      {tab === 'massal' ? (
        <div className="space-y-4">
          {mappings.map((m, idx) => {
            const list = activeStudentsByClass[m.id] || [];
            const selectedInRow = list.filter((s) => selectedMap[`${m.id}:${s.id}`]).length;
            return (
              <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-bold text-[#1E3A8A]">Rombel #{idx + 1}</span>
                    <select
                      value={m.sourceClassId}
                      onChange={(e) =>
                        setMappings((prev) =>
                          prev.map((row) =>
                            row.id === m.id ? { ...row, sourceClassId: e.target.value } : row
                          )
                        )
                      }
                      className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Asal: {c.name}
                        </option>
                      ))}
                    </select>
                    <ArrowRightLeft className="w-4 h-4 text-slate-400" />
                    <select
                      value={m.targetClassId}
                      onChange={(e) =>
                        setMappings((prev) =>
                          prev.map((row) =>
                            row.id === m.id ? { ...row, targetClassId: e.target.value } : row
                          )
                        )
                      }
                      className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Tujuan: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectAllForMapping(m.id, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      Pilih Semua ({list.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAllForMapping(m.id, false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-lg"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Kosongkan
                    </button>
                  </div>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">Tidak ada siswa aktif di kelas asal ini.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {list.map((s) => {
                      const checked = Boolean(selectedMap[`${m.id}:${s.id}`]);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#1E3A8A] bg-sky-50/60'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({
                                ...prev,
                                [`${m.id}:${s.id}`]: e.target.checked,
                              }))
                            }
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{s.fullName}</p>
                            <p className="font-mono text-slate-500">{s.nis}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs text-slate-500">
                  Terpilih pada rombel ini: <span className="font-mono font-bold text-slate-900">{selectedInRow}</span> siswa
                </p>
              </div>
            );
          })}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleAddMappingRow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
              >
                <Layers className="w-4 h-4" />
                Tambah Pemetaan Rombel
              </button>
              <input
                type="text"
                value={massNotes}
                onChange={(e) => setMassNotes(e.target.value)}
                placeholder="Catatan batch kenaikan kelas (opsional)..."
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg sm:w-64"
              />
            </div>

            <button
              type="button"
              onClick={() => setConfirmMassOpen(true)}
              disabled={totalSelectedCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg disabled:opacity-50"
            >
              <Users className="w-4 h-4" />
              Proses Kenaikan ({totalSelectedCount} Siswa)
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleManualSubmit} className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Proses Kenaikan Kelas / Kelulusan Perorangan
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Siswa *</label>
            <select
              required
              value={effectiveManualStudentId}
              onChange={(e) => setManualStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} — NIS {s.nis} (Saat ini: {s.currentClassName} · {s.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status Keputusan *</label>
              <select
                value={manualStatus}
                onChange={(e) =>
                  setManualStatus(
                    e.target.value as 'Naik Kelas' | 'Tinggal Kelas' | 'Lulus'
                  )
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Naik Kelas">Naik Kelas</option>
                <option value="Tinggal Kelas">Tinggal Kelas</option>
                <option value="Lulus">Lulus</option>
              </select>
            </div>

            {(manualStatus === 'Naik Kelas' || manualStatus === 'Tinggal Kelas') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas Tujuan *</label>
                <select
                  required
                  value={effectiveManualTargetClassId}
                  onChange={(e) => setManualTargetClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Tingkat {c.gradeLevel})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
            <input
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Catatan kenaikan kelas atau keterangan kelulusan..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg"
            >
              Simpan Perubahan Status Siswa
            </button>
          </div>
        </form>
      )}

      <ConfirmModal
        open={confirmMassOpen}
        title="Konfirmasi Kenaikan Kelas Massal"
        description={`Anda akan memproses kenaikan kelas untuk ${totalSelectedCount} siswa. Seluruh riwayat kelas lama, pelanggaran, dan poin historis akan tetap tersimpan.`}
        confirmLabel="Ya, Proses Sekarang"
        onCancel={() => setConfirmMassOpen(false)}
        onConfirm={handleConfirmMassPromotion}
      />
    </div>
  );
};
