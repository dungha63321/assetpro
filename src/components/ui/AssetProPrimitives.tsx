import React from 'react';
import { ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';

export function AssetProLogo({ size = 36 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-xl bg-gradient-to-br from-[#2F80ED] to-[#0B5ED7] flex items-center justify-center shadow-sm shrink-0"
    >
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z"
          stroke="white"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 12L20 7.5M12 12V22M12 12L4 7.5"
          stroke="white"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export type StatTone = 'blue' | 'green' | 'amber' | 'purple' | 'rose';

const TONE_MAP: Record<
  StatTone,
  { card: string; iconBg: string; iconText: string }
> = {
  blue: {
    card: 'bg-[#F1F7FF] border-[#DCEBFF]',
    iconBg: 'bg-[#1677FF]',
    iconText: 'text-white',
  },
  green: {
    card: 'bg-[#EEFBF4] border-[#D1F5E0]',
    iconBg: 'bg-[#10B981]',
    iconText: 'text-white',
  },
  amber: {
    card: 'bg-[#FFF8EC] border-[#FDE8C4]',
    iconBg: 'bg-[#F59E0B]',
    iconText: 'text-white',
  },
  purple: {
    card: 'bg-[#F6F2FF] border-[#E7DCFF]',
    iconBg: 'bg-[#8B5CF6]',
    iconText: 'text-white',
  },
  rose: {
    card: 'bg-[#FFF1F2] border-[#FFE4E6]',
    iconBg: 'bg-[#EF4444]',
    iconText: 'text-white',
  },
};

export function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = 'blue',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  tone?: StatTone;
}) {
  const styles = TONE_MAP[tone];
  return (
    <div
      className={`rounded-xl border px-5 py-4 flex items-center gap-4 transition-shadow hover:shadow-sm ${styles.card}`}
    >
      <div
        className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 shadow-xs ${styles.iconBg} ${styles.iconText}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-600 truncate">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold text-[#0F2942] tabular-nums tracking-tight">
            {value}
          </span>
          {subtext && <span className="text-xs text-slate-500 truncate">{subtext}</span>}
        </div>
      </div>
    </div>
  );
}

export function StatusText({ status }: { status: string | null | undefined }) {
  const s = (status || '').trim();
  const lower = s.toLowerCase();

  let cls = 'bg-slate-100 text-slate-700';
  if (
    lower.includes('đang sử dụng') ||
    lower.includes('hoạt động') ||
    lower.includes('đang hiệu lực') ||
    lower.includes('đã xử lý') ||
    lower.includes('đã duyệt') ||
    lower.includes('đã hoàn thành') ||
    lower.includes('sẵn sàng') ||
    lower.includes('đang khấu hao') ||
    lower.includes('nhận tài sản')
  ) {
    cls = 'bg-[#E8F8F0] text-[#15803D]';
  } else if (
    lower.includes('bảo trì') ||
    lower.includes('chờ') ||
    lower.includes('đang xử lý') ||
    lower.includes('tạm') ||
    lower.includes('ngừng') ||
    lower.includes('sắp') ||
    lower.includes('đã thu hồi') ||
    lower.includes('bàn giao')
  ) {
    cls = 'bg-[#FFF3E0] text-[#B45309]';
  } else if (
    lower.includes('thanh lý') ||
    lower.includes('đã kết thúc') ||
    lower.includes('đã điều chuyển')
  ) {
    cls = 'bg-[#F3E8FF] text-[#7E22CE]';
  } else if (lower.includes('từ chối') || lower.includes('hủy') || lower.includes('hỏng')) {
    cls = 'bg-[#FEE2E2] text-[#B91C1C]';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${cls}`}
    >
      {s || '—'}
    </span>
  );
}

export function SlideOverDrawer({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-[440px] bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h3 className="text-lg font-bold text-[#0F2942]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center gap-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ModalDialog({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-md',
}: {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full ${maxWidth} bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden`}
      >
        {title && (
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#0F2942]">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="p-6 max-h-[82vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  itemLabel = 'bản ghi',
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (next: number) => void;
  itemLabel?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  const pages: number[] = [];
  const startPage = Math.max(1, page - 2);
  const endPage = Math.min(totalPages, startPage + 4);
  for (let p = startPage; p <= endPage; p++) {
    pages.push(p);
  }

  return (
    <div className="px-5 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
      <div className="tabular-nums">
        Hiển thị <span className="font-semibold text-slate-700">{start}</span> –{' '}
        <span className="font-semibold text-slate-700">{end}</span> trong{' '}
        <span className="font-semibold text-slate-700">{total}</span> {itemLabel}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`w-8 h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
              p === page
                ? 'bg-[#1677FF] text-white shadow-xs'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function TableSkeleton({ cols = 6, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <div className="p-5 space-y-3">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, cIdx) => (
            <div key={cIdx} className="h-5 rounded bg-slate-100 animate-pulse" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title = 'Chưa có dữ liệu',
  description = 'Không tìm thấy bản ghi phù hợp với điều kiện hiện tại.',
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
        <Inbox className="w-6 h-6" />
      </div>
      <div className="text-sm font-semibold text-slate-700">{title}</div>
      <p className="text-xs text-slate-500 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
