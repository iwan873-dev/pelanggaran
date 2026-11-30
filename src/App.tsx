import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { TeachersAndClassesPage } from './pages/TeachersAndClassesPage';
import { ViolationsMasterPage } from './pages/ViolationsMasterPage';
import { InputViolationPage } from './pages/InputViolationPage';
import { ViolationsListPage } from './pages/ViolationsListPage';
import { CoachingPage } from './pages/CoachingPage';
import { RecapitulationPage } from './pages/RecapitulationPage';
import { PromotionAndMutationPage } from './pages/PromotionAndMutationPage';
import { MutationPage } from './pages/MutationPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const AppWorkspace: React.FC = () => {
  const { authReady, currentUser, activeMenu, loadingData } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Memuat sistem SIPPS...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView />;
  }

  const renderPage = () => {
    switch (activeMenu) {
      case 'dashboard':
        return <DashboardPage />;
      case 'master-siswa':
        return <StudentsPage />;
      case 'profil-siswa':
        return <StudentProfilePage />;
      case 'master-guru':
        return <TeachersAndClassesPage mode="teachers" />;
      case 'master-kelas':
        return <TeachersAndClassesPage mode="classes" />;
      case 'master-pelanggaran':
        return <ViolationsMasterPage />;
      case 'transaksi-input':
        return <InputViolationPage />;
      case 'transaksi-data':
        return <ViolationsListPage />;
      case 'transaksi-pembinaan':
        return <CoachingPage />;
      case 'rekap-siswa':
      case 'rekap-kelas':
      case 'rekap-semester':
      case 'rekap-tahun':
      case 'rekap-historis':
      case 'rekap-riwayat':
        return <RecapitulationPage section={activeMenu} />;
      case 'manajemen-kenaikan':
      case 'manajemen-riwayat-kelas':
        return <PromotionAndMutationPage key={activeMenu} section={activeMenu} />;
      case 'manajemen-mutasi':
        return <MutationPage />;
      case 'laporan-pelanggaran':
      case 'laporan-siswa':
      case 'laporan-kelas':
      case 'laporan-pembinaan':
      case 'laporan-export':
        return <ReportsPage key={activeMenu} initialSection={activeMenu} />;
      case 'pengaturan-pengguna':
      case 'pengaturan-sekolah':
      case 'pengaturan-tahun':
      case 'pengaturan-semester':
      case 'pengaturan-kebijakan':
      case 'pengaturan-batas-poin':
      case 'pengaturan-audit':
      case 'pengaturan-hapus-data':
        return <SettingsPage section={activeMenu} />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {loadingData ? (
            <div className="space-y-4">
              <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
                <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
                <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
                <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              </div>
            </div>
          ) : (
            renderPage()
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AppProvider>
          <AppWorkspace />
        </AppProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
