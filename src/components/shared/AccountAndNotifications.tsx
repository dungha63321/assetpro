import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, KeyRound, ShieldCheck, User, UserCheck } from 'lucide-react';
import { apiGet, apiPatch, apiPost, apiPut } from '../../lib/api.ts';
import { formatDateTime } from '../../lib/format.ts';
import type { AuthUser, NotificationItem } from '../../types.ts';
import {
  EmptyState,
  ModalDialog,
  Pagination,
  TableSkeleton,
} from '../ui/AssetProPrimitives.tsx';

type ToastFn = (type: 'success' | 'error', msg: string) => void;

export function NotificationsView({
  onUnreadCountChange,
  onToast,
}: {
  onUnreadCountChange: (count: number) => void;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const res = await apiGet<{
        items: NotificationItem[];
        total: number;
        unreadCount: number;
      }>(`/api/notifications?page=${targetPage}&pageSize=10&filter=${filter}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      onUnreadCountChange(res.unreadCount ?? 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải thông báo.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [filter]);

  async function markRead(id: number) {
    try {
      await apiPatch(`/api/notifications/${id}/read`);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể đánh dấu đã đọc.');
    }
  }

  async function markAllRead() {
    try {
      await apiPatch('/api/notifications/read-all');
      onToast('success', 'Đã đánh dấu tất cả thông báo là đã đọc.');
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi thao tác.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942] flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-[#0F2942]" />
            Thông báo hệ thống
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Theo dõi các cập nhật bàn giao, thu hồi, điều chuyển và xử lý sự cố tài sản
          </p>
        </div>

        <button
          type="button"
          onClick={markAllRead}
          className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1677FF] flex items-center gap-1.5"
        >
          <CheckCheck className="w-4 h-4" />
          Đánh dấu tất cả đã đọc
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              filter === 'all'
                ? 'bg-[#1677FF] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              filter === 'unread'
                ? 'bg-[#1677FF] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Chưa đọc
          </button>
        </div>

        {loading ? (
          <TableSkeleton cols={3} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState description="Không có thông báo nào." />
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((n) => (
              <div
                key={n.Notification_ID}
                className={`px-5 py-4 flex items-start justify-between gap-4 ${
                  n.Is_Read ? 'bg-white' : 'bg-[#F0F7FF]/55'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#0F2942]">{n.Title}</span>
                    {!n.Is_Read && (
                      <span className="px-2 py-0.5 rounded bg-[#1677FF]/10 text-[#1677FF] text-[10px] font-bold">
                        Mới
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 mt-1">{n.Message}</p>
                  <div className="text-xs text-slate-400 mt-1.5 tabular-nums">
                    {formatDateTime(n.Created_At)}
                  </div>
                </div>
                {!n.Is_Read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.Notification_ID)}
                    className="shrink-0 text-xs font-semibold text-[#1677FF] hover:underline"
                  >
                    Đánh dấu đã đọc
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <Pagination
          page={page}
          pageSize={10}
          total={total}
          itemLabel="thông báo"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>
    </div>
  );
}

/* ========================== XEM THÔNG TIN TÀI KHOẢN ========================== */

export function ProfileView({
  user,
  onUserUpdated,
  onToast,
}: {
  user: AuthUser;
  onUserUpdated: () => Promise<void>;
  onToast: ToastFn;
}) {
  const [pwOpen, setPwOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPw, setSavingPw] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [contactForm, setContactForm] = useState({
    email: user.email || '',
    phone: user.phone || '',
    address: user.address || '',
  });
  const [savingContact, setSavingContact] = useState(false);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      onToast('error', 'Xác nhận mật khẩu mới không khớp.');
      return;
    }
    setSavingPw(true);
    try {
      await apiPost('/api/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      onToast('success', 'Đổi mật khẩu thành công.');
      setPwOpen(false);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setSavingPw(false);
    }
  }

  async function handleSaveContact(e: React.FormEvent) {
    e.preventDefault();
    setSavingContact(true);
    try {
      await apiPut('/api/auth/profile', contactForm);
      onToast('success', 'Đã cập nhật thông tin liên hệ.');
      setEditOpen(false);
      await onUserUpdated();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể cập nhật thông tin.');
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942] flex items-center gap-2.5">
          <User className="w-6 h-6 text-[#0F2942]" />
          Xem thông tin tài khoản
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Thông tin tài khoản cá nhân của bạn đang sử dụng trên hệ thống
        </p>
      </div>

      {/* Top Identity Banner Card matching Screenshot_2026-12-06_190254 */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#60A5FA]/20 text-[#1677FF] flex items-center justify-center shrink-0">
            <User className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-[#0F2942]">{user.fullName}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1677FF] text-xs font-semibold">
                {user.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên'}
              </span>
            </div>
            <div className="mt-1 text-xs font-medium text-emerald-700">
              Tài khoản đang hoạt động · Tên đăng nhập: <span className="font-mono-num">{user.username}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setContactForm({
                email: user.email || '',
                phone: user.phone || '',
                address: user.address || '',
              });
              setEditOpen(true);
            }}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Cập nhật liên hệ
          </button>
          <button
            type="button"
            onClick={() => setPwOpen(true)}
            className="h-9 px-4 rounded-lg border border-blue-200 bg-[#F0F7FF] hover:bg-blue-100 text-xs font-semibold text-[#1677FF] flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Đổi mật khẩu
          </button>
        </div>
      </div>

      {/* Personal Info Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#0F2942] flex items-center gap-2 pb-4 border-b border-slate-100">
          <UserCheck className="w-5 h-5 text-[#0F2942]" />
          Thông tin cá nhân
        </h3>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-10 text-sm">
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Họ và tên</span>
            <span className="font-semibold text-[#0F2942]">{user.fullName}</span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Phòng ban</span>
            <span className="font-semibold text-[#0F2942]">{user.departmentName || '—'}</span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Mã nhân viên</span>
            <span className="font-mono-num font-semibold text-[#0F2942]">
              NV{String(user.employeeId).padStart(3, '0')}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Vai trò</span>
            <span className="font-semibold text-[#0F2942]">
              {user.role === 'ADMIN' ? 'Quản trị viên (ADMIN)' : 'Nhân viên (EMPLOYEE)'}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Email</span>
            <span className="font-medium text-[#0F2942]">{user.email || '—'}</span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Chức vụ</span>
            <span className="font-medium text-[#0F2942]">{user.position || '—'}</span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Số điện thoại</span>
            <span className="font-mono-num font-medium text-[#0F2942]">{user.phone || '—'}</span>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <span className="text-slate-500">Trạng thái</span>
            <span className="px-2.5 py-0.5 rounded bg-[#E8F8F0] text-[#15803D] text-xs font-semibold">
              Đang hoạt động
            </span>
          </div>
          <div className="flex justify-between gap-4 py-1 md:col-span-2">
            <span className="text-slate-500">Địa chỉ</span>
            <span className="font-medium text-[#0F2942]">{user.address || '—'}</span>
          </div>
        </div>
      </div>

      {/* Security Info Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#0F2942] flex items-center gap-2 pb-4 border-b border-slate-100">
          <ShieldCheck className="w-5 h-5 text-[#0F2942]" />
          Thông tin bảo mật
        </h3>
        <div className="mt-4 divide-y divide-slate-100 text-sm">
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500">Mật khẩu</span>
            <div className="flex items-center gap-4">
              <span className="tracking-widest font-bold text-slate-700">••••••••••</span>
              <button
                type="button"
                onClick={() => setPwOpen(true)}
                className="text-xs font-semibold text-[#1677FF] hover:underline"
              >
                Thay đổi
              </button>
            </div>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500">Mã hóa mật khẩu</span>
            <span className="text-xs font-medium text-slate-700">bcrypt (bảo mật phía máy chủ)</span>
          </div>
        </div>
      </div>

      <ModalDialog open={pwOpen} title="Đổi mật khẩu" onClose={() => setPwOpen(false)}>
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Mật khẩu hiện tại
            </label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Xác nhận mật khẩu mới
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPwOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold">
              Hủy
            </button>
            <button type="submit" disabled={savingPw} className="px-4 py-2 rounded-lg bg-[#1677FF] text-white text-sm font-semibold">
              {savingPw ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={editOpen} title="Cập nhật thông tin liên hệ" onClose={() => setEditOpen(false)}>
        <form onSubmit={handleSaveContact} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
            <input
              type="email"
              value={contactForm.email}
              onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Số điện thoại</label>
            <input
              type="text"
              value={contactForm.phone}
              onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Địa chỉ</label>
            <input
              type="text"
              value={contactForm.address}
              onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold">
              Hủy
            </button>
            <button type="submit" disabled={savingContact} className="px-4 py-2 rounded-lg bg-[#1677FF] text-white text-sm font-semibold">
              {savingContact ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
