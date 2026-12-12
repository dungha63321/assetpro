import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Edit3,
  Eye,
  FileX2,
  Percent,
  Plus,
  Search,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/api.ts';
import { formatCurrency, formatDate, formatNumber, toInputDate } from '../../lib/format.ts';
import type {
  Asset,
  AssetDamageReport,
  AssetHistory,
  Depreciation,
  Disposal,
  Maintenance,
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

/* ========================== BẢO TRÌ ========================== */

export function AdminMaintenanceView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Maintenance[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalRequests: 0,
    inProgressCount: 0,
    completedCount: 0,
    cancelledCount: 0,
  });
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterAsset, setFilterAsset] = useState('');
  const [filterStatus, setFilterStatus] = useState('Tất cả');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Maintenance | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    maintenanceDate: new Date().toISOString().slice(0, 10),
    maintenanceType: 'Sửa chữa định kỳ',
    description: '',
    cost: '',
    provider: '',
    maintenanceStatus: 'Đang xử lý',
    completionDate: '',
    note: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<Maintenance | null>(null);

  useEffect(() => {
    apiGet<{ items: Asset[] }>('/api/admin/assets?all=true')
      .then((res) => setAssets(res.items || []))
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (filterAsset) params.set('assetId', filterAsset);
      if (filterStatus !== 'Tất cả') params.set('status', filterStatus);

      const res = await apiGet<{
        items: Maintenance[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/maintenance?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách bảo trì.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, filterAsset, filterStatus]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        assetId: Number(form.assetId),
        maintenanceDate: form.maintenanceDate,
        maintenanceType: form.maintenanceType || null,
        description: form.description || null,
        cost: form.cost ? Number(form.cost) : null,
        provider: form.provider || null,
        maintenanceStatus: form.maintenanceStatus,
        completionDate: form.completionDate || null,
        note: form.note || null,
      };
      if (editing) {
        await apiPut(`/api/admin/maintenance/${editing.Maintenance_ID}`, payload);
        onToast('success', 'Cập nhật phiếu bảo trì thành công.');
      } else {
        await apiPost('/api/admin/maintenance', payload);
        onToast('success', 'Tạo yêu cầu bảo trì thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu phiếu bảo trì.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/maintenance/${deleteTarget.Maintenance_ID}`);
      onToast('success', 'Đã xóa phiếu bảo trì.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa phiếu bảo trì.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Quản lý bảo trì</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Theo dõi và xử lý việc bảo trì, sửa chữa các tài sản bị hỏng hoặc cần bảo dưỡng
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({
              assetId: assets[0] ? String(assets[0].Asset_ID) : '',
              maintenanceDate: new Date().toISOString().slice(0, 10),
              maintenanceType: 'Sửa chữa định kỳ',
              description: '',
              cost: '',
              provider: '',
              maintenanceStatus: 'Đang xử lý',
              completionDate: '',
              note: '',
            });
            setDrawerOpen(true);
          }}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Tạo yêu cầu bảo trì
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số yêu cầu"
          value={formatNumber(stats.totalRequests)}
          icon={<Wrench className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Đang xử lý"
          value={formatNumber(stats.inProgressCount)}
          icon={<Clock className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Đã hoàn thành"
          value={formatNumber(stats.completedCount)}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Tạm dừng / Hủy"
          value={formatNumber(stats.cancelledCount)}
          icon={<XCircle className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filterAsset}
              onChange={(e) => setFilterAsset(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="">Tất cả tài sản</option>
              {assets.map((a) => (
                <option key={a.Asset_ID} value={a.Asset_ID}>
                  {a.Asset_Code} - {a.Asset_Name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="Tất cả">Tất cả trạng thái</option>
              <option value="Đang xử lý">Đang xử lý</option>
              <option value="Đã hoàn thành">Đã hoàn thành</option>
              <option value="Tạm dừng">Tạm dừng</option>
            </select>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo tài sản, nội dung, đơn vị..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton cols={7} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Mã bảo trì</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Nội dung bảo trì</th>
                  <th className="py-3 px-4">Ngày yêu cầu</th>
                  <th className="py-3 px-4">Đơn vị / Chi phí</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((m, idx) => (
                  <tr key={m.Maintenance_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      MT{String(m.Maintenance_ID).padStart(3, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{m.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{m.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700">{m.Description || m.Maintenance_Type || '—'}</div>
                      {m.Maintenance_Type && m.Description && (
                        <div className="text-xs text-slate-400">{m.Maintenance_Type}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(m.Maintenance_Date)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="text-slate-700">{m.Provider || '—'}</div>
                      <div className="font-mono-num text-slate-500">{formatCurrency(m.Cost)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={m.Maintenance_Status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(m);
                            setForm({
                              assetId: String(m.Asset_ID),
                              maintenanceDate: toInputDate(m.Maintenance_Date),
                              maintenanceType: m.Maintenance_Type || '',
                              description: m.Description || '',
                              cost: m.Cost !== null ? String(m.Cost) : '',
                              provider: m.Provider || '',
                              maintenanceStatus: m.Maintenance_Status,
                              completionDate: toInputDate(m.Completion_Date),
                              note: m.Note || '',
                            });
                            setDrawerOpen(true);
                          }}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={page}
          pageSize={10}
          total={total}
          itemLabel="bản ghi"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Cập nhật bảo trì' : 'Tạo yêu cầu bảo trì'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="flex-1 h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="maint-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="maint-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
              disabled={Boolean(editing)}
              value={form.assetId}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn tài sản</option>
              {assets.map((a) => (
                <option key={a.Asset_ID} value={a.Asset_ID}>
                  {a.Asset_Code} - {a.Asset_Name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ngày yêu cầu <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={form.maintenanceDate}
                onChange={(e) => setForm({ ...form, maintenanceDate: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ngày hoàn thành
              </label>
              <input
                type="date"
                value={form.completionDate}
                onChange={(e) => setForm({ ...form, completionDate: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại bảo trì</label>
            <input
              type="text"
              value={form.maintenanceType}
              onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nội dung bảo trì
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chi phí (VNĐ)
              </label>
              <input
                type="number"
                min="0"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Đơn vị thực hiện
              </label>
              <input
                type="text"
                value={form.provider}
                onChange={(e) => setForm({ ...form, provider: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Trạng thái <span className="text-red-500">*</span>
            </label>
            <select
              value={form.maintenanceStatus}
              onChange={(e) => setForm({ ...form, maintenanceStatus: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="Đang xử lý">Đang xử lý</option>
              <option value="Đã hoàn thành">Đã hoàn thành</option>
              <option value="Tạm dừng">Tạm dừng</option>
            </select>
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa phiếu bảo trì" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">Xác nhận xóa phiếu bảo trì này?</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold">
            Hủy
          </button>
          <button type="button" onClick={handleDelete} className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold">
            Xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}

/* ========================== THANH LÝ TÀI SẢN ========================== */

export function AdminDisposalsView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Disposal[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalDisposals: 0,
    processedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
  });
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('Tất cả');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Disposal | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    disposalDate: new Date().toISOString().slice(0, 10),
    reason: '',
    disposalValue: '',
    disposalStatus: 'Đã xử lý',
    note: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<Disposal | null>(null);

  useEffect(() => {
    apiGet<{ items: Asset[] }>('/api/admin/assets?all=true')
      .then((res) => setAssets(res.items || []))
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (filterStatus !== 'Tất cả') params.set('status', filterStatus);

      const res = await apiGet<{
        items: Disposal[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/disposals?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách thanh lý.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, filterStatus]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        assetId: Number(form.assetId),
        disposalDate: form.disposalDate,
        reason: form.reason,
        disposalValue: form.disposalValue ? Number(form.disposalValue) : null,
        disposalStatus: form.disposalStatus,
        note: form.note || null,
      };
      if (editing) {
        await apiPut(`/api/admin/disposals/${editing.Disposal_ID}`, payload);
        onToast('success', 'Cập nhật phiếu thanh lý thành công.');
      } else {
        await apiPost('/api/admin/disposals', payload);
        onToast('success', 'Thanh lý tài sản thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu phiếu thanh lý.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/disposals/${deleteTarget.Disposal_ID}`);
      onToast('success', 'Đã xóa phiếu thanh lý.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa phiếu thanh lý.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Thanh lý tài sản</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Thực hiện thanh lý các tài sản không còn sử dụng được hoặc hết nhu cầu sử dụng
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({
              assetId: assets[0] ? String(assets[0].Asset_ID) : '',
              disposalDate: new Date().toISOString().slice(0, 10),
              reason: '',
              disposalValue: '',
              disposalStatus: 'Đã xử lý',
              note: '',
            });
            setDrawerOpen(true);
          }}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Thanh lý tài sản
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số tài sản thanh lý"
          value={formatNumber(stats.totalDisposals)}
          icon={<FileX2 className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Đã xử lý"
          value={formatNumber(stats.processedCount)}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Đang xử lý"
          value={formatNumber(stats.pendingCount)}
          icon={<Clock className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Từ chối"
          value={formatNumber(stats.rejectedCount)}
          icon={<XCircle className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="Tất cả">Tất cả trạng thái</option>
            <option value="Đã xử lý">Đã xử lý</option>
            <option value="Đang xử lý">Đang xử lý</option>
            <option value="Từ chối">Từ chối</option>
          </select>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo mã tài sản, tên, lý do..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton cols={8} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Mã tài sản</th>
                  <th className="py-3 px-4">Tên tài sản</th>
                  <th className="py-3 px-4">Người thực hiện</th>
                  <th className="py-3 px-4">Ngày thanh lý</th>
                  <th className="py-3 px-4 text-right">Giá trị thanh lý</th>
                  <th className="py-3 px-4">Lý do thanh lý</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((d, idx) => (
                  <tr key={d.Disposal_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      {d.Asset_Code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{d.Asset_Name}</div>
                      <div className="text-xs text-slate-400">{d.AssetType_Name}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{d.Disposal_By_Name || '—'}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(d.Disposal_Date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {formatCurrency(d.Disposal_Value)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{d.Reason}</td>
                    <td className="py-3 px-4">
                      <StatusText status={d.Disposal_Status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(d);
                            setForm({
                              assetId: String(d.Asset_ID),
                              disposalDate: toInputDate(d.Disposal_Date),
                              reason: d.Reason,
                              disposalValue:
                                d.Disposal_Value !== null ? String(d.Disposal_Value) : '',
                              disposalStatus: d.Disposal_Status,
                              note: d.Note || '',
                            });
                            setDrawerOpen(true);
                          }}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(d)}
                          className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={page}
          pageSize={10}
          total={total}
          itemLabel="bản ghi"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Cập nhật phiếu thanh lý' : 'Thanh lý tài sản'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setDrawerOpen(false)} className="flex-1 h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold">
              Hủy
            </button>
            <button type="submit" form="disposal-form" disabled={saving} className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold">
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="disposal-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
              disabled={Boolean(editing)}
              value={form.assetId}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn tài sản</option>
              {assets.map((a) => (
                <option key={a.Asset_ID} value={a.Asset_ID}>
                  {a.Asset_Code} - {a.Asset_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ngày thanh lý <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.disposalDate}
              onChange={(e) => setForm({ ...form, disposalDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Giá trị thanh lý (VNĐ)
            </label>
            <input
              type="number"
              min="0"
              value={form.disposalValue}
              onChange={(e) => setForm({ ...form, disposalValue: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Lý do thanh lý <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Trạng thái <span className="text-red-500">*</span>
            </label>
            <select
              value={form.disposalStatus}
              onChange={(e) => setForm({ ...form, disposalStatus: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="Đã xử lý">Đã xử lý</option>
              <option value="Đang xử lý">Đang xử lý</option>
              <option value="Từ chối">Từ chối</option>
            </select>
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa phiếu thanh lý" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">Xác nhận xóa bản ghi thanh lý này?</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold">
            Hủy
          </button>
          <button type="button" onClick={handleDelete} className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold">
            Xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}

/* ========================== KHẤU HAO ========================== */

export function AdminDepreciationView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Depreciation[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalAssets: 0,
    totalDepreciated: 0,
    totalRemaining: 0,
    avgRate: 0,
  });
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterAsset, setFilterAsset] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Depreciation | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    depreciationDate: new Date().toISOString().slice(0, 10),
    originalValue: '',
    depreciationRate: '12.5',
    depreciationAmount: '',
    remainingValue: '',
    note: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<Depreciation | null>(null);

  useEffect(() => {
    apiGet<{ items: Asset[] }>('/api/admin/assets?all=true')
      .then((res) => setAssets(res.items || []))
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (filterAsset) params.set('assetId', filterAsset);

      const res = await apiGet<{
        items: Depreciation[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/depreciation?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải dữ liệu khấu hao.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, filterAsset]);

  function recalcValues(origStr: string, rateStr: string) {
    const orig = Number(origStr);
    const rate = Number(rateStr);
    if (Number.isFinite(orig) && orig >= 0 && Number.isFinite(rate) && rate >= 0) {
      const amt = Math.round((orig * rate) / 100);
      const rem = Math.max(0, orig - amt);
      return { amt: String(amt), rem: String(rem) };
    }
    return { amt: '', rem: '' };
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        assetId: Number(form.assetId),
        depreciationDate: form.depreciationDate,
        originalValue: Number(form.originalValue),
        depreciationRate: Number(form.depreciationRate),
        depreciationAmount: form.depreciationAmount ? Number(form.depreciationAmount) : undefined,
        remainingValue: form.remainingValue ? Number(form.remainingValue) : undefined,
        note: form.note || null,
      };
      if (editing) {
        await apiPut(`/api/admin/depreciation/${editing.Depreciation_ID}`, payload);
        onToast('success', 'Cập nhật khấu hao thành công.');
      } else {
        await apiPost('/api/admin/depreciation', payload);
        onToast('success', 'Thêm bản ghi khấu hao thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu khấu hao.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/depreciation/${deleteTarget.Depreciation_ID}`);
      onToast('success', 'Đã xóa bản ghi khấu hao.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa bản ghi khấu hao.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Quản lý khấu hao</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Theo dõi và cập nhật giá trị khấu hao của tài sản theo thời gian sử dụng
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            const firstAsset = assets[0];
            const orig = firstAsset?.Purchase_Price ? String(firstAsset.Purchase_Price) : '';
            const calc = recalcValues(orig, '12.5');
            setForm({
              assetId: firstAsset ? String(firstAsset.Asset_ID) : '',
              depreciationDate: new Date().toISOString().slice(0, 10),
              originalValue: orig,
              depreciationRate: '12.5',
              depreciationAmount: calc.amt,
              remainingValue: calc.rem,
              note: '',
            });
            setDrawerOpen(true);
          }}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Cập nhật khấu hao
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số tài sản khấu hao"
          value={formatNumber(stats.totalAssets)}
          subtext="tài sản"
          icon={<Coins className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Tổng giá trị khấu hao đã trích"
          value={formatCurrency(stats.totalDepreciated, '')}
          subtext="VNĐ"
          icon={<Calculator className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Giá trị còn lại của tài sản"
          value={formatCurrency(stats.totalRemaining, '')}
          subtext="VNĐ"
          icon={<Clock className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Tỷ lệ khấu hao trung bình"
          value={`${Number(stats.avgRate || 0).toFixed(1)}%`}
          subtext="/năm"
          icon={<Percent className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <select
            value={filterAsset}
            onChange={(e) => setFilterAsset(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="">Tất cả tài sản</option>
            {assets.map((a) => (
              <option key={a.Asset_ID} value={a.Asset_ID}>
                {a.Asset_Code} - {a.Asset_Name}
              </option>
            ))}
          </select>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo mã tài sản, tên tài sản..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton cols={8} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Mã tài sản</th>
                  <th className="py-3 px-4">Tên tài sản</th>
                  <th className="py-3 px-4">Ngày tính</th>
                  <th className="py-3 px-4 text-right">Giá trị ban đầu</th>
                  <th className="py-3 px-4 text-right">Giá trị khấu hao</th>
                  <th className="py-3 px-4 text-right">Giá trị còn lại</th>
                  <th className="py-3 px-4 text-right">Tỷ lệ (%)</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((dp, idx) => (
                  <tr key={dp.Depreciation_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      {dp.Asset_Code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{dp.Asset_Name}</div>
                      <div className="text-xs text-slate-400">{dp.AssetType_Name}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(dp.Depreciation_Date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      {formatCurrency(dp.Original_Value, '')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-amber-700">
                      {formatCurrency(dp.Depreciation_Amount, '')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-semibold">
                      {formatCurrency(dp.Remaining_Value, '')}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {Number(dp.Depreciation_Rate).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(dp);
                            setForm({
                              assetId: String(dp.Asset_ID),
                              depreciationDate: toInputDate(dp.Depreciation_Date),
                              originalValue: String(dp.Original_Value),
                              depreciationRate: String(dp.Depreciation_Rate),
                              depreciationAmount: String(dp.Depreciation_Amount),
                              remainingValue: String(dp.Remaining_Value),
                              note: dp.Note || '',
                            });
                            setDrawerOpen(true);
                          }}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(dp)}
                          className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={page}
          pageSize={10}
          total={total}
          itemLabel="bản ghi"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Sửa bản ghi khấu hao' : 'Cập nhật khấu hao tài sản'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setDrawerOpen(false)} className="flex-1 h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold">
              Hủy
            </button>
            <button type="submit" form="dep-form" disabled={saving} className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold">
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="dep-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
              disabled={Boolean(editing)}
              value={form.assetId}
              onChange={(e) => {
                const selected = assets.find((a) => String(a.Asset_ID) === e.target.value);
                const orig = selected?.Purchase_Price ? String(selected.Purchase_Price) : form.originalValue;
                const calc = recalcValues(orig, form.depreciationRate);
                setForm({
                  ...form,
                  assetId: e.target.value,
                  originalValue: orig,
                  depreciationAmount: calc.amt || form.depreciationAmount,
                  remainingValue: calc.rem || form.remainingValue,
                });
              }}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn tài sản</option>
              {assets.map((a) => (
                <option key={a.Asset_ID} value={a.Asset_ID}>
                  {a.Asset_Code} - {a.Asset_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ngày tính khấu hao <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.depreciationDate}
              onChange={(e) => setForm({ ...form, depreciationDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Giá trị ban đầu (VNĐ) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                required
                value={form.originalValue}
                onChange={(e) => {
                  const calc = recalcValues(e.target.value, form.depreciationRate);
                  setForm({
                    ...form,
                    originalValue: e.target.value,
                    depreciationAmount: calc.amt,
                    remainingValue: calc.rem,
                  });
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tỷ lệ khấu hao (%) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                value={form.depreciationRate}
                onChange={(e) => {
                  const calc = recalcValues(form.originalValue, e.target.value);
                  setForm({
                    ...form,
                    depreciationRate: e.target.value,
                    depreciationAmount: calc.amt,
                    remainingValue: calc.rem,
                  });
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Giá trị đã khấu hao
              </label>
              <input
                type="number"
                min="0"
                value={form.depreciationAmount}
                onChange={(e) => setForm({ ...form, depreciationAmount: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Giá trị còn lại
              </label>
              <input
                type="number"
                min="0"
                value={form.remainingValue}
                onChange={(e) => setForm({ ...form, remainingValue: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú</label>
            <textarea
              rows={3}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa bản ghi khấu hao" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">Xác nhận xóa bản ghi khấu hao này?</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold">
            Hủy
          </button>
          <button type="button" onClick={handleDelete} className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold">
            Xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}

/* ========================== BÁO CÁO TÀI SẢN HỎNG (ADMIN) ========================== */

export function AdminDamageReportsView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<AssetDamageReport[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalReports: 0,
    pendingReports: 0,
    processingReports: 0,
    resolvedReports: 0,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('Tất cả');

  const [processingItem, setProcessingItem] = useState<AssetDamageReport | null>(null);
  const [processForm, setProcessForm] = useState({ reportStatus: 'Đã xử lý', note: '' });
  const [saving, setSaving] = useState(false);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      if (globalSearch.trim()) params.set('search', globalSearch.trim());
      if (filterStatus !== 'Tất cả') params.set('status', filterStatus);
      const res = await apiGet<{
        items: AssetDamageReport[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/damage-reports?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải báo cáo hỏng.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, filterStatus]);

  async function handleProcess(e: React.FormEvent) {
    e.preventDefault();
    if (!processingItem) return;
    setSaving(true);
    try {
      await apiPut(`/api/admin/damage-reports/${processingItem.Report_ID}/process`, processForm);
      onToast('success', 'Đã cập nhật trạng thái báo cáo hỏng và gửi thông báo cho nhân viên.');
      setProcessingItem(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xử lý báo cáo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Quản lý báo cáo tài sản hỏng</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Tiếp nhận và xử lý các báo cáo sự cố tài sản do nhân viên gửi lên
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard tone="blue" label="Tổng báo cáo" value={formatNumber(stats.totalReports)} icon={<AlertTriangle className="w-5 h-5" />} />
        <StatCard tone="amber" label="Chờ xử lý" value={formatNumber(stats.pendingReports)} icon={<Clock className="w-5 h-5" />} />
        <StatCard tone="purple" label="Đang xử lý" value={formatNumber(stats.processingReports)} icon={<Wrench className="w-5 h-5" />} />
        <StatCard tone="green" label="Đã xử lý" value={formatNumber(stats.resolvedReports)} icon={<CheckCircle2 className="w-5 h-5" />} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="Tất cả">Tất cả trạng thái</option>
            <option value="Chờ xử lý">Chờ xử lý</option>
            <option value="Đang xử lý">Đang xử lý</option>
            <option value="Đã xử lý">Đã xử lý</option>
            <option value="Từ chối">Từ chối</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton cols={7} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Người báo cáo</th>
                  <th className="py-3 px-4">Ngày báo cáo</th>
                  <th className="py-3 px-4">Mô tả sự cố</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Xử lý</th>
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
                    <td className="py-3 px-4 font-medium text-slate-700">{r.Employee_Name}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{formatDate(r.Report_Date)}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs">{r.Damage_Description}</td>
                    <td className="py-3 px-4"><StatusText status={r.Report_Status} /></td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setProcessingItem(r);
                          setProcessForm({ reportStatus: r.Report_Status === 'Chờ xử lý' ? 'Đã xử lý' : r.Report_Status, note: r.Note || '' });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 text-xs font-semibold"
                      >
                        Xử lý
                      </button>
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
        open={Boolean(processingItem)}
        title="Xử lý báo cáo tài sản hỏng"
        onClose={() => setProcessingItem(null)}
        footer={
          <>
            <button type="button" onClick={() => setProcessingItem(null)} className="flex-1 h-10 rounded-lg border border-slate-200 text-sm font-semibold">
              Hủy
            </button>
            <button type="submit" form="dmg-proc-form" disabled={saving} className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold">
              {saving ? 'Đang lưu...' : 'Cập nhật'}
            </button>
          </>
        }
      >
        {processingItem && (
          <form id="dmg-proc-form" onSubmit={handleProcess} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#0F2942]">{processingItem.Asset_Code} - {processingItem.Asset_Name}</div>
              <div className="text-slate-600">Người báo cáo: {processingItem.Employee_Name}</div>
              <div className="text-slate-700 pt-1">{processingItem.Damage_Description}</div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Trạng thái xử lý</label>
              <select
                value={processForm.reportStatus}
                onChange={(e) => setProcessForm({ ...processForm, reportStatus: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="Chờ xử lý">Chờ xử lý</option>
                <option value="Đang xử lý">Đang xử lý</option>
                <option value="Đã xử lý">Đã xử lý</option>
                <option value="Từ chối">Từ chối</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú phản hồi</label>
              <textarea
                rows={4}
                value={processForm.note}
                onChange={(e) => setProcessForm({ ...processForm, note: e.target.value })}
                placeholder="Nhập hướng xử lý, kết quả kiểm tra..."
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

/* ========================== LỊCH SỬ HOẠT ĐỘNG TÀI SẢN ========================== */

export function AdminAssetHistoryView({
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

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      const res = await apiGet<{ items: AssetHistory[]; total: number }>(
        `/api/admin/asset-history?${params.toString()}`
      );
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải lịch sử hoạt động.');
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
        <h1 className="text-2xl font-bold text-[#0F2942]">Lịch sử hoạt động tài sản</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Theo dõi toàn bộ quá trình cấp phát, sử dụng, điều chuyển và thu hồi tài sản
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex justify-end">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo tài sản, nhân viên, ghi chú..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton cols={7} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">STT</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Nhân viên</th>
                  <th className="py-3 px-4">Phòng ban</th>
                  <th className="py-3 px-4">Ngày bắt đầu</th>
                  <th className="py-3 px-4">Ngày kết thúc</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((h, idx) => (
                  <tr key={h.History_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{(page - 1) * 10 + idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{h.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{h.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{h.Employee_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{h.Department_Name || '—'}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{formatDate(h.Start_Date)}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{h.End_Date ? formatDate(h.End_Date) : 'Hiện tại'}</td>
                    <td className="py-3 px-4"><StatusText status={h.Usage_Status} /></td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{h.Note || '—'}</td>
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
