import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  Calculator,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileX2,
  History,
  Home,
  Layers,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  Settings,
  Tag,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { apiGet, apiPatch } from '../lib/api.ts';
import { formatDateTime, getInitials } from '../lib/format.ts';
import type { AuthUser, NotificationItem } from '../types.ts';
import { AssetProLogo, ModalDialog } from './ui/AssetProPrimitives.tsx';

export type AdminRouteKey =
  | 'dashboard'
  | 'assets'
  | 'assets-search'
  | 'asset-types'
  | 'employees'
  | 'users'
  | 'departments'
  | 'handovers'
  | 'recalls'
  | 'transfers'
  | 'maintenance'
  | 'disposals'
  | 'depreciation'
  | 'asset-history'
  | 'damage-reports'
  | 'reports'
  | 'notifications'
  | 'profile';

export type EmployeeRouteKey =
  | 'emp-home'
  | 'emp-assets'
  | 'emp-history'
  | 'emp-handovers'
  | 'emp-damage-reports'
  | 'notifications'
  | 'profile';

export type RouteKey = AdminRouteKey | EmployeeRouteKey;

interface AppShellProps {
  user: AuthUser;
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  unreadNotifications: number;
  onUnreadCountChange: (count: number) => void;
  onConfirmLogout: () => Promise<void>;
  children: React.ReactNode;
}

export function AppShell({
  user,
  activeRoute,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  unreadNotifications,
  onUnreadCountChange,
  onConfirmLogout,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    assets: true,
    people: false,
    handover: false,
    maintenance: false,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifItems, setNotifItems] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isAdmin = user.role === 'ADMIN';

  function toggleGroup(key: string) {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function loadNotificationsPopover() {
    setNotifLoading(true);
    try {
      const res = await apiGet<{
        items: NotificationItem[];
        unreadCount: number;
      }>('/api/notifications?page=1&pageSize=6');
      setNotifItems(res.items || []);
      onUnreadCountChange(res.unreadCount ?? 0);
    } catch {
      // Ignore transient error in popover
    } finally {
      setNotifLoading(false);
    }
  }

  useEffect(() => {
    if (notifOpen) {
      loadNotificationsPopover();
    }
  }, [notifOpen]);

  async function handleMarkRead(id: number) {
    try {
      await apiPatch(`/api/notifications/${id}/read`);
      setNotifItems((prev) =>
        prev.map((n) => (n.Notification_ID === id ? { ...n, Is_Read: true } : n))
      );
      onUnreadCountChange(Math.max(0, unreadNotifications - 1));
    } catch {
      // ignore
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiPatch('/api/notifications/read-all');
      setNotifItems((prev) => prev.map((n) => ({ ...n, Is_Read: true })));
      onUnreadCountChange(0);
    } catch {
      // ignore
    }
  }

  async function doLogout() {
    setLoggingOut(true);
    try {
      await onConfirmLogout();
    } finally {
      setLoggingOut(false);
      setLogoutModalOpen(false);
    }
  }

  const navItemCls = (active: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-[#1677FF] text-white shadow-xs'
        : 'text-slate-300 hover:text-white hover:bg-white/8'
    }`;

  const subNavItemCls = (active: boolean) =>
    `w-full flex items-center gap-2.5 pl-9 pr-3 py-2 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-[#1677FF]/90 text-white'
        : 'text-slate-300/90 hover:text-white hover:bg-white/6'
    }`;

  function renderSidebarContent() {
    return (
      <div className="flex flex-col h-full bg-[#0A2141] text-white select-none">
        {/* Brand Header */}
        <div className="px-5 py-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <AssetProLogo size={36} />
            <div>
              <div className="text-[16px] font-bold tracking-tight leading-none">AssetPro</div>
              <div className="text-[11px] text-slate-300/80 mt-1">
                Quản lý tài sản doanh nghiệp
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white p-1"
            aria-label="Đóng menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Employee Sidebar Top Profile Summary (matches employee screenshots) */}
        {!isAdmin && (
          <button
            type="button"
            onClick={() => {
              onNavigate('profile');
              setMobileOpen(false);
            }}
            className="mx-3 mt-3 p-3 rounded-xl bg-white/6 hover:bg-white/10 transition flex items-center gap-3 text-left"
          >
            <div className="w-9 h-9 rounded-full bg-[#1677FF] flex items-center justify-center font-bold text-xs shrink-0">
              {getInitials(user.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-300 truncate">Nhân viên</div>
            </div>
          </button>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onNavigate('dashboard');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'dashboard')}
              >
                <span className="flex items-center gap-2.5">
                  <Home className="w-4 h-4 shrink-0" />
                  Tổng quan
                </span>
              </button>

              {/* Tài sản */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('assets')}
                  className={navItemCls(
                    activeRoute === 'assets' || activeRoute === 'assets-search'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4 shrink-0" />
                    Tài sản
                  </span>
                  {expandedGroups.assets ? (
                    <ChevronDown className="w-4 h-4 opacity-70" />
                  ) : (
                    <ChevronRight className="w-4 h-4 opacity-70" />
                  )}
                </button>
                {expandedGroups.assets && (
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('assets');
                        setMobileOpen(false);
                      }}
                      className={subNavItemCls(activeRoute === 'assets')}
                    >
                      Danh sách tài sản
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('assets-search');
                        setMobileOpen(false);
                      }}
                      className={subNavItemCls(activeRoute === 'assets-search')}
                    >
                      Tìm kiếm tài sản
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  onNavigate('asset-types');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'asset-types')}
              >
                <span className="flex items-center gap-2.5">
                  <Tag className="w-4 h-4 shrink-0" />
                  Loại tài sản
                </span>
              </button>

              {/* Nhân viên & Tài khoản */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('people')}
                  className={navItemCls(activeRoute === 'employees' || activeRoute === 'users')}
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 shrink-0" />
                    Nhân viên
                  </span>
                  {expandedGroups.people ? (
                    <ChevronDown className="w-4 h-4 opacity-70" />
                  ) : (
                    <ChevronRight className="w-4 h-4 opacity-70" />
                  )}
                </button>
                {expandedGroups.people && (
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('employees');
                        setMobileOpen(false);
                      }}
                      className={subNavItemCls(activeRoute === 'employees')}
                    >
                      Danh sách nhân viên
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('users');
                        setMobileOpen(false);
                      }}
                      className={subNavItemCls(activeRoute === 'users')}
                    >
                      Tài khoản người dùng
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  onNavigate('departments');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'departments')}
              >
                <span className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 shrink-0" />
                  Phòng ban
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('handovers');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'handovers')}
              >
                <span className="flex items-center gap-2.5">
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  Bàn giao tài sản
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('recalls');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'recalls')}
              >
                <span className="flex items-center gap-2.5">
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  Thu hồi tài sản
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('transfers');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'transfers')}
              >
                <span className="flex items-center gap-2.5">
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  Điều chuyển tài sản
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('maintenance');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'maintenance')}
              >
                <span className="flex items-center gap-2.5">
                  <Wrench className="w-4 h-4 shrink-0" />
                  Bảo trì
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('disposals');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'disposals')}
              >
                <span className="flex items-center gap-2.5">
                  <FileX2 className="w-4 h-4 shrink-0" />
                  Thanh lý tài sản
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('depreciation');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'depreciation')}
              >
                <span className="flex items-center gap-2.5">
                  <Calculator className="w-4 h-4 shrink-0" />
                  Khấu hao
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('damage-reports');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'damage-reports')}
              >
                <span className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Báo cáo hỏng
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('asset-history');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'asset-history')}
              >
                <span className="flex items-center gap-2.5">
                  <History className="w-4 h-4 shrink-0" />
                  Lịch sử hoạt động
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('reports');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'reports')}
              >
                <span className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  Thống kê, báo cáo
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('notifications');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'notifications')}
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 shrink-0" />
                  Thông báo
                </span>
                {unreadNotifications > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('profile');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'profile')}
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 shrink-0" />
                  Tài khoản cá nhân
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onNavigate('emp-home');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'emp-home')}
              >
                <span className="flex items-center gap-2.5">
                  <Home className="w-4 h-4 shrink-0" />
                  Trang chủ
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('emp-assets');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'emp-assets')}
              >
                <span className="flex items-center gap-2.5">
                  <Layers className="w-4 h-4 shrink-0" />
                  Xem tài sản được cấp
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('emp-history');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'emp-history')}
              >
                <span className="flex items-center gap-2.5">
                  <History className="w-4 h-4 shrink-0" />
                  Xem lịch sử sử dụng
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('emp-handovers');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'emp-handovers')}
              >
                <span className="flex items-center gap-2.5">
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  Xem thông tin bàn giao
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('emp-damage-reports');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'emp-damage-reports')}
              >
                <span className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Báo cáo tài sản hỏng
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('notifications');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'notifications')}
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 shrink-0" />
                  Thông báo
                </span>
                {unreadNotifications > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigate('profile');
                  setMobileOpen(false);
                }}
                className={navItemCls(activeRoute === 'profile')}
              >
                <span className="flex items-center gap-2.5">
                  <User className="w-4 h-4 shrink-0" />
                  Xem thông tin tài khoản
                </span>
              </button>
            </>
          )}
        </nav>

        {/* Bottom Footer */}
        <div className="p-3 border-t border-white/10 shrink-0">
          {isAdmin ? (
            <div className="rounded-xl bg-white/6 px-3.5 py-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#1677FF] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">Công ty TNHH ABC</div>
                <div className="text-[11px] text-slate-400">Phiên bản 1.0.0</div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLogoutModalOpen(true)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Đăng xuất
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[264px] h-full">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top White Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Tìm kiếm tài sản, mã tài sản, nhân viên..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F4F7FB] border border-slate-200/80 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1677FF]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell + Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
                aria-label="Thông báo"
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0F2942]">Thông báo</span>
                    {unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-[#1677FF] hover:underline flex items-center gap-1 font-medium"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifLoading ? (
                      <div className="p-4 text-xs text-slate-400 text-center">Đang tải...</div>
                    ) : notifItems.length === 0 ? (
                      <div className="p-6 text-xs text-slate-400 text-center">
                        Chưa có thông báo nào.
                      </div>
                    ) : (
                      notifItems.map((n) => (
                        <button
                          key={n.Notification_ID}
                          type="button"
                          onClick={() => {
                            if (!n.Is_Read) handleMarkRead(n.Notification_ID);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${
                            n.Is_Read ? 'opacity-75' : 'bg-[#F0F7FF]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-semibold text-[#0F2942]">{n.Title}</div>
                            {!n.Is_Read && (
                              <span className="w-2 h-2 rounded-full bg-[#1677FF] shrink-0 mt-1" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.Message}</p>
                          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                            {formatDateTime(n.Created_At)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('notifications');
                      }}
                      className="text-xs font-semibold text-[#1677FF] hover:underline"
                    >
                      Xem tất cả thông báo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-1.5 py-1 rounded-full hover:bg-slate-50 transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-[#1677FF] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {getInitials(user.fullName)}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-bold text-[#0F2942] leading-tight">
                    {isAdmin ? user.fullName || 'Admin' : user.fullName}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-tight">
                    {isAdmin ? 'Quản trị viên' : 'Nhân viên'}
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-40">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <div className="text-xs font-bold text-[#0F2942] truncate">{user.fullName}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {user.departmentName || (isAdmin ? 'Quản trị hệ thống' : 'Nhân viên')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onNavigate('profile');
                    }}
                    className="w-full px-4 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <User className="w-4 h-4 text-slate-400" />
                    Thông tin tài khoản
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setLogoutModalOpen(true);
                    }}
                    className="w-full px-4 py-2 text-left text-xs text-red-600 hover:bg-red-50 flex items-center gap-2.5"
                  >
                    <LogOut className="w-4 h-4" />
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1480px] w-full mx-auto">{children}</main>
      </div>

      {/* Exact Logout Modal matching Screenshot_2026-12-06_185842 */}
      <ModalDialog open={logoutModalOpen} onClose={() => setLogoutModalOpen(false)} maxWidth="max-w-[400px]">
        <div className="text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#EEF6FF] text-[#1677FF] flex items-center justify-center mb-4">
            <LogOut className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold text-[#0F2942]">Đăng xuất</h3>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            Bạn có chắc chắn muốn đăng xuất khỏi hệ thống? Phiên đăng nhập của bạn sẽ kết thúc.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLogoutModalOpen(false)}
              className="h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={doLogout}
              className="h-10 rounded-lg bg-[#1677FF] text-sm font-semibold text-white hover:bg-[#0B5ED7] disabled:opacity-60"
            >
              {loggingOut ? 'Đang thoát...' : 'Đăng xuất'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
