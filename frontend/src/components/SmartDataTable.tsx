/**
 * Bảng dữ liệu chuẩn quản trị:
 * Tích hợp đầy đủ Phân trang (All, 50, 20, 10), Sắp xếp, Lọc dữ liệu và Tìm kiếm
 */

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';

export interface SmartTableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T, index: number) => React.ReactNode;
  className?: string;
}

export interface SmartTableFilterOption {
  value: string;
  label: string;
}

export interface SmartTableFilterConfig<T> {
  id: string;
  label: string;
  options: SmartTableFilterOption[];
  predicate: (row: T, selectedValue: string) => boolean;
}

interface SmartDataTableProps<T> {
  title: string;
  subtitle?: string;
  storedProcedureName?: string;
  data: T[];
  columns: SmartTableColumn<T>[];
  rowKey: (row: T) => string | number;
  searchPlaceholder?: string;
  searchPredicate: (row: T, keyword: string) => boolean;
  filters?: SmartTableFilterConfig<T>[];
  defaultSortKey?: string;
  defaultSortDir?: 'ASC' | 'DESC';
  defaultPageSize?: number;
  headerActions?: React.ReactNode;
  onRowClick?: (row: T) => void;
  mobileRender?: (row: T, index: number) => React.ReactNode;
  emptyMessage?: string;
}

const PAGE_SIZE_OPTIONS: Array<{ label: string; value: number }> = [
  { label: '10 dòng', value: 10 },
  { label: '20 dòng', value: 20 },
  { label: '50 dòng', value: 50 },
  { label: 'Tất cả', value: -1 },
];

export function SmartDataTable<T>({
  title,
  subtitle,
  data,
  columns,
  rowKey,
  searchPlaceholder = 'Tìm kiếm theo mã, tiêu đề, địa chỉ, người gửi...',
  searchPredicate,
  filters = [],
  defaultSortKey,
  defaultSortDir = 'DESC',
  defaultPageSize = 10,
  headerActions,
  onRowClick,
  mobileRender,
  emptyMessage = 'Không có dữ liệu phù hợp.',
}: SmartDataTableProps<T>) {
  const [searchKeyword, setSearchKeyword] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() =>
    filters.reduce((acc, f) => ({ ...acc, [f.id]: 'ALL' }), {}),
  );
  const [sortKey, setSortKey] = useState<string>(
    defaultSortKey || columns.find((c) => c.sortable)?.key || '',
  );
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>(defaultSortDir);
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const handleFilterChange = (filterId: string, val: string) => {
    setFilterValues((prev) => ({ ...prev, [filterId]: val }));
    setCurrentPage(1);
  };

  const handleResetAll = () => {
    setSearchKeyword('');
    setFilterValues(filters.reduce((acc, f) => ({ ...acc, [f.id]: 'ALL' }), {}));
    setCurrentPage(1);
  };

  const handleSortClick = (col: SmartTableColumn<T>) => {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      setSortDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortKey(col.key);
      setSortDir('ASC');
    }
  };

  const processedData = useMemo(() => {
    let result = [...data];

    if (searchKeyword.trim()) {
      const kw = searchKeyword.trim().toLowerCase();
      result = result.filter((row) => searchPredicate(row, kw));
    }

    for (const filterCfg of filters) {
      const selected = filterValues[filterCfg.id];
      if (selected && selected !== 'ALL') {
        result = result.filter((row) => filterCfg.predicate(row, selected));
      }
    }

    if (sortKey) {
      const activeCol = columns.find((c) => c.key === sortKey);
      if (activeCol) {
        result.sort((a, b) => {
          const valA = activeCol.sortValue
            ? activeCol.sortValue(a)
            : ((a as Record<string, unknown>)[sortKey] as string | number) ?? '';
          const valB = activeCol.sortValue
            ? activeCol.sortValue(b)
            : ((b as Record<string, unknown>)[sortKey] as string | number) ?? '';

          if (valA < valB) return sortDir === 'ASC' ? -1 : 1;
          if (valA > valB) return sortDir === 'ASC' ? 1 : -1;
          return 0;
        });
      }
    }

    return result;
  }, [data, searchKeyword, filterValues, filters, sortKey, sortDir, columns, searchPredicate]);

  const totalCount = processedData.length;
  const totalPages =
    pageSize === -1 ? 1 : Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    if (pageSize === -1) return processedData;
    const start = (safePage - 1) * pageSize;
    return processedData.slice(start, start + pageSize);
  }, [processedData, pageSize, safePage]);

  const activeFilterCount = Object.values(filterValues).filter(
    (v) => v && v !== 'ALL',
  ).length;
  const hasActiveFilter =
    searchKeyword.trim().length > 0 || activeFilterCount > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900">{title}</h3>
            <span className="px-2 py-0.5 text-xs font-medium rounded bg-slate-100 text-slate-600">
              {totalCount}
            </span>
          </div>
          {subtitle && (
            <p className="hidden sm:block text-xs text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        {headerActions && (
          <div className="flex items-center gap-2">{headerActions}</div>
        )}
      </div>

      {/* Thanh công cụ Tìm kiếm, Lọc, Phân trang */}
      <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-slate-50/70 border-b border-slate-200 space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          {/* Ô tìm kiếm + Nút mở Bộ lọc gọn trên mobile */}
          <div className="md:col-span-5 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => {
                  setSearchKeyword(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-9 pr-8 py-1.5 bg-white border border-slate-300 rounded-md text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-600"
              />
              {searchKeyword && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {filters.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className={`md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium shrink-0 transition ${
                  mobileFiltersOpen || activeFilterCount > 0
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>
            )}
          </div>

          {/* Bộ lọc */}
          <div
            className={`${
              mobileFiltersOpen ? 'flex' : 'hidden md:flex'
            } md:col-span-5 flex-wrap items-center gap-2`}
          >
            {filters.map((f) => (
              <select
                key={f.id}
                aria-label={f.label}
                value={filterValues[f.id] || 'ALL'}
                onChange={(e) => handleFilterChange(f.id, e.target.value)}
                className="flex-1 min-w-[130px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-blue-600"
              >
                <option value="ALL">{f.label}: Tất cả</option>
                {f.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ))}
          </div>

          {/* Kích thước trang: All, 50, 20, 10 */}
          <div
            className={`${
              mobileFiltersOpen ? 'flex' : 'hidden md:flex'
            } md:col-span-2 items-center justify-end`}
          >
            <select
              aria-label="Số dòng hiển thị"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-blue-600"
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Hiển thị: {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Tìm thấy <strong className="text-slate-800">{totalCount}</strong> /{' '}
              {data.length} bản ghi
            </span>
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Xóa bộ lọc
            </button>
          </div>
        )}
      </div>

      {/* Giao diện thẻ gọn gàng trên Điện thoại (< md) */}
      <div className="md:hidden divide-y divide-slate-200">
        {paginatedRows.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-400">
            {emptyMessage}
          </div>
        ) : (
          paginatedRows.map((row, idx) => {
            const rowIndex =
              pageSize === -1 ? idx : (safePage - 1) * pageSize + idx;
            const actionCol = columns.find((c) => c.key === 'actions');
            const contentCols = columns.filter((c) => c.key !== 'actions');

            return (
              <div
                key={rowKey(row)}
                onClick={() => onRowClick && onRowClick(row)}
                className={`p-3 bg-white transition ${
                  onRowClick ? 'cursor-pointer active:bg-slate-50' : ''
                }`}
              >
                {mobileRender ? (
                  mobileRender(row, rowIndex)
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      {contentCols.map((col, cIdx) => (
                        <div
                          key={col.key}
                          className={`space-y-0.5 min-w-0 ${
                            cIdx === 0 || cIdx === 1 ? 'col-span-2' : ''
                          }`}
                        >
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {col.label}
                          </div>
                          <div className="text-xs text-slate-800 break-words">
                            {col.render(row, rowIndex)}
                          </div>
                        </div>
                      ))}
                    </div>

                    {actionCol && (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                        {actionCol.render(row, rowIndex)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bảng trên Máy tính / Tablet (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => handleSortClick(col)}
                    className={`px-4 py-3 select-none ${
                      col.sortable
                        ? 'cursor-pointer hover:bg-slate-100 text-slate-700'
                        : ''
                    } ${col.className || ''}`}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>{col.label}</span>
                      {col.sortable && (
                        <span>
                          {isSorted ? (
                            sortDir === 'ASC' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
            {paginatedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-6 py-10 text-center text-slate-400"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paginatedRows.map((row, idx) => (
                <tr
                  key={rowKey(row)}
                  onClick={() => onRowClick && onRowClick(row)}
                  className={`transition ${
                    onRowClick
                      ? 'cursor-pointer hover:bg-slate-50'
                      : 'hover:bg-slate-50/60'
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 align-middle ${col.className || ''}`}
                    >
                      {col.render(
                        row,
                        pageSize === -1 ? idx : (safePage - 1) * pageSize + idx,
                      )}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Phân trang */}
      <div className="px-3.5 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Hiển thị{' '}
            <strong>
              {totalCount === 0
                ? 0
                : pageSize === -1
                  ? 1
                  : (safePage - 1) * pageSize + 1}
            </strong>{' '}
            –{' '}
            <strong>
              {pageSize === -1
                ? totalCount
                : Math.min(safePage * pageSize, totalCount)}
            </strong>{' '}
            / <strong>{totalCount}</strong>
          </span>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span className="hidden sm:inline">Số dòng:</span>
          <div className="hidden sm:inline-flex rounded border border-slate-300 bg-white overflow-hidden">
            {[
              { label: '10', val: 10 },
              { label: '20', val: 20 },
              { label: '50', val: 50 },
              { label: 'Tất cả', val: -1 },
            ].map((btn) => (
              <button
                key={btn.val}
                type="button"
                onClick={() => {
                  setPageSize(btn.val);
                  setCurrentPage(1);
                }}
                className={`px-2 py-0.5 text-xs font-medium border-r last:border-r-0 border-slate-200 ${
                  pageSize === btn.val
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {pageSize !== -1 && totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              className="p-1 rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-medium text-slate-700">
              Trang {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              className="p-1 rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
