import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileX2,
  Layers,
  Wrench,
} from 'lucide-react';
import { apiGet } from '../../lib/api.ts';
import { exportToExcelCsv, formatCurrency, formatDate, formatNumber } from '../../lib/format.ts';
import type { Asset } from '../../types.ts';
import { EmptyState, StatCard, StatusText, TableSkeleton } from '../ui/AssetProPrimitives.tsx';

interface DashboardData {
  kpi: {
    totalAssets: number;
    inUseAssets: number;
    maintenanceAssets: number;
    disposedAssets: number;
    inactiveAssets: number;
    readyAssets: number;
  };
  extra: {
    totalDepartments: number;
    totalEmployees: number;
    pendingDamageReports: number;
    totalAssetValue: number;
  };
  byStatus: Array<{ status: string; count: number }>;
  byType: Array<{ AssetType_ID: number; name: string; count: number }>;
  timeline: Array<{ period: string; handovers: number; recalls: number }>;
  flowTotals: { totalHandovers: number; totalRecalls: number };
  recentAssets: Asset[];
}

interface ReportSummary {
  byDepartment: Array<{
    Department_ID: number;
    Department_Name: string;
    assetCount: number;
    totalValue: number;
    inUseCount: number;
    maintenanceCount: number;
  }>;
  depreciation: {
    totalOriginal: number;
    totalDepreciated: number;
    totalRemaining: number;
  };
  maintenance: {
    totalMaintenance: number;
    totalMaintenanceCost: number;
  };
  disposal: {
    totalDisposals: number;
    totalDisposalValue: number;
  };
}

const CHART_COLORS = [
  '#1677FF',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#06B6D4',
  '#F97316',
  '#64748B',
];

function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  centerValue: number;
  centerLabel: string;
}) {
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0">
        <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90">
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth="24"
          />
          {total > 0 &&
            segments.map((seg, idx) => {
              if (seg.value <= 0) return null;
              const segLen = (seg.value / total) * circumference;
              const dashArray = `${segLen} ${circumference - segLen}`;
              const dashOffset = -accumulated;
              accumulated += segLen;
              return (
                <circle
                  key={idx}
                  cx="90"
                  cy="90"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="24"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <div className="text-2xl font-extrabold text-[#0F2942] tabular-nums">{centerValue}</div>
          <div className="text-[11px] text-slate-500 font-medium">{centerLabel}</div>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.length === 0 ? (
          <div className="text-xs text-slate-400">Chưa có dữ liệu thống kê.</div>
        ) : (
          segments.map((seg, i) => {
            const pct = total > 0 ? ((seg.value / total) * 100).toFixed(1) : '0.0';
            return (
              <div key={i} className="flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-700 font-medium truncate">{seg.label}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums shrink-0">
                  <span className="font-bold text-[#0F2942]">{seg.value}</span>
                  <span className="text-slate-400 w-11 text-right">{pct}%</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function DualLineChart({
  data,
}: {
  data: Array<{ period: string; handovers: number; recalls: number }>;
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        Chưa có dữ liệu bàn giao / thu hồi trong khoảng thời gian này.
      </div>
    );
  }

  const maxVal = Math.max(4, ...data.flatMap((d) => [d.handovers, d.recalls]));
  const width = 520;
  const height = 165;
  const padX = 32;
  const padY = 20;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const getX = (idx: number) =>
    data.length === 1 ? padX + usableW / 2 : padX + (idx / (data.length - 1)) * usableW;
  const getY = (val: number) => padY + usableH - (val / maxVal) * usableH;

  const handoverPoints = data.map((d, i) => `${getX(i)},${getY(d.handovers)}`).join(' ');
  const recallPoints = data.map((d, i) => `${getX(i)},${getY(d.recalls)}`).join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-center gap-5 text-xs mb-2">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
          Cấp phát / Bàn giao
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
          Thu hồi
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 min-w-[360px]">
        {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
          const y = padY + usableH * (1 - t);
          return (
            <g key={i}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#94A3B8">
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}

        {data.length > 1 && (
          <>
            <polyline fill="none" stroke="#10B981" strokeWidth="2.5" points={handoverPoints} />
            <polyline fill="none" stroke="#8B5CF6" strokeWidth="2.5" points={recallPoints} />
          </>
        )}

        {data.map((d, i) => (
          <g key={d.period}>
            <circle cx={getX(i)} cy={getY(d.handovers)} r="4" fill="#10B981" stroke="white" strokeWidth="1.5" />
            <circle cx={getX(i)} cy={getY(d.recalls)} r="4" fill="#8B5CF6" stroke="white" strokeWidth="1.5" />
            <text x={getX(i)} y={height - 2} textAnchor="middle" fontSize="10" fill="#64748B">
              {d.period}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function AdminDashboardView({
  onOpenAssetList,
}: {
  onOpenAssetList: () => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  async function loadDashboard(showLoading = true) {
  if (showLoading) {
    setLoading(true);
  }
    setError(null);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await apiGet<DashboardData>(`/api/admin/dashboard?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu tổng quan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
  // Tải dữ liệu khi mở Dashboard hoặc thay đổi bộ lọc ngày.
  loadDashboard();

  // Tự cập nhật dữ liệu mỗi 15 giây khi đang xem Dashboard.
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      loadDashboard(false);
    }
  }, 15000);

  // Cập nhật ngay khi quay lại tab trình duyệt.
  const handleFocus = () => {
    loadDashboard(false);
  };

  window.addEventListener('focus', handleFocus);

  return () => {
    window.clearInterval(intervalId);
    window.removeEventListener('focus', handleFocus);
  };
}, [startDate, endDate]);

  const statusSegments =
    data?.byStatus.map((s, idx) => ({
      label: s.status,
      value: s.count,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    })) || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Tổng quan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Chào mừng bạn quay trở lại! Dưới đây là tổng quan tình hình tài sản của doanh nghiệp.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
          <Calendar className="w-4 h-4 text-slate-400" />
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="text-slate-700 focus:outline-none"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="text-slate-700 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số tài sản"
          value={formatNumber(data?.kpi.totalAssets)}
          subtext="tài sản"
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Đang sử dụng"
          value={formatNumber(data?.kpi.inUseAssets)}
          subtext={
            data?.kpi.totalAssets
              ? `(${((data.kpi.inUseAssets / data.kpi.totalAssets) * 100).toFixed(1)}%)`
              : ''
          }
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Đang bảo trì"
          value={formatNumber(data?.kpi.maintenanceAssets)}
          subtext={
            data?.kpi.totalAssets
              ? `(${((data.kpi.maintenanceAssets / data.kpi.totalAssets) * 100).toFixed(1)}%)`
              : ''
          }
          icon={<Wrench className="w-5 h-5" />}
        />
        <StatCard
          tone="rose"
          label="Đã thanh lý"
          value={formatNumber(data?.kpi.disposedAssets)}
          subtext={
            data?.kpi.totalAssets
              ? `(${((data.kpi.disposedAssets / data.kpi.totalAssets) * 100).toFixed(1)}%)`
              : ''
          }
          icon={<FileX2 className="w-5 h-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs">
          <h2 className="text-base font-bold text-[#0F2942] mb-4">
            Thống kê tài sản theo trạng thái
          </h2>
          {loading ? (
            <TableSkeleton cols={2} rows={4} />
          ) : (
            <DonutChart
              segments={statusSegments}
              centerValue={data?.kpi.totalAssets ?? 0}
              centerLabel="Tổng tài sản"
            />
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0F2942]">
              Tình hình cấp phát và thu hồi tài sản
            </h2>
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span className="text-emerald-700 font-semibold">
                Cấp phát: {data?.flowTotals.totalHandovers ?? 0}
              </span>
              <span className="text-purple-700 font-semibold">
                Thu hồi: {data?.flowTotals.totalRecalls ?? 0}
              </span>
            </div>
          </div>
          {loading ? <TableSkeleton cols={2} rows={4} /> : <DualLineChart data={data?.timeline || []} />}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2942]">Danh sách tài sản gần đây</h2>
          <button
            type="button"
            onClick={onOpenAssetList}
            className="text-xs font-semibold text-[#1677FF] hover:underline flex items-center gap-1"
          >
            Xem tất cả
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <TableSkeleton cols={6} rows={5} />
        ) : !data?.recentAssets.length ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-slate-600 border-b border-slate-200/80">
                <tr>
                  <th className="py-3 px-4 w-14">STT</th>
                  <th className="py-3 px-4">Mã tài sản</th>
                  <th className="py-3 px-4">Tên tài sản</th>
                  <th className="py-3 px-4">Loại tài sản</th>
                  <th className="py-3 px-4">Phòng ban</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Ngày mua</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentAssets.map((a, idx) => (
                  <tr key={a.Asset_ID} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#1677FF]">
                      {a.Asset_Code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942]">{a.Asset_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{a.AssetType_Name}</td>
                    <td className="py-3 px-4 text-slate-600">{a.Department_Name || '—'}</td>
                    <td className="py-3 px-4">
                      <StatusText status={a.Asset_Status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDate(a.Purchase_Date)}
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

export function AdminReportsView() {
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  async function loadReports() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const [dRes, sRes] = await Promise.all([
        apiGet<DashboardData>(`/api/admin/dashboard?${params.toString()}`),
        apiGet<ReportSummary>(`/api/admin/reports/summary?${params.toString()}`),
      ]);
      setDash(dRes);
      setSummary(sRes);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [startDate, endDate]);

  const typeSegments =
    dash?.byType.map((t, idx) => ({
      label: t.name,
      value: t.count,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    })) || [];

  const maxStatusCount = Math.max(1, ...(dash?.byStatus.map((s) => s.count) || [1]));

  const filteredDepts =
    summary?.byDepartment.filter((d) =>
      d.Department_Name.toLowerCase().includes(search.toLowerCase())
    ) || [];

  function handleExportReport() {
    exportToExcelCsv(
      'bao-cao-tai-san-phong-ban.csv',
      ['STT', 'Phòng ban', 'Tổng tài sản', 'Đang sử dụng', 'Đang bảo trì', 'Tổng nguyên giá (VNĐ)'],
      filteredDepts.map((d, idx) => [
        idx + 1,
        d.Department_Name,
        d.assetCount,
        d.inUseCount,
        d.maintenanceCount,
        d.totalValue,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Thống kê, báo cáo</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tổng hợp tình hình tài sản, cấp phát, thu hồi, bảo trì và khấu hao trong hệ thống.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="focus:outline-none"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleExportReport}
            className="h-9 px-4 rounded-lg bg-[#1677FF] hover:bg-[#0B5ED7] text-white text-xs font-semibold flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Xuất báo cáo
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          label="Tổng số tài sản"
          value={formatNumber(dash?.kpi.totalAssets)}
          subtext="tài sản"
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          tone="green"
          label="Tổng nguyên giá tài sản"
          value={formatCurrency(dash?.extra.totalAssetValue, ' đ')}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          tone="amber"
          label="Chi phí bảo trì"
          value={formatCurrency(summary?.maintenance.totalMaintenanceCost, ' đ')}
          subtext={`${summary?.maintenance.totalMaintenance ?? 0} lượt`}
          icon={<Wrench className="w-5 h-5" />}
        />
        <StatCard
          tone="purple"
          label="Giá trị thu hồi thanh lý"
          value={formatCurrency(summary?.disposal.totalDisposalValue, ' đ')}
          subtext={`${summary?.disposal.totalDisposals ?? 0} tài sản`}
          icon={<FileX2 className="w-5 h-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs">
          <h2 className="text-base font-bold text-[#0F2942] mb-4">Thống kê theo loại tài sản</h2>
          {loading ? (
            <TableSkeleton cols={2} rows={4} />
          ) : (
            <DonutChart
              segments={typeSegments}
              centerValue={dash?.kpi.totalAssets ?? 0}
              centerLabel="Tài sản"
            />
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs">
          <h2 className="text-base font-bold text-[#0F2942] mb-4">
            Thống kê theo trạng thái tài sản
          </h2>
          {loading ? (
            <TableSkeleton cols={2} rows={4} />
          ) : (
            <div className="h-48 flex items-end justify-around gap-4 pt-6 px-2 border-b border-slate-100">
              {(dash?.byStatus || []).map((st, idx) => {
                const heightPct = Math.max(8, Math.round((st.count / maxStatusCount) * 100));
                return (
                  <div key={st.status} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className="text-xs font-bold text-[#0F2942] tabular-nums">
                      {st.count}
                    </span>
                    <div
                      className="w-full max-w-[54px] rounded-t-lg transition-all"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                      }}
                    />
                    <span className="text-[11px] font-medium text-slate-600 text-center line-clamp-1 pb-2">
                      {st.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-[#0F2942]">
            Tình hình cấp phát và thu hồi tài sản
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#EEFBF4] border border-[#D1F5E0] px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#10B981] text-white flex items-center justify-center">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-600">Tổng số cấp phát</div>
                <div className="text-xl font-bold text-[#0F2942] tabular-nums">
                  {dash?.flowTotals.totalHandovers ?? 0} <span className="text-xs font-normal">lần</span>
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-[#F6F2FF] border border-[#E7DCFF] px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#8B5CF6] text-white flex items-center justify-center">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-600">Tổng số thu hồi</div>
                <div className="text-xl font-bold text-[#0F2942] tabular-nums">
                  {dash?.flowTotals.totalRecalls ?? 0} <span className="text-xs font-normal">lần</span>
                </div>
              </div>
            </div>
          </div>
          <DualLineChart data={dash?.timeline || []} />
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#0F2942]">Báo cáo theo phòng ban</h2>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm phòng ban..."
              className="h-8 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#1677FF]"
            />
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">STT</th>
                  <th className="py-2.5 px-4">Phòng ban</th>
                  <th className="py-2.5 px-4 text-right">Số tài sản</th>
                  <th className="py-2.5 px-4 text-right">Đang dùng</th>
                  <th className="py-2.5 px-4 text-right">Tổng giá trị</th>
                  <th className="py-2.5 px-4 text-center">Xuất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDepts.map((d, idx) => (
                  <tr key={d.Department_ID} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-semibold text-[#0F2942]">{d.Department_Name}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{d.assetCount}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700 font-semibold">
                      {d.inUseCount}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {formatCurrency(d.totalValue)}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={handleExportReport}
                        title="Xuất báo cáo"
                        className="w-7 h-7 rounded-md bg-blue-50 text-[#1677FF] inline-flex items-center justify-center hover:bg-blue-100"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
