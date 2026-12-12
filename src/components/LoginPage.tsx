import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  Settings,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { apiGet, apiPost, setAuthToken } from '../lib/api.ts';
import type { AuthUser } from '../types.ts';
import { AssetProLogo, ModalDialog } from './ui/AssetProPrimitives.tsx';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser, unreadCount: number) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [dbStatus, setDbStatus] = useState<{ checked: boolean; ok: boolean; message?: string }>({
    checked: false,
    ok: true,
  });

  useEffect(() => {
    let active = true;
    apiGet<{ ok: boolean; dbConnected: boolean; message?: string }>('/api/health')
      .then((res) => {
        if (active) setDbStatus({ checked: true, ok: Boolean(res.dbConnected), message: res.message });
      })
      .catch((err) => {
        if (active) {
          setDbStatus({
            checked: true,
            ok: false,
            message: err instanceof Error ? err.message : 'Chưa kết nối được cơ sở dữ liệu SQL Server.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiPost<{
        token: string;
        user: AuthUser;
        unreadNotifications: number;
      }>('/api/auth/login', {
        username: username.trim(),
        password,
        rememberMe,
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user, res.unreadNotifications || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white">
      {/* Left Hero Panel matching Screenshot_2026-12-06_185539 */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#F0F7FF] via-[#E5F0FF] to-[#D4E6FF] px-8 py-10 lg:px-14 lg:py-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <AssetProLogo size={42} />
            <div>
              <div className="text-xl font-extrabold text-[#0B2243] tracking-tight leading-none">
                AssetPro
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">
                Quản lý tài sản doanh nghiệp
              </div>
            </div>
          </div>

          <h1 className="mt-10 text-3xl lg:text-[34px] font-extrabold text-[#0B2243] leading-[1.22] tracking-tight max-w-xl">
            Giải pháp quản lý tài sản toàn diện cho doanh nghiệp
          </h1>
          <p className="mt-4 text-sm lg:text-[15px] text-slate-600 leading-relaxed max-w-lg">
            Giúp doanh nghiệp theo dõi, kiểm soát và tối ưu hóa việc sử dụng tài sản một cách hiệu
            quả, minh bạch và chính xác.
          </p>

          <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-2xl">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/80 border border-blue-100 text-[#1677FF] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#0F2942] leading-tight">
                Quản lý tài sản chặt chẽ
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/80 border border-blue-100 text-[#1677FF] flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#0F2942] leading-tight">
                Báo cáo thông minh
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/80 border border-blue-100 text-[#1677FF] flex items-center justify-center shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#0F2942] leading-tight">
                Tiết kiệm thời gian và chi phí
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/80 border border-blue-100 text-[#1677FF] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#0F2942] leading-tight">
                Phân quyền linh hoạt theo vai trò
              </span>
            </div>
          </div>
        </div>

        {/* Clean miniature AssetPro dashboard preview frame */}
        <div className="mt-10 hidden sm:block">
          <div className="mx-auto max-w-xl rounded-2xl bg-[#1E293B] p-2.5 shadow-2xl border border-slate-700/60">
            <div className="rounded-xl overflow-hidden bg-white grid grid-cols-12 min-h-[235px]">
              <div className="col-span-3 bg-[#0A2141] p-3 text-white space-y-2.5">
                <div className="flex items-center gap-1.5 pb-2 border-b border-white/10">
                  <div className="w-4 h-4 rounded bg-[#1677FF]" />
                  <span className="text-[10px] font-bold">AssetPro</span>
                </div>
                <div className="px-2 py-1 rounded bg-[#1677FF] text-[9px] font-semibold">
                  Tổng quan
                </div>
                <div className="px-2 py-1 text-[9px] text-slate-300">Tài sản</div>
                <div className="px-2 py-1 text-[9px] text-slate-300">Bàn giao</div>
                <div className="px-2 py-1 text-[9px] text-slate-300">Bảo trì</div>
                <div className="px-2 py-1 text-[9px] text-slate-300">Báo cáo</div>
              </div>
              <div className="col-span-9 p-3.5 bg-[#F8FAFC] space-y-3">
                <div className="grid grid-cols-4 gap-2">
                  <div className="rounded-lg bg-[#F1F7FF] border border-[#DCEBFF] p-2">
                    <div className="text-[8px] text-slate-500">Tổng tài sản</div>
                    <div className="text-xs font-bold text-[#0F2942] tabular-nums">SQL Server</div>
                  </div>
                  <div className="rounded-lg bg-[#EEFBF4] border border-[#D1F5E0] p-2">
                    <div className="text-[8px] text-slate-500">Đang sử dụng</div>
                    <div className="text-xs font-bold text-[#15803D] tabular-nums">Trực tiếp</div>
                  </div>
                  <div className="rounded-lg bg-[#FFF8EC] border border-[#FDE8C4] p-2">
                    <div className="text-[8px] text-slate-500">Bảo trì</div>
                    <div className="text-xs font-bold text-[#B45309] tabular-nums">Theo dõi</div>
                  </div>
                  <div className="rounded-lg bg-[#F6F2FF] border border-[#E7DCFF] p-2">
                    <div className="text-[8px] text-slate-500">Thanh lý</div>
                    <div className="text-xs font-bold text-[#7E22CE] tabular-nums">Khấu hao</div>
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <div className="text-[9px] font-bold text-[#0F2942] mb-2">
                    Phân bổ tài sản theo loại
                  </div>
                  <div className="flex items-end gap-2 h-16 px-2">
                    <div className="flex-1 bg-[#1677FF] rounded-t h-10" />
                    <div className="flex-1 bg-[#38BDF8] rounded-t h-14" />
                    <div className="flex-1 bg-[#1677FF] rounded-t h-8" />
                    <div className="flex-1 bg-[#60A5FA] rounded-t h-12" />
                    <div className="flex-1 bg-[#1677FF] rounded-t h-9" />
                    <div className="flex-1 bg-[#38BDF8] rounded-t h-15" />
                    <div className="flex-1 bg-[#60A5FA] rounded-t h-7" />
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2 text-[8px] text-slate-500">
                  Đồng bộ thời gian thực với database quanlytaisandoanhnghiep
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-[400px]">
          <div className="flex flex-col items-center text-center">
            <AssetProLogo size={54} />
            <div className="mt-3 text-2xl font-extrabold text-[#0B2243] tracking-tight">
              AssetPro
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1">
              Hệ thống quản lý tài sản doanh nghiệp
            </div>
          </div>

          <div className="mt-8">
            <h2 className="text-2xl font-bold text-[#0B2243]">Đăng nhập</h2>
            <p className="text-sm text-slate-500 mt-1">
              Vui lòng nhập tài khoản và mật khẩu để tiếp tục
            </p>
          </div>

          {dbStatus.checked && !dbStatus.ok && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Chưa kết nối được SQL Server</div>
                <p className="mt-0.5 leading-relaxed text-amber-800">{dbStatus.message}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="sr-only" htmlFor="login-username">
                Tài khoản
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Tài khoản"
                  className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1677FF] focus:ring-2 focus:ring-[#1677FF]/15 transition"
                />
              </div>
            </div>

            <div>
              <label className="sr-only" htmlFor="login-password">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu"
                  className="w-full h-11 pl-10 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1677FF] focus:ring-2 focus:ring-[#1677FF]/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1677FF] focus:ring-[#1677FF]"
                />
                Ghi nhớ đăng nhập
              </label>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-[#1677FF] hover:underline font-medium"
              >
                Quên mật khẩu?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
            >
              <span>{loading ? 'Đang xác thực...' : 'Đăng nhập'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200" />
            <span>Hoặc</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <div className="rounded-xl bg-[#F4F7FB] border border-slate-200/70 px-4 py-3 flex items-center gap-3 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#0B2243] shrink-0" />
            <span>Hệ thống chỉ dành cho nhân viên và quản trị viên của doanh nghiệp.</span>
          </div>
        </div>
      </div>

      <ModalDialog
        open={forgotOpen}
        title="Khôi phục mật khẩu"
        onClose={() => setForgotOpen(false)}
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Vì lý do bảo mật nội bộ doanh nghiệp, vui lòng liên hệ trực tiếp{' '}
          <span className="font-semibold text-[#0B2243]">Quản trị viên hệ thống (ADMIN)</span> để
          được cấp lại mật khẩu tài khoản trong mục Quản lý tài khoản người dùng.
        </p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => setForgotOpen(false)}
            className="px-4 py-2 rounded-lg bg-[#1677FF] text-white text-sm font-semibold hover:bg-[#0B5ED7]"
          >
            Đã hiểu
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
