import React from 'react';
import { Menu, LogOut, Calendar, Layers } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_LABELS } from '../types/sipps';
import { ThemeToggle } from './ThemeToggle';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const { currentUser, schoolSettings, appMode, logout } = useApp();
  if (!currentUser) return null;

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0 no-print">
      {/* Left: Mobile Menu + School Name & Active Academic Period */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
            {schoolSettings.schoolName}
          </h1>
          <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-[#1E3A8A]" />
              TA {schoolSettings.activeAcademicYearName || '-'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Layers className="w-3.5 h-3.5 text-[#1E3A8A]" />
              Semester {schoolSettings.activeSemesterName || '-'}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
              {appMode === 'sandbox' ? 'Mode Lokal' : 'Database Firebase'}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Theme Toggle + User Profile + Logout */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <ThemeToggle compactOnMobile />

        <div className="hidden md:flex flex-col items-end text-right min-w-0 pl-1 border-l border-slate-200">
          <span className="text-xs font-semibold text-slate-900 truncate max-w-[180px]">
            {currentUser.displayName}
          </span>
          <span className="text-[11px] text-slate-500">
            {ROLE_LABELS[currentUser.role]}
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          title="Keluar dari sistem"
        >
          <LogOut className="w-4 h-4 text-slate-500" />
          <span className="hidden sm:inline">Keluar</span>
        </button>
      </div>
    </header>
  );
};
