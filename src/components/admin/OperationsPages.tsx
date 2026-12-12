import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '../../lib/api.ts';
import { exportToExcelCsv, formatDate, formatNumber } from '../../lib/format.ts';
import type { Asset, Department, Employee, Handover, Recall, Transfer } from '../../types.ts';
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

/* ========================== BÀN GIAO TÀI SẢN ========================== */

export function AdminHandoversView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Handover[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({ totalHandovers: 0, activeHandovers: 0, endedHandovers: 0 });
  const [assets, setAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    employeeId: '',
    handoverDate: new Date().toISOString().slice(0, 10),
    condition: 'Tốt, đầy đủ phụ kiện',
    note: '',
  });
  const [viewItem, setViewItem] = useState<Handover | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Handover | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<{ items: Asset[] }>('/api/admin/assets?all=true'),
      apiGet<{ items: Employee[] }>('/api/admin/employees?all=true'),
      apiGet<{ items: Department[] }>('/api/admin/departments?all=true'),
    ])
      .then(([aRes, eRes, dRes]) => {
        setAssets(aRes.items || []);
        setEmployees(eRes.items || []);
        setDepartments(dRes.items || []);
      })
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (filterDept) params.set('departmentId', filterDept);

      const res = await apiGet<{
        items: Handover[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/handovers?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách bàn giao.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, filterDept]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/admin/handovers', {
        assetId: Number(form.assetId),
        employeeId: Number(form.employeeId),
        handoverDate: form.handoverDate,
        condition: form.condition,
        note: form.note || null,
      });
      onToast('success', 'Lập phiếu bàn giao thành công và đã cập nhật trạng thái tài sản.');
      setDrawerOpen(false);
      load(1);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể tạo phiếu bàn giao.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/handovers/${deleteTarget.Handover_ID}`);
      onToast('success', 'Đã xóa phiếu bàn giao.');
      setDeleteTarget(null);
      load(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa phiếu bàn giao.');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Bàn giao tài sản</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Danh sách và quản lý các phiếu bàn giao tài sản trong hệ thống
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số phiếu bàn giao"
          value={formatNumber(stats.totalHandovers)}
          icon={<ClipboardCheck className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Đang hiệu lực"
          value={formatNumber(stats.activeHandovers)}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Đã kết thúc"
          value={formatNumber(stats.endedHandovers)}
          icon={<Clock className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="h-9 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Thêm mới bàn giao
            </button>
            <button
              type="button"
              onClick={() =>
                exportToExcelCsv(
                  'ban-giao-tai-san.csv',
                  ['STT', 'Mã giao', 'Tài sản', 'Nhân viên nhận', 'Phòng ban', 'Ngày bàn giao', 'Tình trạng', 'Trạng thái'],
                  items.map((h, i) => [
                    (page - 1) * 10 + i + 1,
                    `BG${String(h.Handover_ID).padStart(4, '0')}`,
                    `${h.Asset_Code} - ${h.Asset_Name}`,
                    h.Employee_Name || '',
                    h.Department_Name || '',
                    formatDate(h.Handover_Date),
                    h.Condition || '',
                    h.Handover_Status || '',
                  ])
                )
              }
              className="h-9 px-3.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Xuất Excel
            </button>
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
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo mã, tài sản, nhân viên..."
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
                  <th className="py-3 px-4">Mã giao</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Nhân viên nhận</th>
                  <th className="py-3 px-4">Phòng ban</th>
                  <th className="py-3 px-4">Ngày bàn giao</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((h, idx) => (
                  <tr key={h.Handover_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      BG{String(h.Handover_ID).padStart(4, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{h.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{h.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{h.Employee_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{h.Department_Name || '—'}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(h.Handover_Date)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={h.Handover_Status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewItem(h)}
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(h)}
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
          itemLabel="phiếu bàn giao"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title="Thêm mới bàn giao tài sản"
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
              form="handover-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="handover-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.assetId}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn tài sản</option>
              {assets.map((a) => (
                <option key={a.Asset_ID} value={a.Asset_ID}>
                  {a.Asset_Code} - {a.Asset_Name} ({a.Asset_Status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nhân viên nhận <span className="text-red-500">*</span>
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ngày bàn giao <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.handoverDate}
              onChange={(e) => setForm({ ...form, handoverDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tình trạng khi bàn giao
            </label>
            <input
              type="text"
              value={form.condition}
              onChange={(e) => setForm({ ...form, condition: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú</label>
            <textarea
              rows={3}
              maxLength={255}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Nhập ghi chú (nếu có)"
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(viewItem)} title="Chi tiết phiếu bàn giao" onClose={() => setViewItem(null)}>
        {viewItem && (
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-500">Tài sản:</span>
              <div className="font-bold text-[#0F2942]">
                {viewItem.Asset_Code} – {viewItem.Asset_Name}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-xs text-slate-500">Nhân viên nhận:</span>
                <div className="font-medium">{viewItem.Employee_Name}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Phòng ban:</span>
                <div className="font-medium">{viewItem.Department_Name || '—'}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Ngày bàn giao:</span>
                <div className="tabular-nums">{formatDate(viewItem.Handover_Date)}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Người bàn giao:</span>
                <div>{viewItem.Handover_By_Name || '—'}</div>
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Tình trạng:</span>
              <div>{viewItem.Condition || '—'}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Ghi chú:</span>
              <div>{viewItem.Note || '—'}</div>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(deleteTarget)} title="Xóa phiếu bàn giao" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm text-slate-600">Xác nhận xóa phiếu bàn giao này?</p>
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

/* ========================== THU HỒI TÀI SẢN ========================== */

export function AdminRecallsView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Recall[]>([]);
  const [total, setTotal] = useState(0);
  const [totalRecalls, setTotalRecalls] = useState(0);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    employeeId: '',
    recallDate: new Date().toISOString().slice(0, 10),
    condition: 'Bình thường',
    reason: '',
    note: '',
    nextAssetStatus: 'Sẵn sàng',
  });
  const [viewItem, setViewItem] = useState<Recall | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<{ items: Asset[] }>('/api/admin/assets?all=true'),
      apiGet<{ items: Employee[] }>('/api/admin/employees?all=true'),
    ])
      .then(([aRes, eRes]) => {
        setAssets(aRes.items || []);
        setEmployees(eRes.items || []);
      })
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await apiGet<{
        items: Recall[];
        total: number;
        stats: { totalRecalls: number };
      }>(`/api/admin/recalls?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setTotalRecalls(res.stats?.totalRecalls ?? 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách thu hồi.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, startDate, endDate]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/admin/recalls', {
        assetId: Number(form.assetId),
        employeeId: Number(form.employeeId),
        recallDate: form.recallDate,
        condition: form.condition,
        reason: form.reason,
        note: form.note || null,
        nextAssetStatus: form.nextAssetStatus,
      });
      onToast('success', 'Thu hồi tài sản thành công.');
      setDrawerOpen(false);
      load(1);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể thu hồi tài sản.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Thu hồi tài sản</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Danh sách các tài sản đã được thu hồi từ nhân viên/phòng ban
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Tạo yêu cầu thu hồi
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số thu hồi"
          value={formatNumber(totalRecalls)}
          icon={<RotateCcw className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <span>→</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo mã tài sản, tên tài sản, nhân viên..."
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
                  <th className="py-3 px-4">Mã phiếu</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Nhân viên thu hồi</th>
                  <th className="py-3 px-4">Ngày thu hồi</th>
                  <th className="py-3 px-4">Tình trạng</th>
                  <th className="py-3 px-4">Lý do</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r, idx) => (
                  <tr key={r.Recall_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      TH{String(r.Recall_ID).padStart(3, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{r.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{r.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{r.Employee_Name}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(r.Recall_Date)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={r.Condition || 'Bình thường'} />
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{r.Reason || '—'}</td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setViewItem(r)}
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

        <Pagination
          page={page}
          pageSize={10}
          total={total}
          itemLabel="yêu cầu thu hồi"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title="Xử lý thu hồi tài sản"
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
              form="recall-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="recall-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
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
              Nhân viên thu hồi <span className="text-red-500">*</span>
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
                  {emp.Full_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ngày thu hồi <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.recallDate}
              onChange={(e) => setForm({ ...form, recallDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tình trạng tài sản sau thu hồi
            </label>
            <input
              type="text"
              value={form.condition}
              onChange={(e) => setForm({ ...form, condition: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Trạng thái mới của tài sản
            </label>
            <select
              value={form.nextAssetStatus}
              onChange={(e) => setForm({ ...form, nextAssetStatus: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="Sẵn sàng">Sẵn sàng</option>
              <option value="Đang bảo trì">Đang bảo trì</option>
              <option value="Ngừng sử dụng">Ngừng sử dụng</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Lý do thu hồi <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              maxLength={255}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Nhập lý do thu hồi..."
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú</label>
            <textarea
              rows={2}
              maxLength={255}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Nhập ghi chú (nếu có)..."
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(viewItem)} title="Chi tiết thu hồi tài sản" onClose={() => setViewItem(null)}>
        {viewItem && (
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-500">Tài sản:</span>
              <div className="font-bold text-[#0F2942]">
                {viewItem.Asset_Code} – {viewItem.Asset_Name}
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Nhân viên:</span>
              <div className="font-medium">{viewItem.Employee_Name}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Ngày thu hồi:</span>
              <div className="tabular-nums">{formatDate(viewItem.Recall_Date)}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Người thực hiện:</span>
              <div>{viewItem.Recall_By_Name || '—'}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Lý do:</span>
              <div>{viewItem.Reason || '—'}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Ghi chú:</span>
              <div>{viewItem.Note || '—'}</div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

/* ========================== ĐIỀU CHUYỂN TÀI SẢN ========================== */

export function AdminTransfersView({
  globalSearch,
  onToast,
}: {
  globalSearch: string;
  onToast: ToastFn;
}) {
  const [items, setItems] = useState<Transfer[]>([]);
  const [total, setTotal] = useState(0);
  const [totalTransfers, setTotalTransfers] = useState(0);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    fromDepartmentId: '',
    toDepartmentId: '',
    fromEmployeeId: '',
    toEmployeeId: '',
    transferDate: new Date().toISOString().slice(0, 10),
    reason: '',
    note: '',
  });
  const [viewItem, setViewItem] = useState<Transfer | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<{ items: Asset[] }>('/api/admin/assets?all=true'),
      apiGet<{ items: Employee[] }>('/api/admin/employees?all=true'),
      apiGet<{ items: Department[] }>('/api/admin/departments?all=true'),
    ])
      .then(([aRes, eRes, dRes]) => {
        setAssets(aRes.items || []);
        setEmployees(eRes.items || []);
        setDepartments(dRes.items || []);
      })
      .catch(() => {});
  }, []);

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const q = (search || globalSearch).trim();
      if (q) params.set('search', q);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const res = await apiGet<{
        items: Transfer[];
        total: number;
        stats: { totalTransfers: number };
      }>(`/api/admin/transfers?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setTotalTransfers(res.stats?.totalTransfers ?? 0);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Lỗi tải danh sách điều chuyển.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load(1);
  }, [globalSearch, startDate, endDate]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/admin/transfers', {
        assetId: Number(form.assetId),
        fromDepartmentId: form.fromDepartmentId ? Number(form.fromDepartmentId) : null,
        toDepartmentId: Number(form.toDepartmentId),
        fromEmployeeId: form.fromEmployeeId ? Number(form.fromEmployeeId) : null,
        toEmployeeId: form.toEmployeeId ? Number(form.toEmployeeId) : null,
        transferDate: form.transferDate,
        reason: form.reason,
        note: form.note || null,
      });
      onToast('success', 'Tạo phiếu điều chuyển tài sản thành công.');
      setDrawerOpen(false);
      load(1);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể điều chuyển tài sản.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Điều chuyển tài sản</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Danh sách các yêu cầu điều chuyển tài sản giữa các phòng ban và nhân viên
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Tạo phiếu điều chuyển
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số phiếu điều chuyển"
          value={formatNumber(totalTransfers)}
          icon={<ArrowLeftRight className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <span>→</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Tìm theo mã phiếu, tài sản, người nhận..."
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
                  <th className="py-3 px-4">Mã phiếu</th>
                  <th className="py-3 px-4">Tài sản</th>
                  <th className="py-3 px-4">Từ phòng ban</th>
                  <th className="py-3 px-4">Đến phòng ban</th>
                  <th className="py-3 px-4">Người nhận</th>
                  <th className="py-3 px-4">Ngày điều chuyển</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((t, idx) => (
                  <tr key={t.Transfer_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#1677FF] font-semibold">
                      DC{String(t.Transfer_ID).padStart(4, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{t.Asset_Name}</div>
                      <div className="text-xs text-slate-400 font-mono-num">{t.Asset_Code}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{t.From_Department_Name || '—'}</td>
                    <td className="py-3 px-4 font-medium text-[#0F2942]">
                      {t.To_Department_Name || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{t.To_Employee_Name || '—'}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(t.Transfer_Date)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setViewItem(t)}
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

        <Pagination
          page={page}
          pageSize={10}
          total={total}
          itemLabel="phiếu điều chuyển"
          onPageChange={(next) => {
            setPage(next);
            load(next);
          }}
        />
      </div>

      <SlideOverDrawer
        open={drawerOpen}
        title="Tạo phiếu điều chuyển"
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
              form="transfer-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-sm font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="transfer-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.assetId}
              onChange={(e) => {
                const selected = assets.find((a) => String(a.Asset_ID) === e.target.value);
                setForm({
                  ...form,
                  assetId: e.target.value,
                  fromDepartmentId: selected?.Department_ID ? String(selected.Department_ID) : '',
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
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Từ phòng ban</label>
            <select
              value={form.fromDepartmentId}
              onChange={(e) => setForm({ ...form, fromDepartmentId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn phòng ban nguồn</option>
              {departments.map((d) => (
                <option key={d.Department_ID} value={d.Department_ID}>
                  {d.Department_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Đến phòng ban <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.toDepartmentId}
              onChange={(e) => setForm({ ...form, toDepartmentId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chọn phòng ban nhận</option>
              {departments.map((d) => (
                <option key={d.Department_ID} value={d.Department_ID}>
                  {d.Department_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Người bàn giao (cũ)
            </label>
            <select
              value={form.fromEmployeeId}
              onChange={(e) => setForm({ ...form, fromEmployeeId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Không chọn</option>
              {employees.map((emp) => (
                <option key={emp.Employee_ID} value={emp.Employee_ID}>
                  {emp.Full_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Người nhận mới
            </label>
            <select
              value={form.toEmployeeId}
              onChange={(e) => setForm({ ...form, toEmployeeId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Chưa giao cho cá nhân</option>
              {employees.map((emp) => (
                <option key={emp.Employee_ID} value={emp.Employee_ID}>
                  {emp.Full_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ngày điều chuyển <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.transferDate}
              onChange={(e) => setForm({ ...form, transferDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Lý do điều chuyển <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              maxLength={255}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Nhập lý do điều chuyển..."
              className="w-full p-3 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </form>
      </SlideOverDrawer>

      <ModalDialog open={Boolean(viewItem)} title="Chi tiết phiếu điều chuyển" onClose={() => setViewItem(null)}>
        {viewItem && (
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-500">Tài sản:</span>
              <div className="font-bold text-[#0F2942]">
                {viewItem.Asset_Code} – {viewItem.Asset_Name}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-xs text-slate-500">Từ phòng ban:</span>
                <div>{viewItem.From_Department_Name || '—'}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Đến phòng ban:</span>
                <div className="font-semibold">{viewItem.To_Department_Name || '—'}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Từ nhân viên:</span>
                <div>{viewItem.From_Employee_Name || '—'}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">Đến nhân viên:</span>
                <div className="font-semibold">{viewItem.To_Employee_Name || '—'}</div>
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Lý do:</span>
              <div>{viewItem.Reason || '—'}</div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
