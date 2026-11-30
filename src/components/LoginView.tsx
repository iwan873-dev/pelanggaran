import React, { useState } from 'react';
import {
  ShieldCheck,
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  UserCheck,
  Lock,
  User,
  Database,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_DEFAULT_CREDENTIALS, type RoleCredentialInfo } from '../data/seedData';
import { ROLE_LABELS, type UserRole } from '../types/sipps';
import { SchoolCrest } from './SchoolCrest';
import firebaseConfig from '../../firebase-applet-config.json';

export const LoginView: React.FC = () => {
  const {
    loginWithRoleCredentials,
    pendingActivationEmail,
    logout,
    schoolSettings,
  } = useApp();

  const [selectedRole, setSelectedRole] = useState<UserRole>('super_admin');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);

  const handleApplyCredential = (cred: RoleCredentialInfo) => {
    setSelectedRole(cred.role);
    setIdentifier(cred.username);
    setPassword(cred.defaultPassword);
    setErrorMessage(null);
    setNeedsEmailProviderSetup(false);
  };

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
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Institutional Visual Panel */}
      <div className="relative lg:w-1/2 min-h-[280px] lg:min-h-screen bg-[#0F172A] overflow-hidden flex flex-col justify-between p-8 lg:p-12 text-white">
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
            <span>Autentikasi Per Level Peran</span>
            <span aria-hidden="true">·</span>
            <span>Kontrol Akses Terstruktur</span>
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
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-12 overflow-y-auto">
        <div className="w-full max-w-lg space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1E3A8A]">Akses Pengguna Terotorisasi</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
                Masuk ke SIPPS
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Pilih level peran dan masukkan username atau email beserta password Anda.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md shrink-0">
              <Database className="w-3.5 h-3.5" />
              Terhubung ke Firebase
            </span>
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

          {/* Role-Based Login Form */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#1E3A8A]" />
                <span className="text-sm font-semibold text-slate-900">
                  Login Berdasarkan Level Peran
                </span>
              </div>
              <span className="text-xs font-semibold text-[#1E3A8A]">
                {ROLE_LABELS[selectedRole]}
              </span>
            </div>

            {/* Role Level Tabs */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Level Peran
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ROLE_DEFAULT_CREDENTIALS.map((cred) => {
                  const active = selectedRole === cred.role;
                  return (
                    <button
                      key={cred.role}
                      type="button"
                      onClick={() => {
                        setSelectedRole(cred.role);
                        setErrorMessage(null);
                      }}
                      className={`px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors text-center ${
                        active
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {ROLE_LABELS[cred.role]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Username atau Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Contoh: superadmin atau admin@sman1cendekia.sch.id"
                  autoComplete="username"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Masukkan password..."
                  autoComplete="current-password"
                  className="w-full pl-9 pr-10 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 space-y-2.5 text-xs text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span className="font-medium">{errorMessage}</span>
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
                        Simpan, lalu klik tombol <strong>Masuk</strong> di bawah ini lagi. Akun akan
                        otomatis terdaftar ke Firebase &amp; Firestore.
                      </li>
                    </ol>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-md transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka Pengaturan Firebase Auth
                      </a>
                      <button
                        type="button"
                        onClick={handleLocalFallback}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
                      >
                        Gunakan Mode Lokal Sementara
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? 'Memverifikasi...' : `Masuk sebagai ${ROLE_LABELS[selectedRole]}`}
            </button>
          </form>

          {/* Default Users & Passwords Reference Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1E3A8A]" />
                <span className="text-sm font-semibold text-slate-900">
                  Daftar User & Password Default
                </span>
              </div>
              <span className="text-[11px] text-slate-500">4 Level Peran</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Gunakan kredensial di bawah ini sesuai level peran yang ingin diakses, atau klik{' '}
              <strong className="text-slate-800">Isi Form</strong> untuk mengisi kolom login secara otomatis.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ROLE_DEFAULT_CREDENTIALS.map((cred) => {
                const isSelected = selectedRole === cred.role;
                return (
                  <div
                    key={cred.uid}
                    className={`p-3 rounded-lg border transition-colors flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-[#1E3A8A] bg-sky-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1E3A8A]">
                          {ROLE_LABELS[cred.role]}
                        </span>
                        <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-slate-800 truncate">
                        {cred.displayName}
                      </p>
                      <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">User:</span>
                          <code className="font-mono font-semibold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            {cred.username}
                          </code>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Password:</span>
                          <code className="font-mono font-semibold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            {cred.defaultPassword}
                          </code>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono truncate pt-0.5">
                          {cred.email}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleApplyCredential(cred)}
                      className="w-full py-1.5 text-xs font-semibold text-[#1E3A8A] bg-white hover:bg-sky-50 border border-slate-200 hover:border-[#1E3A8A]/40 rounded-md transition-colors"
                    >
                      Isi Form
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
