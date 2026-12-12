import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Filter,
  History,
  Layers,
  Plus,
  Search,
} from 'lucide-react';
import { apiGet, apiPost } from '../../lib/api.ts';
import { formatDate, formatNumber } from '../../lib/format.ts';
import type {
  Asset,
  AssetDamageReport,
  AssetHistory,
  AssetType,
  AuthUser,
  Handover,
} from '../../types.ts';
import {
  EmptyState,
  ModalDialog,
  Pagination,
  SlideOverDrawer,
  StatCard,
  StatusText,
  TableSkeleton,
} from '../ui/AssetProPrimitives.tsx';

type ToastFn = (type: 'success' | 'error', msg: string) => void;

interface AssignedAssetRow extends Asset {
  Assigned_Date: string;
  Usage_Status: string;
  History_Note: string | null;
}

/* ========================== TRANG CHỦ NHÂN VIÊN ========================== */

export function EmployeeHomeView({
  user,
  onNavigate,
}: {
  user: AuthUser;
  onNavigate: (route: 'emp-assets' | 'emp-history' | 'emp-handovers' | 'emp-damage-reports' | 'notifications') => void;
}) {
  const [overview, setOverview] = useState({
    activeAssets: 0,
    totalHandovers: 0,
    pendingReports: 0,
    recalledCount: 0,
    unreadNotifications: 0,
  });
  const [recentAssets, setRecentAssets] = useState<AssignedAssetRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiGet<typeof overview>('/api/employee/overview'),
      apiGet<{ items: AssignedAssetRow[] }>('/api/employee/assets?page=1&pageSize=5'),
    ])
      .then(([ov, asRes]) => {
        setOverview(ov);
        setRecentAssets(asRes.items || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Xin chào, {user.fullName}</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {user.departmentName ? `${user.departmentName} · ` : ''}Theo dõi tài sản được cấp phát,
          lịch sử sử dụng và thông báo của bạn
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tài sản đang giữ"
          value={formatNumber(overview.activeAssets)}
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Lượt đã bàn giao"
          value={formatNumber(overview.totalHandovers)}
          icon={<ClipboardCheck className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Báo hỏng chờ xử lý"
          value={formatNumber(overview.pendingReports)}
          icon={<AlertTriangle className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Thông báo chưa đọc"
          value={formatNumber(overview.unreadNotifications)}
          icon={<Bell className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2942]">Tài sản đang được cấp</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('emp-damage-reports')}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              Báo cáo hỏng
            </button>
            <button
              type="button"
              onClick={() => onNavigate('emp-assets')}
              className="text-xs font-semibold text-[#1677FF] hover:underline"
            >
              Xem tất cả
            </button>
          </div>
        </div>
        {loading ? (
          <TableSkeleton cols={5} rows={4} />
        ) : recentAssets.length === 0 ? (
          <EmptyState description="Hiện tại bạn chưa được bàn giao tài sản nào." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Mã tài sản</th>
                  <th className="py-3 px-4">Tên tài sản</th>
                  <th className="py-3 px-4">Loại tài sản</th>
                  <th className="py-3 px-4">Ngày cấp</th>
                  <th className="py-3 px-4">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAssets.map((a) => (
                  <tr key={a.Asset_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#1677FF]">
                      {a.Asset_Code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942]">{a.Asset_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{a.AssetType_Name}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(a.Assigned_Date)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={a.Asset_Status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ========================== XEM TÀI SẢN ĐƯỢC CẤP ========================== */

export function EmployeeAssetsView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<AssignedAssetRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalAssigned: 0,
    inUseCount: 0,
    expiringWarranty: 0,
    recalledCount: 0,
  });
  const [types, setTypes] = useState<AssetType[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('Tất cả');

  const [detailData, setDetailData] = useState<{
    asset: Asset;
    history: AssetHistory[];
  } | null>(null);

  useEffect(() => {
    apiGet<{ items: AssetType[] }>('/api/employee/asset-types')
      .then((res) => setTypes(res.items || []))
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (filterType) params.set('assetTypeId', filterType);
      if (filterStatus !== 'Tất cả') params.set('status', filterStatus);

      const res = await apiGet<{
        items: AssignedAssetRow[];
        total: number;
        stats: typeof stats;
      }>(`/api/employee/assets?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không tải được tài sản được cấp.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch]);

  async function openDetail(assetId: number) {
    try {
      const res = await apiGet<{ asset: Asset; history: AssetHistory[] }>(
        `/api/employee/assets/${assetId}`
      );
      setDetailData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xem chi tiết tài sản.');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942] flex items-center gap-2.5">
          <Layers className="w-6 h-6 text-[#0F2942]" />
          Xem tài sản được cấp
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Danh sách các tài sản đang được cấp cho bạn và thông tin liên quan đến từng tài sản.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(1)}
            placeholder="Tìm kiếm theo mã tài sản, tên tài sản..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="h-10 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white"
        >
          <option value="">Loại tài sản: Tất cả</option>
          {types.map((t) => (
            <option key={t.AssetType_ID} value={t.AssetType_ID}>
              {t.AssetType_Name}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="h-10 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white"
        >
          <option value="Tất cả">Trạng thái: Tất cả</option>
          <option value="Đang sử dụng">Đang sử dụng</option>
          <option value="Đang bảo trì">Đang bảo trì</option>
        </select>
        <button
          type="button"
          onClick={() => load(1)}
          className="h-10 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Filter className="w-4 h-4" />
          Lọc
        </button>
      </div>

      {/* 4 Pastel Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard tone="blue" label="Tổng số tài sản được cấp" value={formatNumber(stats.totalAssigned)} icon={<Layers className="w-5 h-5" />} />
        <StatCard tone="green" label="Đang sử dụng" value={formatNumber(stats.inUseCount)} icon={<CheckCircle2 className="w-5 h-5" />} />
        <StatCard tone="amber" label="Sắp hết bảo hành" value={formatNumber(stats.expiringWarranty)} icon={<Clock className="w-5 h-5" />} />
        <StatCard tone="rose" label="Đã thu hồi" value={formatNumber(stats.recalledCount)} icon={<AlertCircle className="w-5 h-5" />} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <TableSkeleton cols={7} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState description="Bạn chưa có tài sản nào được cấp phù hợp." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 w-12">STT</th>
                  <th className="py-3.5 px-4">Mã tài sản</th>
                  <th className="py-3.5 px-4">Tên tài sản</th>
                  <th className="py-3.5 px-4">Loại tài sản</th>
                  <th className="py-3.5 px-4">Trạng thái</th>
                  <th className="py-3.5 px-4">Ngày cấp</th>
                  <th className="py-3.5 px-4">Ghi chú</th>
                  <th className="py-3.5 px-4 text-center">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((a, idx) => (
                  <tr key={a.Asset_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{(page - 1) * 10 + idx + 1}</td>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#1677FF]">{a.Asset_Code}</td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942]">{a.Asset_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{a.AssetType_Name}</td>
                    <td className="py-3 px-4"><StatusText status={a.Asset_Status} /></td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{formatDate(a.Assigned_Date)}</td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{a.History_Note || '—'}</td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => openDetail(a.Asset_ID)}
                        className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 inline-flex items-center justify-center"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={10} total={total} itemLabel="tài sản" onPageChange={(next) => { setPage(next); load(next); }} />
      </div>

      <ModalDialog
        open={Boolean(detailData)}
        title={detailData ? `Chi tiết tài sản ${detailData.asset.Asset_Code}` : 'Chi tiết'}
        onClose={() => setDetailData(null)}
        maxWidth="max-w-lg"
      >
        {detailData && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/70">
              <div>
                <div className="text-xs text-slate-500">Tên tài sản</div>
                <div className="font-bold text-[#0F2942]">{detailData.asset.Asset_Name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Loại tài sản</div>
                <div>{detailData.asset.AssetType_Name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Phòng ban</div>
                <div>{detailData.asset.Department_Name || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Hạn bảo hành</div>
                <div className="tabular-nums">{formatDate(detailData.asset.Warranty_Expiry)}</div>
              </div>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Lịch sử sử dụng của bạn</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {detailData.history.map((h) => (
                  <div key={h.History_ID} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span>
                      {formatDate(h.Start_Date)} → {h.End_Date ? formatDate(h.End_Date) : 'Hiện tại'}
                    </span>
                    <StatusText status={h.Usage_Status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

/* ========================== XEM LỊCH SỬ SỬ DỤNG ========================== */

export function EmployeeHistoryView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<AssetHistory[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tất cả');

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (statusFilter !== 'Tất cả') params.set('usageStatus', statusFilter);

      const res = await apiGet<{ items: AssetHistory[]; total: number }>(
        `/api/employee/history?${params.toString()}`
      );
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải lịch sử sử dụng.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942] flex items-center gap-2.5">
          <History className="w-6 h-6 text-[#0F2942]" />
          Lịch sử sử dụng tài sản
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Xem lịch sử sử dụng các tài sản được cấp cho bạn, bao gồm thời gian nhận, điều chuyển và thu hồi.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm theo mã, tên tài sản..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
          />
        </div>
        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 h-10 text-xs">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full" />
        </div>
        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 h-10 text-xs">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full" />
        </div>
        <button
          type="button"
          onClick={() => load(1)}
          className="h-10 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Filter className="w-4 h-4" />
          Lọc
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-9 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          {loading ? (
            <TableSkeleton cols={6} rows={5} />
          ) : items.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 w-12">STT</th>
                    <th className="py-3 px-4">Thời gian</th>
                    <th className="py-3 px-4">Tài sản</th>
                    <th className="py-3 px-4">Nội dung</th>
                    <th className="py-3 px-4">Người thực hiện</th>
                    <th className="py-3 px-4">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((h, idx) => (
                    <tr key={h.History_ID} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-slate-500 tabular-nums">{(page - 1) * 10 + idx + 1}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {formatDate(h.Start_Date)} {h.End_Date ? `→ ${formatDate(h.End_Date)}` : ''}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F2942]">{h.Asset_Name}</div>
                        <div className="text-xs text-slate-400 font-mono-num">{h.Asset_Code}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{h.Note || 'Sử dụng tài sản'}</td>
                      <td className="py-3 px-4 text-slate-700">{h.Employee_Name}</td>
                      <td className="py-3 px-4"><StatusText status={h.Usage_Status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={page} pageSize={10} total={total} itemLabel="bản ghi" onPageChange={(next) => { setPage(next); load(next); }} />
        </div>

        {/* Right Quick Filter Panel matching Screenshot_2026-12-06_185923 */}
        <div className="xl:col-span-3 bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-[#0F2942]">Bộ lọc nhanh</h3>
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-2">Trạng thái</div>
            <div className="space-y-2 text-xs text-slate-700">
              {['Tất cả', 'Đang sử dụng', 'Đã thu hồi', 'Đã điều chuyển', 'Đã kết thúc'].map((st) => (
                <label key={st} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="empHistStatus"
                    checked={statusFilter === st}
                    onChange={() => setStatusFilter(st)}
                  />
                  {st}
                </label>
              ))}
            </div>
          </div>
          <div className="pt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('Tất cả');
                setSearch('');
                setStartDate('');
                setEndDate('');
                load(1);
              }}
              className="h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Đặt lại
            </button>
            <button
              type="button"
              onClick={() => load(1)}
              className="h-9 rounded-lg bg-[#1677FF] text-white text-xs font-semibold hover:bg-[#0B5ED7]"
            >
              Áp dụng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ========================== XEM THÔNG TIN BÀN GIAO ========================== */

export function EmployeeHandoversView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Handover[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      if (globalSearch.trim()) params.set('search', globalSearch.trim());
      const res = await apiGet<{ items: Handover[]; total: number }>(
        `/api/employee/handovers?${params.toString()}`
      );
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không tải được thông tin bàn giao.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Xem thông tin bàn giao</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Danh sách các biên bản bàn giao tài sản cho bạn
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <TableSkeleton cols={6} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Mã phiếu</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Ngày bàn giao</th>
                  <th className="py-3 px-4">Người bàn giao</th>
                  <th className="py-3 px-4">Tình trạng</th>
                  <th className="py-3 px-4">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((h, idx) => (
                  <tr key={h.Handover_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{(page - 1) * 10 + idx + 1}</td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      BG{String(h.Handover_ID).padStart(4, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{h.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{h.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{formatDate(h.Handover_Date)}</td>
                    <td className="py-3 px-4 text-slate-700">{h.Handover_By_Name || '—'}</td>
                    <td className="py-3 px-4">{h.Condition || '—'}</td>
                    <td className="py-3 px-4 text-slate-500">{h.Note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={10} total={total} onPageChange={(next) => { setPage(next); load(next); }} />
      </div>
    </div>
  );
}

/* ========================== BÁO CÁO TÀI SẢN HỎNG (NHÂN VIÊN) ========================== */

export function EmployeeDamageReportsView({ onToast }: { onToast: ToastFn }) {
  const [items, setItems] = useState<AssetDamageReport[]>([]);
  const [myAssets, setMyAssets] = useState<AssignedAssetRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ assetId: '', damageDescription: '', note: '' });

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const [rRes, aRes] = await Promise.all([
        apiGet<{ items: AssetDamageReport[]; total: number }>(
          `/api/employee/damage-reports?page=${targetPage}&pageSize=10`
        ),
        apiGet<{ items: AssignedAssetRow[] }>('/api/employee/assets?page=1&pageSize=100'),
      ]);
      setItems(rRes.items || []);
      setTotal(rRes.total || 0);
      setMyAssets(aRes.items || []);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách báo cáo hỏng.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(1);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/employee/damage-reports', {
        assetId: Number(form.assetId),
        damageDescription: form.damageDescription,
        note: form.note || null,
      });
      onToast('success', 'Đã gửi báo cáo tài sản hỏng tới quản trị viên.');
      setDrawerOpen(false);
      setForm({ assetId: '', damageDescription: '', note: '' });
      load(1);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể gửi báo cáo hỏng.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Báo cáo tài sản hỏng</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Gửi thông báo sự cố hoặc hư hỏng đối với tài sản bạn đang sử dụng
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm({
              assetId: myAssets[0] ? String(myAssets[0].Asset_ID) : '',
              damageDescription: '',
              note: '',
            });
            setDrawerOpen(true);
          }}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Gửi báo cáo hỏng
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <TableSkeleton cols={6} rows={4} />
        ) : items.length === 0 ? (
          <EmptyState description="Bạn chưa gửi báo cáo hư hỏng nào." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Ngày báo cáo</th>
                  <th className="py-3 px-4">Mô tả sự cố</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Phản hồi xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r, idx) => (
                  <tr key={r.Report_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{(page - 1) * 10 + idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{r.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{r.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{formatDate(r.Report_Date)}</td>
                    <td className="py-3 px-4 text-slate-700">{r.Damage_Description}</td>
                    <td className="py-3 px-4"><StatusText status={r.Report_Status} /></td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {r.Note || (r.Processed_By_Name ? `Xử lý bởi ${r.Processed_By_Name}` : '—')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={10} total={total} onPageChange={(next) => { setPage(next); load(next); }} />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title="Báo cáo tài sản hỏng"
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setDrawerOpen(false)} className="flex-1 h-10 rounded-lg border border-slate-200 text-sm font-semibold">
              Hủy
            </button>
            <button type="submit" form="emp-dmg-form" disabled={saving || myAssets.length === 0} className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold disabled:opacity-60">
              {saving ? 'Đang gửi...' : 'Gửi báo cáo'}
            </button>
          </>
        }
      >
        <form id="emp-dmg-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản gặp sự cố <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.assetId}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn tài sản được cấp</option>
              {myAssets.map((a) => (
                <option key={a.Asset_ID} value={a.Asset_ID}>
                  {a.Asset_Code} - {a.Asset_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Mô tả tình trạng hư hỏng <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={4}
              required
              maxLength={255}
              value={form.damageDescription}
              onChange={(e) => setForm({ ...form, damageDescription: e.target.value })}
              placeholder="Mô tả chi tiết lỗi hoặc tình trạng hư hỏng..."
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú thêm</label>
            <textarea
              rows={2}
              maxLength={255}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
