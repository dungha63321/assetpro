import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Info,
  Layers,
  PauseCircle,
  Plus,
  Search,
  Shield,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/api.ts';
import { exportToExcelCsv, formatDate, formatNumber, toInputDate } from '../../lib/format.ts';
import type { AssetType, Department, Employee, RoleItem, UserAccount } from '../../types.ts';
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

/* ========================== LOẠI TÀI SẢN ========================== */

export function AdminAssetTypesView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<AssetType[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalTypes: 0,
    activeTypes: 0,
    inactiveTypes: 0,
    totalLinkedAssets: 0,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AssetType | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ assetTypeName: '', description: '', isActive: true });
  const [viewItem, setViewItem] = useState<AssetType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssetType | null>(null);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const q = (search || globalSearch).trim();
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: '10',
        status,
      });
      if (q) params.set('search', q);
      const res = await apiGet<{
        items: AssetType[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/asset-types?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải loại tài sản.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, status]);

  function openCreate() {
    setEditing(null);
    setForm({ assetTypeName: '', description: '', isActive: true });
    setDrawerOpen(true);
  }

  function openEdit(item: AssetType) {
    setEditing(item);
    setForm({
      assetTypeName: item.AssetType_Name,
      description: item.Description || '',
      isActive: Boolean(item.Is_Active),
    });
    setDrawerOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiPut(`/api/admin/asset-types/${editing.AssetType_ID}`, form);
        onToast('success', 'Cập nhật loại tài sản thành công.');
      } else {
        await apiPost('/api/admin/asset-types', form);
        onToast('success', 'Thêm loại tài sản thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu loại tài sản.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/asset-types/${deleteTarget.AssetType_ID}`);
      onToast('success', 'Đã xóa loại tài sản.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa loại tài sản.');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Quản lý loại tài sản</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Danh sách và quản lý các loại tài sản trong hệ thống
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng loại tài sản"
          value={formatNumber(stats.totalTypes)}
          icon={<Tag className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Đang sử dụng"
          value={formatNumber(stats.activeTypes)}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Ngừng sử dụng"
          value={formatNumber(stats.inactiveTypes)}
          icon={<PauseCircle className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Tài sản liên kết"
          value={formatNumber(stats.totalLinkedAssets)}
          icon={<Layers className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Thêm loại tài sản
            </button>
            <button
              type="button"
              onClick={() =>
                exportToExcelCsv(
                  'loai-tai-san.csv',
                  ['STT', 'Mã loại', 'Tên loại tài sản', 'Mô tả', 'Trạng thái', 'Số lượng tài sản'],
                  items.map((x, i) => [
                    (page - 1) * 10 + i + 1,
                    `LT${String(x.AssetType_ID).padStart(2, '0')}`,
                    x.AssetType_Name,
                    x.Description || '',
                    x.Is_Active ? 'Đang sử dụng' : 'Ngừng sử dụng',
                    x.Asset_Count ?? 0,
                  ])
                )
              }
              className="h-9 px-3.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Xuất Excel
            </button>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang sử dụng</option>
              <option value="inactive">Ngừng sử dụng</option>
            </select>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm kiếm loại tài sản, mô tả..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#1677FF]"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton cols={6} rows={5} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-14">STT</th>
                  <th className="py-3 px-4">Mã loại</th>
                  <th className="py-3 px-4">Tên loại tài sản</th>
                  <th className="py-3 px-4">Mô tả</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Số lượng tài sản</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={item.AssetType_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">
                      LT{String(item.AssetType_ID).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942]">{item.AssetType_Name}</td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                      {item.Description || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={item.Is_Active ? 'Đang sử dụng' : 'Ngừng sử dụng'} />
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-700">
                      {item.Asset_Count ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewItem(item)}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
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
          itemLabel="loại tài sản"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Cập nhật loại tài sản' : 'Thêm loại tài sản'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="flex-1 h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="asset-type-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold hover:bg-[#0B5ED7]"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="asset-type-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tên loại tài sản <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.assetTypeName}
              onChange={(e) => setForm({ ...form, assetTypeName: e.target.value })}
              placeholder="Nhập tên loại tài sản"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mô tả</label>
            <textarea
              rows={4}
              maxLength={255}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Nhập mô tả loại tài sản"
              className="w-full p-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
            <div className="text-right text-[11px] text-slate-400 mt-1 tabular-nums">
              {form.description.length}/255
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Trạng thái <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-6 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={form.isActive}
                  onChange={() => setForm({ ...form, isActive: true })}
                  className="text-[#1677FF]"
                />
                Đang sử dụng
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={!form.isActive}
                  onChange={() => setForm({ ...form, isActive: false })}
                  className="text-[#1677FF]"
                />
                Ngừng sử dụng
              </label>
            </div>
          </div>

          <div className="rounded-xl bg-[#F0F7FF] border border-[#DCEBFF] p-4 text-xs text-slate-600 space-y-1">
            <div className="font-bold text-[#1677FF] flex items-center gap-1.5">
              <Info className="w-4 h-4" />
              Lưu ý:
            </div>
            <p>Không thể tạo loại tài sản trùng tên.</p>
            <p>Khi loại tài sản đang được sử dụng bởi tài sản, không thể xóa.</p>
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(viewItem)} title="Chi tiết loại tài sản" onClose={() => setViewItem(null)}>
        {viewItem && (
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-500">Tên loại tài sản:</span>
              <div className="font-bold text-[#0F2942]">{viewItem.AssetType_Name}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Mô tả:</span>
              <div className="text-slate-700">{viewItem.Description || '—'}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Trạng thái:</span>
              <div className="mt-1">
                <StatusText status={viewItem.Is_Active ? 'Đang sử dụng' : 'Ngừng sử dụng'} />
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Số lượng tài sản thuộc loại này:</span>
              <div className="font-bold tabular-nums">{viewItem.Asset_Count ?? 0}</div>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa loại tài sản" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">
          Xác nhận xóa loại tài sản <span className="font-bold">{deleteTarget?.AssetType_Name}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold"
          >
            Xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}

/* ========================== PHÒNG BAN ========================== */

export function AdminDepartmentsView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Department[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalDepartments: 0,
    activeDepartments: 0,
    inactiveDepartments: 0,
    totalEmployees: 0,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ departmentName: '', description: '', isActive: true });
  const [viewItem, setViewItem] = useState<Department | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const q = (search || globalSearch).trim();
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: '10',
        status,
      });
      if (q) params.set('search', q);
      const res = await apiGet<{
        items: Department[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/departments?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách phòng ban.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, status]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiPut(`/api/admin/departments/${editing.Department_ID}`, form);
        onToast('success', 'Cập nhật phòng ban thành công.');
      } else {
        await apiPost('/api/admin/departments', form);
        onToast('success', 'Thêm phòng ban thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu phòng ban.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/departments/${deleteTarget.Department_ID}`);
      onToast('success', 'Đã xóa phòng ban.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa phòng ban.');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Quản lý phòng ban</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Danh sách và quản lý các phòng ban trong hệ thống
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số phòng ban"
          value={formatNumber(stats.totalDepartments)}
          icon={<Building2 className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Phòng ban đang hoạt động"
          value={formatNumber(stats.activeDepartments)}
          icon={<Users className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Phòng ban tạm ngưng"
          value={formatNumber(stats.inactiveDepartments)}
          icon={<PauseCircle className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Tổng số nhân viên"
          value={formatNumber(stats.totalEmployees)}
          icon={<UserCheck className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({ departmentName: '', description: '', isActive: true });
                setDrawerOpen(true);
              }}
              className="h-9 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Thêm mới phòng ban
            </button>
            <button
              type="button"
              onClick={() =>
                exportToExcelCsv(
                  'phong-ban.csv',
                  ['STT', 'Mã phòng ban', 'Tên phòng ban', 'Mô tả', 'Trạng thái', 'Số nhân viên', 'Số tài sản'],
                  items.map((d, i) => [
                    (page - 1) * 10 + i + 1,
                    `P${String(d.Department_ID).padStart(3, '0')}`,
                    d.Department_Name,
                    d.Description || '',
                    d.Is_Active ? 'Hoạt động' : 'Tạm ngưng',
                    d.Employee_Count ?? 0,
                    d.Asset_Count ?? 0,
                  ])
                )
              }
              className="h-9 px-3.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Xuất Excel
            </button>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-medium bg-white"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Hoạt động</option>
              <option value="inactive">Tạm ngưng</option>
            </select>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm kiếm theo tên phòng ban..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#1677FF]"
            />
          </div>
        </div>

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
                  <th className="py-3 px-4">Mã phòng ban</th>
                  <th className="py-3 px-4">Tên phòng ban</th>
                  <th className="py-3 px-4">Mô tả</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Số nhân viên</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((d, idx) => (
                  <tr key={d.Department_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">
                      P{String(d.Department_ID).padStart(3, '0')}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942]">{d.Department_Name}</td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                      {d.Description || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={d.Is_Active ? 'Hoạt động' : 'Tạm ngưng'} />
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-700">
                      {d.Employee_Count ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewItem(d)}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(d);
                            setForm({
                              departmentName: d.Department_Name,
                              description: d.Description || '',
                              isActive: Boolean(d.Is_Active),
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
          itemLabel="phòng ban"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Cập nhật phòng ban' : 'Thêm mới phòng ban'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="flex-1 h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="dept-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold hover:bg-[#0B5ED7]"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="dept-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tên phòng ban <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.departmentName}
              onChange={(e) => setForm({ ...form, departmentName: e.target.value })}
              placeholder="Nhập tên phòng ban"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mô tả</label>
            <textarea
              rows={4}
              maxLength={255}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Nhập mô tả phòng ban"
              className="w-full p-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
            <div className="text-right text-[11px] text-slate-400 mt-1 tabular-nums">
              {form.description.length}/255
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Trạng thái <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-6 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={form.isActive}
                  onChange={() => setForm({ ...form, isActive: true })}
                />
                Hoạt động
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={!form.isActive}
                  onChange={() => setForm({ ...form, isActive: false })}
                />
                Tạm ngưng
              </label>
            </div>
          </div>

          <div className="rounded-xl bg-[#F0F7FF] border border-[#DCEBFF] p-4 text-xs text-slate-600 space-y-1">
            <div className="font-bold text-[#1677FF] flex items-center gap-1.5">
              <Info className="w-4 h-4" />
              Lưu ý:
            </div>
            <p>- Tên phòng ban không được trùng với tên đã có.</p>
            <p>- Khi phòng ban đang có nhân viên hoặc tài sản, không thể xóa.</p>
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(viewItem)} title="Chi tiết phòng ban" onClose={() => setViewItem(null)}>
        {viewItem && (
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-500">Tên phòng ban:</span>
              <div className="font-bold text-[#0F2942]">{viewItem.Department_Name}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Mô tả:</span>
              <div>{viewItem.Description || '—'}</div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <span className="text-xs text-slate-500">Số nhân viên:</span>
                <div className="font-bold tabular-nums">{viewItem.Employee_Count ?? 0}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Số tài sản:</span>
                <div className="font-bold tabular-nums">{viewItem.Asset_Count ?? 0}</div>
              </div>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa phòng ban" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">
          Xác nhận xóa phòng ban <span className="font-bold">{deleteTarget?.Department_Name}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold"
          >
            Xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}

/* ========================== NHÂN VIÊN ========================== */

export function AdminEmployeesView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Employee[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalEmployees: 0,
    activeEmployees: 0,
    inactiveEmployees: 0,
    linkedAccounts: 0,
  });
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    gender: 'true',
    dateOfBirth: '',
    phone: '',
    email: '',
    address: '',
    departmentId: '',
    position: '',
    status: true,
  });
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);

  useEffect(() => {
    apiGet<{ items: Department[] }>('/api/admin/departments?all=true')
      .then((res) => setDepartments(res.items || []))
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: '10',
        status: filterStatus,
      });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (filterDept) params.set('departmentId', filterDept);

      const res = await apiGet<{
        items: Employee[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/employees?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách nhân viên.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, filterDept, filterStatus]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        gender: form.gender === '' ? null : form.gender === 'true',
        dateOfBirth: form.dateOfBirth || null,
        phone: form.phone || null,
        email: form.email || null,
        address: form.address || null,
        departmentId: Number(form.departmentId),
        position: form.position || null,
        status: form.status,
      };
      if (editing) {
        await apiPut(`/api/admin/employees/${editing.Employee_ID}`, payload);
        onToast('success', 'Cập nhật nhân viên thành công.');
      } else {
        await apiPost('/api/admin/employees', payload);
        onToast('success', 'Thêm nhân viên thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu nhân viên.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/employees/${deleteTarget.Employee_ID}`);
      onToast('success', 'Đã xóa nhân viên.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa nhân viên.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Quản lý nhân viên</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Danh sách nhân sự và tình trạng sử dụng tài sản được giao
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({
              fullName: '',
              gender: 'true',
              dateOfBirth: '',
              phone: '',
              email: '',
              address: '',
              departmentId: departments[0] ? String(departments[0].Department_ID) : '',
              position: '',
              status: true,
            });
            setDrawerOpen(true);
          }}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <UserPlus className="w-4 h-4" />
          Thêm nhân viên
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng nhân viên"
          value={formatNumber(stats.totalEmployees)}
          icon={<Users className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Đang làm việc"
          value={formatNumber(stats.activeEmployees)}
          icon={<UserCheck className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Đã nghỉ / Tạm ngưng"
          value={formatNumber(stats.inactiveEmployees)}
          icon={<PauseCircle className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Tài khoản hệ thống"
          value={formatNumber(stats.linkedAccounts)}
          icon={<Shield className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="">Tất cả phòng ban</option>
              {departments.map((d) => (
                <option key={d.Department_ID} value={d.Department_ID}>
                  {d.Department_Name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Hoạt động</option>
              <option value="inactive">Ngừng hoạt động</option>
            </select>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm tên, email, SĐT, chức vụ..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#1677FF]"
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
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4">Phòng ban</th>
                  <th className="py-3 px-4">Chức vụ</th>
                  <th className="py-3 px-4">Liên hệ</th>
                  <th className="py-3 px-4 text-right">Tài sản giữ</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((emp, idx) => (
                  <tr key={emp.Employee_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{emp.Full_Name}</div>
                      <div className="text-xs text-slate-400">
                        NV{String(emp.Employee_ID).padStart(3, '0')} ·{' '}
                        {emp.Gender === true ? 'Nam' : emp.Gender === false ? 'Nữ' : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{emp.Department_Name || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{emp.Position || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{emp.Email || '—'}</div>
                      <div className="text-slate-400 tabular-nums">{emp.Phone || ''}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#1677FF]">
                      {emp.Assigned_Assets ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={emp.Status ? 'Hoạt động' : 'Ngừng hoạt động'} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(emp);
                            setForm({
                              fullName: emp.Full_Name,
                              gender: emp.Gender === null ? '' : emp.Gender ? 'true' : 'false',
                              dateOfBirth: toInputDate(emp.Date_Of_Birth),
                              phone: emp.Phone || '',
                              email: emp.Email || '',
                              address: emp.Address || '',
                              departmentId: String(emp.Department_ID),
                              position: emp.Position || '',
                              status: Boolean(emp.Status),
                            });
                            setDrawerOpen(true);
                          }}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(emp)}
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
          itemLabel="nhân viên"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Cập nhật nhân viên' : 'Thêm mới nhân viên'}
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
              form="emp-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="emp-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Họ và tên <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Giới tính</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="true">Nam</option>
                <option value="false">Nữ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ngày sinh</label>
              <input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Phòng ban <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn phòng ban</option>
              {departments.map((d) => (
                <option key={d.Department_ID} value={d.Department_ID}>
                  {d.Department_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chức vụ</label>
            <input
              type="text"
              value={form.position}
              onChange={(e) => setForm({ ...form, position: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Số điện thoại</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Địa chỉ</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.checked })}
            />
            Đang hoạt động
          </label>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa nhân viên" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">
          Xác nhận xóa nhân viên <span className="font-bold">{deleteTarget?.Full_Name}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold"
          >
            Xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}

/* ========================== TÀI KHOẢN NGƯỜI DÙNG ========================== */

export function AdminUsersView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<UserAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    username: '',
    password: '',
    employeeId: '',
    roleId: '',
    email: '',
    phone: '',
    address: '',
    isActive: true,
  });

  useEffect(() => {
    Promise.all([
      apiGet<{ items: Employee[] }>('/api/admin/employees?all=true'),
      apiGet<{ items: RoleItem[] }>('/api/admin/roles'),
    ])
      .then(([eRes, rRes]) => {
        setEmployees(eRes.items || []);
        setRoles(rRes.items || []);
      })
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      if (globalSearch.trim()) params.set('search', globalSearch.trim());
      const res = await apiGet<{ items: UserAccount[]; total: number }>(
        `/api/admin/users?${params.toString()}`
      );
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiPut(`/api/admin/users/${editing.User_ID}`, {
          roleId: Number(form.roleId),
          email: form.email || null,
          phone: form.phone || null,
          address: form.address || null,
          isActive: form.isActive,
          password: form.password || undefined,
        });
        onToast('success', 'Cập nhật tài khoản thành công.');
      } else {
        await apiPost('/api/admin/users', {
          username: form.username,
          password: form.password,
          employeeId: Number(form.employeeId),
          roleId: Number(form.roleId),
          email: form.email || null,
          phone: form.phone || null,
          address: form.address || null,
          isActive: form.isActive,
        });
        onToast('success', 'Tạo tài khoản mới thành công.');
      }
      setDrawerOpen(false);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu tài khoản.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Tài khoản người dùng</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Quản lý tài khoản đăng nhập và phân quyền ADMIN / EMPLOYEE
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({
              username: '',
              password: '',
              employeeId: employees[0] ? String(employees[0].Employee_ID) : '',
              roleId: roles[0] ? String(roles[0].Role_ID) : '',
              email: '',
              phone: '',
              address: '',
              isActive: true,
            });
            setDrawerOpen(true);
          }}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Tạo tài khoản
        </button>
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
                  <th className="py-3 px-4">Tên đăng nhập</th>
                  <th className="py-3 px-4">Nhân viên</th>
                  <th className="py-3 px-4">Phòng ban</th>
                  <th className="py-3 px-4">Vai trò</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((u, idx) => (
                  <tr key={u.User_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#1677FF]">
                      {u.Username}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942]">{u.Full_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{u.Department_Name || '—'}</td>
                    <td className="py-3 px-4">
                      <StatusText status={u.Role_Name} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={u.Is_Active ? 'Hoạt động' : 'Ngừng hoạt động'} />
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(u);
                          setForm({
                            username: u.Username,
                            password: '',
                            employeeId: String(u.Employee_ID),
                            roleId: String(u.Role_ID),
                            email: u.Email || '',
                            phone: u.Phone || '',
                            address: u.Address || '',
                            isActive: Boolean(u.Is_Active),
                          });
                          setDrawerOpen(true);
                        }}
                        className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 inline-flex items-center justify-center"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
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
          itemLabel="tài khoản"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? `Cập nhật tài khoản: ${editing.Username}` : 'Tạo tài khoản mới'}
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
              form="user-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tên đăng nhập <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nhân viên <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="">Chọn nhân viên</option>
                  {employees.map((emp) => (
                    <option key={emp.Employee_ID} value={emp.Employee_ID}>
                      {emp.Full_Name} ({emp.Department_Name || '—'})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {editing ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu *'}
            </label>
            <input
              type="password"
              required={!editing}
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Tối thiểu 6 ký tự"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Vai trò <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn vai trò</option>
              {roles.map((r) => (
                <option key={r.Role_ID} value={r.Role_ID}>
                  {r.Role_Name} ({r.NormalizedRole})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Số điện thoại</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Tài khoản đang hoạt động
          </label>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
