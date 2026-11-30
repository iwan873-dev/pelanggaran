import React, { useState } from 'react';
import {
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  User,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_LABELS, type UserRole } from '../types/sipps';
import { SchoolCrest } from './SchoolCrest';
import { ThemeToggle } from './ThemeToggle';
import firebaseConfig from '../../firebase-applet-config.json';

const ROLE_OPTIONS: Array<{ role: UserRole; label: string; hint: string }> = [
  {
    role: 'super_admin',
    label: ROLE_LABELS.super_admin,
    hint: 'Akses penuh manajemen data master, siswa, dan pengaturan sistem.',
  },
  {
    role: 'admin_kesiswaan',
    label: ROLE_LABELS.admin_kesiswaan,
    hint: 'Kelola catatan pelanggaran, pembinaan siswa, dan laporan sekolah.',
  },
  {
    role: 'guru',
    label: ROLE_LABELS.guru,
    hint: 'Catat pelanggaran siswa baru dan pantau riwayat pelanggaran.',
  },
  {
    role: 'wali_kelas',
    label: ROLE_LABELS.wali_kelas,
    hint: 'Pantau siswa kelas binaan, poin kedisiplinan, dan pembinaan.',
  },
];

export const LoginView: React.FC = () => {
  const {
    loginWithRoleCredentials,
    pendingActivationEmail,
    logout,
    schoolSettings,
  } = useApp();

  const [selectedRole, setSelectedRole] = useState<UserRole>('guru');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);

  const activeRoleOption =
    ROLE_OPTIONS.find((item) => item.role === selectedRole) || ROLE_OPTIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNeedsEmailProviderSetup(false);
    setSubmitting(true);
    try {
      const res = await loginWithRoleCredentials({
        identifier,
        password,
        role: selectedRole,
        mode: 'firebase',
      });
      if (!res.ok) {
        if (res.needsEmailProviderSetup) {
          setNeedsEmailProviderSetup(true);
        }
        if (res.error) {
          setErrorMessage(res.error);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLocalFallback = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await loginWithRoleCredentials({
        identifier,
        password,
        role: selectedRole,
        mode: 'local',
      });
      if (!res.ok && res.error) {
        setErrorMessage(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
      <div className="w-full max-w-[500px] mx-auto flex justify-end pb-2">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-[500px] mx-auto my-auto space-y-6">
        {/* Institutional Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <SchoolCrest
            logoUrl={schoolSettings.logoUrl}
            schoolName={schoolSettings.schoolName}
            size="lg"
          />
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight leading-snug text-[#1E3A8A]">
              <span className="block">Sistem Informasi</span>
              <span className="block">Poin Pelanggaran Siswa</span>
            </h1>
            <p className="mt-1.5 font-display text-base sm:text-lg font-bold text-slate-900 text-balance">
              {schoolSettings.schoolName}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              NPSN {schoolSettings.npsn}
              <span aria-hidden="true" className="mx-2">·</span>
              Tahun Pelajaran {schoolSettings.activeAcademicYearName || '2025/2026'}
            </p>
          </div>
        </div>

        {/* Pending Activation Notice */}
        {pendingActivationEmail && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">
              <p className="font-semibold">Akun Menunggu Aktivasi Admin</p>
              <p className="mt-1 text-xs leading-relaxed">
                Email <span className="font-mono">{pendingActivationEmail}</span> telah tercatat, namun
                belum diaktifkan oleh Admin sekolah.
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

        {/* Refined Login Card */}
        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Masuk ke SIPPS
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Sistem Informasi Poin Pelanggaran Siswa
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Role Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Pilih Peran Pengguna
              </label>
              <div
                role="tablist"
                aria-label="Level peran pengguna"
                className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl"
              >
                {ROLE_OPTIONS.map((item) => {
                  const active = selectedRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedRole(item.role);
                        setErrorMessage(null);
                        setNeedsEmailProviderSetup(false);
                      }}
                      className={`px-2 py-2 text-xs font-semibold rounded-lg transition-all text-center whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                {activeRoleOption.hint}
              </p>
            </div>

            {/* Username or Email */}
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Username atau Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Masukkan username atau email"
                  autoComplete="username"
                  className="w-full h-11 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 border border-slate-200 rounded-xl bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15 focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Masukkan password Anda"
                  autoComplete="current-password"
                  className="w-full h-11 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 border border-slate-200 rounded-xl bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15 focus:border-[#1E3A8A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Error & Optional Firebase Setup Helper */}
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5 text-xs text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span className="font-medium leading-relaxed">{errorMessage}</span>
                </div>

                {needsEmailProviderSetup && (
                  <div className="pt-2 border-t border-rose-200/80 space-y-2 text-slate-700">
                    <p className="font-semibold text-slate-900">
                      Langkah Aktivasi Database Firebase Auth:
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed">
                      <li>
                        Buka Firebase Console &rarr; <strong>Authentication</strong> &rarr;{' '}
                        <strong>Sign-in method</strong>.
                      </li>
                      <li>
                        Klik <strong>Add new provider</strong> lalu pilih{' '}
                        <strong>Email/Password</strong> dan aktifkan (<strong>Enable</strong>).
                      </li>
                      <li>
                        Simpan, lalu klik tombol <strong>Masuk</strong> di bawah ini lagi.
                      </li>
                    </ol>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka Pengaturan Firebase Auth
                      </a>
                      <button
                        type="button"
                        onClick={handleLocalFallback}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                      >
                        Gunakan Mode Lokal Sementara
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? 'Memverifikasi...' : `Masuk sebagai ${activeRoleOption.label}`}
            </button>
          </form>
        </div>

        {/* Quiet Institutional Footer */}
        <p className="text-center text-xs text-slate-400">
          {schoolSettings.schoolName} &middot; Portal Kedisiplinan &amp; Pembinaan Siswa
        </p>
      </div>
    </div>
  );
};
