import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { apiGet, apiPost, setAuthToken } from './lib/api.ts';
import type { AuthUser } from './types.ts';
import { AppShell, type RouteKey } from './components/AppShell.tsx';
import { LoginPage } from './components/LoginPage.tsx';
import { AssetProLogo } from './components/ui/AssetProPrimitives.tsx';
import { AdminDashboardView, AdminReportsView } from './components/admin/DashboardAndReports.tsx';
import { AdminAssetsView } from './components/admin/AssetsPages.tsx';
import {
  AdminAssetTypesView,
  AdminDepartmentsView,
  AdminEmployeesView,
  AdminUsersView,
} from './components/admin/CatalogPages.tsx';
import {
  AdminHandoversView,
  AdminRecallsView,
  AdminTransfersView,
} from './components/admin/OperationsPages.tsx';
import {
  AdminAssetHistoryView,
  AdminDamageReportsView,
  AdminDepreciationView,
  AdminDisposalsView,
  AdminMaintenanceView,
} from './components/admin/LifecyclePages.tsx';
import {
  EmployeeAssetsView,
  EmployeeDamageReportsView,
  EmployeeHandoversView,
  EmployeeHistoryView,
  EmployeeHomeView,
} from './components/employee/EmployeePortal.tsx';
import {
  NotificationsView,
  ProfileView,
} from './components/shared/AccountAndNotifications.tsx';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [activeRoute, setActiveRoute] = useState<RouteKey>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [toast, setToast] = useState<{ id: number; type: 'success' | 'error'; msg: string } | null>(
    null
  );

  const showToast = useCallback((type: 'success' | 'error', msg: string) => {
    const id = Date.now();
    setToast({ id, type, msg });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const refreshMe = useCallback(async () => {
    const res = await apiGet<{ user: AuthUser; unreadNotifications: number }>('/api/auth/me');
    setUser(res.user);
    setUnreadNotifications(res.unreadNotifications ?? 0);
  }, []);

  useEffect(() => {
    let active = true;
    apiGet<{ user: AuthUser; unreadNotifications: number }>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        setUnreadNotifications(res.unreadNotifications ?? 0);
        setActiveRoute(res.user.role === 'ADMIN' ? 'dashboard' : 'emp-assets');
      })
      .catch(() => {
        // Not logged in or DB unavailable; show LoginPage
      })
      .finally(() => {
        if (active) setBootstrapping(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleLoginSuccess(loggedUser: AuthUser, unreadCount: number) {
    setUser(loggedUser);
    setUnreadNotifications(unreadCount);
    setGlobalSearch('');
    setActiveRoute(loggedUser.role === 'ADMIN' ? 'dashboard' : 'emp-assets');
  }

  async function handleLogout() {
    try {
      await apiPost('/api/auth/logout');
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setGlobalSearch('');
  }

  function handleNavigate(next: RouteKey) {
    if (user?.role !== 'ADMIN') {
      const allowedEmployeeRoutes: RouteKey[] = [
        'emp-home',
        'emp-assets',
        'emp-history',
        'emp-handovers',
        'emp-damage-reports',
        'notifications',
        'profile',
      ];
      if (!allowedEmployeeRoutes.includes(next)) {
        return;
      }
    }
    setActiveRoute(next);
  }

  if (bootstrapping) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F7FB] gap-3">
        <AssetProLogo size={48} />
        <div className="text-sm font-semibold text-[#0F2942]">Đang tải AssetPro...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  function renderView() {
    if (activeRoute === 'notifications') {
      return (
        <NotificationsView
          onUnreadCountChange={setUnreadNotifications}
          onToast={showToast}
        />
      );
    }

    if (activeRoute === 'profile') {
      return (
        <ProfileView
          user={user!}
          onUserUpdated={refreshMe}
          onToast={showToast}
        />
      );
    }

    if (user!.role === 'ADMIN') {
      switch (activeRoute) {
        case 'dashboard':
          return <AdminDashboardView onOpenAssetList={() => handleNavigate('assets')} />;
        case 'assets':
          return <AdminAssetsView mode="list" globalSearch={globalSearch} onToast={showToast} />;
        case 'assets-search':
          return <AdminAssetsView mode="search" globalSearch={globalSearch} onToast={showToast} />;
        case 'asset-types':
          return <AdminAssetTypesView globalSearch={globalSearch} onToast={showToast} />;
        case 'departments':
          return <AdminDepartmentsView globalSearch={globalSearch} onToast={showToast} />;
        case 'employees':
          return <AdminEmployeesView globalSearch={globalSearch} onToast={showToast} />;
        case 'users':
          return <AdminUsersView globalSearch={globalSearch} onToast={showToast} />;
        case 'handovers':
          return <AdminHandoversView globalSearch={globalSearch} onToast={showToast} />;
        case 'recalls':
          return <AdminRecallsView globalSearch={globalSearch} onToast={showToast} />;
        case 'transfers':
          return <AdminTransfersView globalSearch={globalSearch} onToast={showToast} />;
        case 'maintenance':
          return <AdminMaintenanceView globalSearch={globalSearch} onToast={showToast} />;
        case 'disposals':
          return <AdminDisposalsView globalSearch={globalSearch} onToast={showToast} />;
        case 'depreciation':
          return <AdminDepreciationView globalSearch={globalSearch} onToast={showToast} />;
        case 'damage-reports':
          return <AdminDamageReportsView globalSearch={globalSearch} onToast={showToast} />;
        case 'asset-history':
          return <AdminAssetHistoryView globalSearch={globalSearch} onToast={showToast} />;
        case 'reports':
          return <AdminReportsView />;
        default:
          return <AdminDashboardView onOpenAssetList={() => handleNavigate('assets')} />;
      }
    }

    switch (activeRoute) {
      case 'emp-home':
        return (
          <EmployeeHomeView
            user={user!}
            onNavigate={(r) => handleNavigate(r)}
          />
        );
      case 'emp-assets':
        return <EmployeeAssetsView globalSearch={globalSearch} onToast={showToast} />;
      case 'emp-history':
        return <EmployeeHistoryView globalSearch={globalSearch} onToast={showToast} />;
      case 'emp-handovers':
        return <EmployeeHandoversView globalSearch={globalSearch} onToast={showToast} />;
      case 'emp-damage-reports':
        return <EmployeeDamageReportsView onToast={showToast} />;
      default:
        return <EmployeeAssetsView globalSearch={globalSearch} onToast={showToast} />;
    }
  }

  return (
    <>
      <AppShell
        user={user}
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        unreadNotifications={unreadNotifications}
        onUnreadCountChange={setUnreadNotifications}
        onConfirmLogout={handleLogout}
      >
        {renderView()}
      </AppShell>

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] max-w-sm">
          <div
            className={`rounded-xl shadow-lg border px-4 py-3 flex items-start gap-3 text-xs font-medium ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
