import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';

export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => React.ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (row: T) => string;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  selectedKey?: string;
  loading?: boolean;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  pageSize = 6,
  emptyTitle = 'No matching records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  onRowClick,
  selectedKey,
  loading = false,
}: DataTableProps<T>) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const visibleRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, pageSize, safePage]);

  if (loading) {
    return (
      <div className="space-y-2.5 py-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-11 rounded-lg bg-[#F5EFEA] animate-pulse" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-xl border border-dashed border-[#E2D5CE] bg-[#FFFBF8]">
        <div className="w-11 h-11 rounded-full bg-[#FFF1E7] text-[#8F1025] flex items-center justify-center mb-3">
          <Inbox className="w-5 h-5" />
        </div>
        <p className="text-[14px] font-semibold text-[#202124]">{emptyTitle}</p>
        <p className="text-[12px] text-[#6B7280] mt-1 max-w-sm">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#EDE5E0] bg-[#FCF7F3]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-2.5 px-3 text-[12px] font-semibold text-[#374151] whitespace-nowrap ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  } ${col.className || ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2EAE5]">
            {visibleRows.map((row) => {
              const id = keyExtractor(row);
              const isSelected = selectedKey === id;
              return (
                <tr
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors ${
                    onRowClick ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'bg-[#FDF0F2]/80'
                      : 'hover:bg-[#FFF9F4]'
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`py-3 px-3 text-[12.5px] text-[#202124] align-middle ${
                        col.align === 'right'
                          ? 'text-right tabular-nums'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      } ${col.className || ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data.length > pageSize && (
        <div className="flex items-center justify-between pt-3 mt-1 border-t border-[#F2EAE5] text-[12px] text-[#6B7280]">
          <span className="tabular-nums">
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, data.length)} of {data.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E9E1DD] bg-white hover:bg-[#FFF9F5] disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-medium text-[#202124] tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E9E1DD] bg-white hover:bg-[#FFF9F5] disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
