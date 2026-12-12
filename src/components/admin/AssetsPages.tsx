import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileX2,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/api.ts';
import { exportToExcelCsv, formatCurrency, formatDate, formatNumber, toInputDate } from '../../lib/format.ts';
import type {
  Asset,
  AssetDamageReport,
  AssetHistory,
  AssetType,
  Department,
  Depreciation,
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

const ASSET_STATUS_OPTIONS = [
  'Sẵn sàng',
  'Đang sử dụng',
  'Đang bảo trì',
  'Ngừng sử dụng',
  'Đã thanh lý',
];

export function AdminAssetsView({
  mode = 'list',
  globalSearch,
  onToast,
}: {
  mode?: 'list' | 'search';
  globalSearch: string;
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const [items, setItems] = useState<Asset[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalAssets: 0,
    inUseAssets: 0,
    maintenanceAssets: 0,
    disposedAssets: 0,
  });
  const [assetTypes, setAssetTypes] = useState<AssetType[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  // Filters
  const [searchCode, setSearchCode] = useState('');
  const [searchName, setSearchName] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('Tất cả');
  const [filterDept, setFilterDept] = useState('');

  // Drawer / Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assetCode: '',
    assetName: '',
    assetTypeId: '',
    departmentId: '',
    purchaseDate: '',
    purchasePrice: '',
    warrantyExpiry: '',
    assetStatus: 'Sẵn sàng',
    description: '',
  });

  const [detailAsset, setDetailAsset] = useState<{
    asset: Asset;
    history: AssetHistory[];
    maintenance: Maintenance[];
    depreciation: Depreciation[];
    damageReports: AssetDamageReport[];
  } | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<{ items: AssetType[] }>('/api/admin/asset-types?all=true'),
      apiGet<{ items: Department[] }>('/api/admin/departments?all=true'),
    ])
      .then(([tRes, dRes]) => {
        setAssetTypes(tRes.items || []);
        setDepartments(dRes.items || []);
      })
      .catch(() => {});
  }, []);

  async function loadAssets(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), pageSize: '10' });
      const combinedSearch = searchName.trim() || globalSearch.trim();
      if (combinedSearch && mode === 'list') params.set('search', combinedSearch);
      if (mode === 'search') {
        if (searchCode.trim()) params.set('assetCode', searchCode.trim());
        if (searchName.trim()) params.set('assetName', searchName.trim());
        if (globalSearch.trim() && !searchCode && !searchName) params.set('search', globalSearch.trim());
      }
      if (filterType) params.set('assetTypeId', filterType);
      if (filterDept) params.set('departmentId', filterDept);
      if (filterStatus && filterStatus !== 'Tất cả') params.set('status', filterStatus);

      const res = await apiGet<{
        items: Asset[];
        total: number;
        stats: typeof stats;
      }>(`/api/admin/assets?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể tải danh sách tài sản.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    loadAssets(1);
  }, [globalSearch, filterType, filterDept, filterStatus, mode]);

  function openCreateDrawer() {
    setEditing(null);
    setForm({
      assetCode: '',
      assetName: '',
      assetTypeId: assetTypes[0] ? String(assetTypes[0].AssetType_ID) : '',
      departmentId: '',
      purchaseDate: '',
      purchasePrice: '',
      warrantyExpiry: '',
      assetStatus: 'Sẵn sàng',
      description: '',
    });
    setDrawerOpen(true);
  }

  function openEditDrawer(asset: Asset) {
    setEditing(asset);
    setForm({
      assetCode: asset.Asset_Code,
      assetName: asset.Asset_Name,
      assetTypeId: String(asset.AssetType_ID),
      departmentId: asset.Department_ID ? String(asset.Department_ID) : '',
      purchaseDate: toInputDate(asset.Purchase_Date),
      purchasePrice: asset.Purchase_Price !== null ? String(asset.Purchase_Price) : '',
      warrantyExpiry: toInputDate(asset.Warranty_Expiry),
      assetStatus: asset.Asset_Status,
      description: asset.Description || '',
    });
    setDrawerOpen(true);
  }

  async function openDetail(id: number) {
    try {
      const res = await apiGet<NonNullable<typeof detailAsset>>(`/api/admin/assets/${id}`);
      setDetailAsset(res);
      setDetailOpen(true);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không tải được chi tiết tài sản.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        assetCode: form.assetCode,
        assetName: form.assetName,
        assetTypeId: Number(form.assetTypeId),
        departmentId: form.departmentId ? Number(form.departmentId) : null,
        purchaseDate: form.purchaseDate || null,
        purchasePrice: form.purchasePrice ? Number(form.purchasePrice) : null,
        warrantyExpiry: form.warrantyExpiry || null,
        assetStatus: form.assetStatus,
        description: form.description || null,
      };
      if (editing) {
        await apiPut(`/api/admin/assets/${editing.Asset_ID}`, payload);
        onToast('success', 'Cập nhật tài sản thành công.');
      } else {
        await apiPost('/api/admin/assets', payload);
        onToast('success', 'Thêm mới tài sản thành công.');
      }
      setDrawerOpen(false);
      loadAssets(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể lưu tài sản.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/api/admin/assets/${deleteTarget.Asset_ID}`);
      onToast('success', 'Đã xóa tài sản.');
      setDeleteTarget(null);
      loadAssets(page);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Không thể xóa tài sản.');
    }
  }

  function handleExport() {
    exportToExcelCsv(
      'danh-sach-tai-san.csv',
      ['STT', 'Mã tài sản', 'Tên tài sản', 'Loại tài sản', 'Phòng ban', 'Người sử dụng', 'Ngày mua', 'Nguyên giá', 'Trạng thái'],
      items.map((a, i) => [
        (page - 1) * 10 + i + 1,
        a.Asset_Code,
        a.Asset_Name,
        a.AssetType_Name || '',
        a.Department_Name || '',
        a.Current_Employee_Name || '',
        formatDate(a.Purchase_Date),
        a.Purchase_Price ?? '',
        a.Asset_Status,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">
            {mode === 'search' ? 'Tìm kiếm tài sản' : 'Quản lý tài sản'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {mode === 'search'
              ? 'Tìm kiếm và tra cứu thông tin tài sản trong hệ thống'
              : 'Danh sách và quản lý tài sản của doanh nghiệp'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Xuất Excel
          </button>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="h-10 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Thêm mới tài sản
          </button>
        </div>
      </div>

      {mode === 'list' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            tone="blue"
            label="Tổng số tài sản"
            value={formatNumber(stats.totalAssets)}
            icon={<Layers className="w-5 h-5" />}
          />
          <StatCard
            tone="green"
            label="Đang sử dụng"
            value={formatNumber(stats.inUseAssets)}
            icon={<CheckCircle2 className="w-5 h-5" />}
          />
          <StatCard
            tone="amber"
            label="Bảo trì"
            value={formatNumber(stats.maintenanceAssets)}
            icon={<Wrench className="w-5 h-5" />}
          />
          <StatCard
            tone="purple"
            label="Thanh lý"
            value={formatNumber(stats.disposedAssets)}
            icon={<FileX2 className="w-5 h-5" />}
          />
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {mode === 'search' && (
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="Nhập mã tài sản..."
              className="h-10 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#1677FF]"
            />
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadAssets(1)}
              placeholder="Tìm theo mã, tên tài sản..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:border-[#1677FF]"
          >
            <option value="">Tất cả loại tài sản</option>
            {assetTypes.map((t) => (
              <option key={t.AssetType_ID} value={t.AssetType_ID}>
                {t.AssetType_Name}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:border-[#1677FF]"
          >
            <option value="Tất cả">Tất cả trạng thái</option>
            {ASSET_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {mode === 'list' ? (
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:border-[#1677FF]"
            >
              <option value="">Tất cả phòng ban</option>
              {departments.map((d) => (
                <option key={d.Department_ID} value={d.Department_ID}>
                  {d.Department_Name}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadAssets(1)}
                className="flex-1 h-10 rounded-lg bg-[#1677FF] text-white text-xs font-semibold hover:bg-[#0B5ED7] flex items-center justify-center gap-1.5"
              >
                <Search className="w-4 h-4" />
                Tìm kiếm
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchCode('');
                  setSearchName('');
                  setFilterType('');
                  setFilterStatus('Tất cả');
                  setFilterDept('');
                }}
                className="h-10 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Làm mới
              </button>
            </div>
          )}

          {mode === 'list' && (
            <button
              type="button"
              onClick={() => loadAssets(1)}
              className="h-10 px-4 rounded-lg bg-[#1677FF] text-white text-xs font-semibold hover:bg-[#0B5ED7] flex items-center justify-center gap-1.5"
            >
              <Search className="w-4 h-4" />
              Tìm kiếm
            </button>
          )}
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <TableSkeleton cols={8} rows={6} />
        ) : items.length === 0 ? (
          <EmptyState
            action={
              <button
                type="button"
                onClick={openCreateDrawer}
                className="px-4 py-2 rounded-lg bg-[#1677FF] text-white text-xs font-semibold"
              >
                + Thêm tài sản đầu tiên
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200/80">
                <tr>
                  <th className="py-3.5 px-4 w-12">STT</th>
                  <th className="py-3.5 px-4">Mã tài sản</th>
                  <th className="py-3.5 px-4">Tên tài sản</th>
                  <th className="py-3.5 px-4">Danh mục</th>
                  <th className="py-3.5 px-4">Phòng ban / Quản lý</th>
                  <th className="py-3.5 px-4">Ngày mua</th>
                  <th className="py-3.5 px-4 text-right">Giá trị</th>
                  <th className="py-3.5 px-4">Tình trạng</th>
                  <th className="py-3.5 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((a, idx) => (
                  <tr key={a.Asset_ID} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {(page - 1) * 10 + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#1677FF]">
                      {a.Asset_Code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{a.Asset_Name}</div>
                      {a.Description && (
                        <div className="text-xs text-slate-400 truncate max-w-[220px]">
                          {a.Description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{a.AssetType_Name}</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700 font-medium">{a.Department_Name || '—'}</div>
                      {a.Current_Employee_Name && (
                        <div className="text-xs text-slate-400">{a.Current_Employee_Name}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(a.Purchase_Date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {formatCurrency(a.Purchase_Price)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={a.Asset_Status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(a.Asset_ID)}
                          title="Xem chi tiết"
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditDrawer(a)}
                          title="Sửa tài sản"
                          className="w-8 h-8 rounded-lg bg-blue-50 text-[#1677FF] hover:bg-blue-100 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(a)}
                          title="Xóa tài sản"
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
          itemLabel="tài sản"
          onPageChange={(next) => {
            setPage(next);
            loadAssets(next);
          }}
        />
      </div>

      {/* Add / Edit Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        title={editing ? 'Cập nhật tài sản' : 'Thêm mới tài sản'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="flex-1 h-10 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="asset-form"
              disabled={saving}
              className="flex-1 h-10 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        }
      >
        <form id="asset-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Mã tài sản <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.assetCode}
              onChange={(e) => setForm({ ...form, assetCode: e.target.value })}
              placeholder="Ví dụ: TS001"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tên tài sản <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.assetName}
              onChange={(e) => setForm({ ...form, assetName: e.target.value })}
              placeholder="Nhập tên tài sản"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Loại tài sản <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.assetTypeId}
              onChange={(e) => setForm({ ...form, assetTypeId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#1677FF]"
            >
              <option value="">Chọn loại tài sản</option>
              {assetTypes.map((t) => (
                <option key={t.AssetType_ID} value={t.AssetType_ID}>
                  {t.AssetType_Name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phòng ban</label>
            <select
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#1677FF]"
            >
              <option value="">Chưa phân bổ</option>
              {departments.map((d) => (
                <option key={d.Department_ID} value={d.Department_ID}>
                  {d.Department_Name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ngày mua</label>
              <input
                type="date"
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Hạn bảo hành
              </label>
              <input
                type="date"
                value={form.warrantyExpiry}
                onChange={(e) => setForm({ ...form, warrantyExpiry: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nguyên giá (VNĐ)
            </label>
            <input
              type="number"
              min="0"
              value={form.purchasePrice}
              onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
              placeholder="0"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Trạng thái <span className="text-red-500">*</span>
            </label>
            <select
              value={form.assetStatus}
              onChange={(e) => setForm({ ...form, assetStatus: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#1677FF]"
            >
              {ASSET_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mô tả</label>
            <textarea
              rows={3}
              maxLength={255}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Nhập thông số kỹ thuật, ghi chú..."
              className="w-full p-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1677FF]"
            />
          </div>
        </form>
      </SlideOverDrawer>

      {/* Asset Detail Modal */}
      <ModalDialog
        open={detailOpen}
        title={detailAsset ? `Chi tiết tài sản: ${detailAsset.asset.Asset_Code}` : 'Chi tiết tài sản'}
        onClose={() => setDetailOpen(false)}
        maxWidth="max-w-2xl"
      >
        {detailAsset && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200/70">
              <div>
                <div className="text-xs text-slate-500">Tên tài sản</div>
                <div className="font-bold text-[#0F2942]">{detailAsset.asset.Asset_Name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Trạng thái</div>
                <div className="mt-0.5">
                  <StatusText status={detailAsset.asset.Asset_Status} />
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Loại tài sản</div>
                <div className="font-medium text-slate-700">{detailAsset.asset.AssetType_Name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Phòng ban</div>
                <div className="font-medium text-slate-700">
                  {detailAsset.asset.Department_Name || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Ngày mua / Hạn bảo hành</div>
                <div className="font-medium text-slate-700 tabular-nums">
                  {formatDate(detailAsset.asset.Purchase_Date)} /{' '}
                  {formatDate(detailAsset.asset.Warranty_Expiry)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Nguyên giá</div>
                <div className="font-mono-num font-bold text-[#0F2942]">
                  {formatCurrency(detailAsset.asset.Purchase_Price)}
                </div>
              </div>
              {detailAsset.asset.Description && (
                <div className="col-span-2">
                  <div className="text-xs text-slate-500">Mô tả</div>
                  <div className="text-slate-700">{detailAsset.asset.Description}</div>
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Lịch sử sử dụng ({detailAsset.history.length})
              </h4>
              {detailAsset.history.length === 0 ? (
                <div className="text-xs text-slate-400">Chưa có lịch sử bàn giao/sử dụng.</div>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {detailAsset.history.map((h) => (
                    <div key={h.History_ID} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[#0F2942]">{h.Full_Name}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600">
                          {formatDate(h.Start_Date)} → {h.End_Date ? formatDate(h.End_Date) : 'Hiện tại'}
                        </span>
                      </div>
                      <StatusText status={h.Usage_Status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Delete Confirmation Modal */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa tài sản"
        onClose={() => setDeleteTarget(null)}
      >
        <p className="text-sm text-slate-600">
          Bạn có chắc chắn muốn xóa tài sản{' '}
          <span className="font-bold text-[#0F2942]">
            {deleteTarget?.Asset_Code} – {deleteTarget?.Asset_Name}
          </span>
          ? Hệ thống sẽ kiểm tra ràng buộc dữ liệu trước khi xóa.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
          >
            Xác nhận xóa
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
