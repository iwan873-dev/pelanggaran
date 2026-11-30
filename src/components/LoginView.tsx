import React from 'react';
import { ShieldCheck, LogIn, UserCheck, AlertCircle, Database } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SANDBOX_USERS } from '../data/seedData';
import { ROLE_LABELS } from '../types/sipps';
import { SchoolCrest } from './SchoolCrest';

export const LoginView: React.FC = () => {
  const {
    loginWithGoogle,
    loginSandboxUser,
    pendingActivationEmail,
    logout,
    schoolSettings,
  } = useApp();

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Institutional Visual Panel */}
      <div className="relative lg:w-1/2 min-h-[300px] lg:min-h-screen bg-[#0F172A] overflow-hidden flex flex-col justify-between p-8 lg:p-12 text-white">
        <img
          src="/src/assets/images/login_campus_backdrop_1796003875263.jpg"
          alt="Lingkungan sekolah yang tertib dan disiplin"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/55 to-[#0F172A]/65" />

        <div className="relative z-10 flex items-center gap-3.5">
          <SchoolCrest logoUrl={schoolSettings.logoUrl} schoolName={schoolSettings.schoolName} size="lg" />
          <div>
            <p className="text-xs font-medium tracking-wide text-sky-200">
              Portal Kedisiplinan Sekolah
            </p>
            <h2 className="font-display text-lg font-bold text-white leading-tight">
              {schoolSettings.schoolName}
            </h2>
          </div>
        </div>

        <div className="relative z-10 max-w-xl my-auto py-8">
          <h1 className="font-display text-3xl lg:text-4xl font-bold leading-tight text-balance">
            Sistem Informasi Poin Pelanggaran Siswa
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-200 leading-relaxed max-w-lg">
            Platform terpadu untuk pencatatan tata tertib, perhitungan akumulasi poin lintas tahun pelajaran,
            pendampingan pembinaan siswa, kenaikan kelas massal, serta pelaporan resmi sekolah.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-sky-100">
            <span>Terintegrasi Firebase Firestore</span>
            <span aria-hidden="true">·</span>
            <span>Kontrol Akses Berbasis Peran</span>
            <span aria-hidden="true">·</span>
            <span>Histori Siswa Permanen</span>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300 flex items-center justify-between border-t border-white/15 pt-4">
          <span>NPSN {schoolSettings.npsn}</span>
          <span>Tahun Pelajaran {schoolSettings.activeAcademicYearName || '2025/2026'}</span>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#1E3A8A]">Akses Pengguna Terotorisasi</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
              Masuk ke SIPPS
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Gunakan akun Google sekolah yang terdaftar atau pilih akun simulasi untuk pengujian fitur.
            </p>
          </div>

          {pendingActivationEmail && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-900">
                <p className="font-semibold">Akun Menunggu Aktivasi Admin</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Email <span className="font-mono">{pendingActivationEmail}</span> telah tercatat, namun
                  belum diaktifkan atau belum diberikan peran oleh Super Admin sekolah.
                </p>
                <button
                  type="button"
                  onClick={logout}
                  className="mt-2 text-xs font-semibold text-amber-800 underline hover:text-amber-950"
                >
                  Keluar dari akun ini
                </button>
              </div>
            </div>
          )}

          {/* Production Firebase Google Sign-In */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#1E3A8A]" />
                <span className="text-sm font-semibold text-slate-900">Database Produksi (Firebase)</span>
              </div>
              <span className="text-xs text-slate-500">Google Auth</span>
            </div>

            <button
              type="button"
              onClick={loginWithGoogle}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Masuk dengan Akun Google Sekolah
            </button>

            <p className="text-xs text-slate-500 leading-relaxed">
              Seluruh perubahan pada mode produksi tersimpan permanen di Cloud Firestore sesuai hak akses peran masing-masing.
            </p>
          </div>

          {/* Isolated Sandbox Testing Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-700" />
                <span className="text-sm font-semibold text-slate-900">
                  Mode Pengujian Lokal (Data Simulasi)
                </span>
              </div>
              <span className="text-xs text-slate-500">Terpisah dari Produksi</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Gunakan akun simulasi di bawah untuk menguji alur kerja 4 peran pengguna secara langsung di browser tanpa mengubah database produksi.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SANDBOX_USERS.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => loginSandboxUser(u.uid)}
                  className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#1E3A8A] hover:bg-sky-50/50 transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E3A8A]">
                      {ROLE_LABELS[u.role]}
                    </span>
                    <UserCheck className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1E3A8A]" />
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-800 truncate">{u.displayName}</p>
                  <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
