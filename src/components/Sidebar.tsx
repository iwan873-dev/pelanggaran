import React from 'react';
import {
  LayoutDashboard,
  Users,
  UserSquare2,
  School,
  BookOpenCheck,
  FilePlus2,
  ClipboardList,
  HeartHandshake,
  BarChart3,
  Building2,
  CalendarRange,
  CalendarClock,
  History,
  ScrollText,
  ArrowUpRight,
  UserCog,
  Layers,
  FileText,
  FileSpreadsheet,
  Shield,
  Sliders,
  Gauge,
  Activity,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canAccessMenu, type NavMenuId } from '../types/sipps';
import { SchoolCrest } from './SchoolCrest';

interface NavGroup {
  title: string;
  items: {
    id: NavMenuId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'UTAMA',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'DATA MASTER',
    items: [
      { id: 'master-siswa', label: 'Data Siswa', icon: Users },
      { id: 'master-guru', label: 'Data Guru', icon: UserSquare2 },
      { id: 'master-kelas', label: 'Data Kelas', icon: School },
      { id: 'master-pelanggaran', label: 'Jenis Pelanggaran', icon: BookOpenCheck },
    ],
  },
  {
    title: 'AKSI',
    items: [
      { id: 'transaksi-input', label: 'Input Pelanggaran', icon: FilePlus2 },
      { id: 'transaksi-data', label: 'Data Pelanggaran', icon: ClipboardList },
      { id: 'transaksi-pembinaan', label: 'Pembinaan Siswa', icon: HeartHandshake },
    ],
  },
  {
    title: 'REKAPITULASI',
    items: [
      { id: 'rekap-siswa', label: 'Rekap Poin Siswa', icon: BarChart3 },
      { id: 'rekap-kelas', label: 'Rekap Per Kelas', icon: Building2 },
      { id: 'rekap-semester', label: 'Rekap Per Semester', icon: CalendarClock },
      { id: 'rekap-tahun', label: 'Rekap Per Tahun Pelajaran', icon: CalendarRange },
      { id: 'rekap-historis', label: 'Rekap Poin Historis', icon: History },
      { id: 'rekap-riwayat', label: 'Riwayat Pelanggaran', icon: ScrollText },
    ],
  },
  {
    title: 'MANAJEMEN SISWA',
    items: [
      { id: 'manajemen-kenaikan', label: 'Kenaikan Kelas', icon: ArrowUpRight },
      { id: 'manajemen-mutasi', label: 'Mutasi Siswa', icon: UserCog },
      { id: 'manajemen-riwayat-kelas', label: 'Riwayat Kelas', icon: Layers },
    ],
  },
  {
    title: 'LAPORAN',
    items: [
      { id: 'laporan-pelanggaran', label: 'Laporan Pelanggaran', icon: FileText },
      { id: 'laporan-siswa', label: 'Laporan Per Siswa', icon: FileText },
      { id: 'laporan-kelas', label: 'Laporan Per Kelas', icon: FileText },
      { id: 'laporan-pembinaan', label: 'Laporan Pembinaan', icon: FileText },
      { id: 'laporan-export', label: 'Export PDF/Excel', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'PENGATURAN',
    items: [
      { id: 'pengaturan-pengguna', label: 'Pengguna dan Hak Akses', icon: Shield },
      { id: 'pengaturan-sekolah', label: 'Identitas Sekolah', icon: Building2 },
      { id: 'pengaturan-tahun', label: 'Tahun Pelajaran', icon: CalendarRange },
      { id: 'pengaturan-semester', label: 'Semester', icon: CalendarClock },
      { id: 'pengaturan-kebijakan', label: 'Kebijakan Akumulasi Poin', icon: Sliders },
      { id: 'pengaturan-batas-poin', label: 'Batas Poin Pembinaan', icon: Gauge },
      { id: 'pengaturan-audit', label: 'Audit Log', icon: Activity },
      { id: 'pengaturan-hapus-data', label: 'Hapus Semua Data', icon: Trash2 },
    ],
  },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { currentUser, activeMenu, setActiveMenu, schoolSettings } = useApp();
  if (!currentUser) return null;

  const content = (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-100 w-[264px] shrink-0 select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <SchoolCrest logoUrl={schoolSettings.logoUrl} schoolName={schoolSettings.schoolName} size="sm" />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white tracking-tight truncate">
              SIPPS Sekolah
            </p>
            <p className="text-[11px] text-sky-300 truncate">Tata Tertib & Pembinaan</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
          aria-label="Tutup navigasi"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) =>
            canAccessMenu(currentUser.role, item.id)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeMenu === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveMenu(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors text-left ${
                        isActive
                          ? 'bg-[#1E3A8A] text-white'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-300' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block no-print border-r border-slate-800/80">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/55" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
