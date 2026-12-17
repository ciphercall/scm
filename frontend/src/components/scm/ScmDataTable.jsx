import React, { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { Menu, Transition } from "@headlessui/react";
import DataTable from "react-data-table-component";
import { StyleSheetManager } from "styled-components";
import Icon from "@/components/ui/Icon";
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";
import initTheme from "@/components/ui/data-table-component/CustomTheme";
import SpinnerSquare from "@/components/common/SpinnerSquare";
import { DataNotFound } from "@/components/DataNotFound";
import ScmSectionSyncButton from "./ScmSectionSyncButton";
import { SCM_DEFAULT_PAGE_SIZE, SCM_PAGE_SIZE_OPTIONS } from "./scmGridDefaults";
import {
  getDefaultVisibleColumnIds,
  getScmColumnDefinitions,
  getScmDefaultTableKey,
  hasStoredVisibleColumnSelection,
  loadVisibleColumnIds,
  saveVisibleColumns,
} from "./scmColumnVisibility";
import { getScmRoutePrefetchEntry } from "@/prefetch/scmRouteManifest";
import { useRoutePrefetch } from "@/prefetch/RoutePrefetchContext";
import { normalizeScmColumnsForViewport } from "./scmDataTableViewport";
import { coerceServerPaginationTotalRows } from "@/utils/scmPagination";

// Initialise the dark theme once
initTheme();

// react-data-table-component passes these as styled-component props but they are
// not valid HTML attributes — filter them out to suppress DOM warnings.
const DTC_STYLED_PROPS = new Set([
  "center", "right", "minWidth", "grow", "wrap", "compact",
  "allowOverflow", "hide", "button", "noPadding",
]);

const shouldForwardProp = (prop) => !DTC_STYLED_PROPS.has(prop);

/** Theme colors always come from getCustomStyles; callers may only override layout. */
const THEME_STYLE_KEYS = [
  "backgroundColor",
  "color",
  "fill",
  "borderColor",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "outlineColor",
];

function pickThemeStyleKeys(style = {}) {
  const picked = {};
  THEME_STYLE_KEYS.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(style, key)) {
      picked[key] = style[key];
    }
  });
  return picked;
}

function areSameColumnIds(currentIds = [], nextIds = []) {
  if (currentIds.length !== nextIds.length) {
    return false;
  }

  return currentIds.every((columnId, index) => columnId === nextIds[index]);
}

/**
 * Standard data table wrapper for SCM list pages.
 * Applies dark or light styling based on the current theme setting.
 *
 * For server-side pagination, pass:
 *   paginationServer={true}
 *   paginationTotalRows={meta.total}
 *   onChangePage={handlePageChange}
 *   onChangeRowsPerPage={handlePerRowsChange}
 */
export default function ScmDataTable({
  columns,
  data = [],
  loading = false,
  title,
  description,
  headerActions,
  columnPanelFooter,
  onSync,
  syncing = false,
  syncLabel,
  syncDisabled = false,
  onRowClicked,
  selectableRows = false,
  onSelectedRowsChange,
  pagination = true,
  paginationPerPage = SCM_DEFAULT_PAGE_SIZE,
  paginationRowsPerPageOptions = SCM_PAGE_SIZE_OPTIONS,
  paginationServer = false,
  paginationTotalRows,
  paginationDefaultPage,
  onChangePage,
  onChangeRowsPerPage,
  fixedHeaderScrollHeight,
  tableKey,
  defaultHiddenColumnIds = [],
  responsive = false,
  customStyles: _customStyles,
  theme: _theme,
  ...rest
}) {
  const { darkMode } = useSelector((state) => state.layout);
  const location = useLocation();
  const { notifyPageNavigation, warmRoute } = useRoutePrefetch();
  const resolvedTableKey = tableKey || getScmDefaultTableKey(location.pathname);
  const routePrefetchEntry = useMemo(
    () => getScmRoutePrefetchEntry(location.pathname),
    [location.pathname],
  );
  const columnDefinitions = useMemo(() => getScmColumnDefinitions(columns), [columns]);
  const columnVisibilitySignature = useMemo(
    () => columnDefinitions.map((column) => `${column.id}:${column.visibilityLabel}`).join("|"),
    [columnDefinitions],
  );
  const defaultHiddenSignature = useMemo(
    () => (defaultHiddenColumnIds || []).map(String).sort().join("|"),
    [defaultHiddenColumnIds],
  );

  const mergedCustomStyles = useMemo(() => {
    const base = getCustomStyles(darkMode);
    const overrides = _customStyles && typeof _customStyles === "object" ? { ..._customStyles } : {};

    // Bound the table body only (pagination stays outside): keeps the header
    // sticky while the rows scroll, without touching the neutralized
    // responsiveWrapper max-height that RDT uses for pagination trapping.
    if (fixedHeaderScrollHeight) {
      const existing = overrides.tableWrapper || {};
      overrides.tableWrapper = {
        ...existing,
        style: {
          ...(existing.style || {}),
          maxHeight: fixedHeaderScrollHeight,
          overflow: "auto",
        },
      };
    }

    if (!Object.keys(overrides).length) {
      return base;
    }

    const merged = { ...base };
    Object.entries(overrides).forEach(([key, value]) => {
      if (value && typeof value === "object" && value.style) {
        const baseSectionStyle = base[key]?.style || {};
        merged[key] = {
          ...merged[key],
          ...value,
          style: {
            ...merged[key]?.style,
            ...value.style,
            // Re-apply theme colors so light-only page customStyles cannot break dark mode
            ...pickThemeStyleKeys(baseSectionStyle),
          },
        };
      } else {
        merged[key] = value;
      }
    });
    return merged;
  }, [darkMode, _customStyles, fixedHeaderScrollHeight]);

  const [visibleColumnIds, setVisibleColumnIds] = useState(() =>
    loadVisibleColumnIds(
      resolvedTableKey,
      columnDefinitions,
      defaultHiddenColumnIds,
    ),
  );

  const [hasColumnSelection, setHasColumnSelection] = useState(() => hasStoredVisibleColumnSelection(resolvedTableKey));

  useEffect(() => {
    setVisibleColumnIds((currentIds) => {
      const nextIds = loadVisibleColumnIds(
        resolvedTableKey,
        columnDefinitions,
        defaultHiddenColumnIds,
      );
      return areSameColumnIds(currentIds, nextIds) ? currentIds : nextIds;
    });
    setHasColumnSelection(hasStoredVisibleColumnSelection(resolvedTableKey));
  }, [columnVisibilitySignature, defaultHiddenSignature, resolvedTableKey]);

  useEffect(() => {
  if (!hasColumnSelection) {
    return;
  }

  saveVisibleColumns(resolvedTableKey, columnDefinitions, visibleColumnIds);
}, [columnVisibilitySignature, hasColumnSelection, resolvedTableKey, visibleColumnIds]);

  const visibleColumnIdSet = useMemo(() => new Set(visibleColumnIds), [visibleColumnIds]);

  const visibleColumns = useMemo(() => {
  const filteredColumns = columnDefinitions.filter((column) => visibleColumnIdSet.has(column.id));
  const columnsForTable = filteredColumns.length ? filteredColumns : columnDefinitions;
  return normalizeScmColumnsForViewport(columnsForTable);
}, [columnDefinitions, visibleColumnIdSet]);

  const hasHeader = Boolean(title || description || headerActions || onSync || columnDefinitions.length);
  const shellClassName = "scm-data-table relative min-w-0 w-full rounded-2xl border border-slate-200/80 shadow-sm dark:border-slate-700/80";
  const contentClassName = hasHeader ? "min-w-0 rounded-b-2xl" : "min-w-0 rounded-2xl";

  const toggleColumn = (columnId) => {
    setHasColumnSelection(true);
    setVisibleColumnIds((currentIds) => {
      if (currentIds.includes(columnId)) {
        if (currentIds.length === 1) {
          return currentIds;
        }

        return currentIds.filter((id) => id !== columnId);
      }

      return [...currentIds, columnId];
    });
  };

  const resetColumns = () => {
    setHasColumnSelection(true);
    setVisibleColumnIds(
      getDefaultVisibleColumnIds(columnDefinitions, defaultHiddenColumnIds),
    );
  };

  const handleRowClicked = useCallback((row, event) => {
    const detailPath = routePrefetchEntry?.buildDetailPath?.(row);

    if (detailPath) {
      warmRoute(detailPath, {
        source: "row-click",
      }).catch(() => {
        // Route warmup failures must never block the existing row navigation path.
      });
    }

    onRowClicked?.(row, event);
  }, [onRowClicked, routePrefetchEntry, warmRoute]);

  const header = hasHeader ? (
    <div className="flex items-start justify-between gap-3 rounded-t-2xl border-b border-slate-200/80 bg-slate-50/70 px-4 py-2 dark:border-slate-700/80 dark:bg-slate-900/60">
      <div>
        {title && (
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {title}
          </h3>
        )}
        {description && (
          <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {description}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {columnDefinitions.length > 0 && (
          <Menu as="div" className="relative z-20">
            <Menu.Button className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
              <Icon icon="heroicons:view-columns" className="text-sm" />
              Columns
            </Menu.Button>
            <Transition
              as={Fragment}
              enter="transition ease-out duration-100"
              enterFrom="transform opacity-0 scale-95"
              enterTo="transform opacity-100 scale-100"
              leave="transition ease-in duration-75"
              leaveFrom="transform opacity-100 scale-100"
              leaveTo="transform opacity-0 scale-95"
            >
              <Menu.Items className="absolute right-0 z-50 mt-2 w-72 origin-top-right rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Visible Columns</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Hide or restore grid columns for this page.</p>
                  </div>
                  <button
                    type="button"
                    onClick={resetColumns}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    Reset
                  </button>
                </div>

                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {columnDefinitions.map((column) => {
                    const checked = visibleColumnIdSet.has(column.id);

                    return (
                      <label
                        key={column.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200/80 px-3 py-1.5 text-xs text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleColumn(column.id)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>{column.visibilityLabel}</span>
                      </label>
                    );
                  })}
                </div>

                {columnPanelFooter ? (
                  <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                    {columnPanelFooter}
                  </div>
                ) : null}
              </Menu.Items>
            </Transition>
          </Menu>
        )}
        {headerActions}
        {onSync && (
          <ScmSectionSyncButton
            onClick={onSync}
            syncing={syncing}
            disabled={syncDisabled}
            label={syncLabel || (title ? `Sync ${title}` : "Sync table")}
          />
        )}
      </div>
    </div>
  ) : null;

  const effectivePaginationTotalRows = useMemo(
    () =>
      paginationServer
        ? coerceServerPaginationTotalRows(paginationTotalRows, data?.length || 0)
        : paginationTotalRows,
    [data?.length, paginationServer, paginationTotalRows],
  );

  if (loading) {
    return (
      <div className={shellClassName}>
        {header}
        <div className={contentClassName}>
          <div className="flex items-center justify-center py-12">
            <SpinnerSquare />
          </div>
        </div>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className={shellClassName}>
        {header}
        <div className={contentClassName}>
          <DataNotFound />
        </div>
      </div>
    );
  }

  return (
    <div className={shellClassName}>
      {header}
      <div className={contentClassName}>
        <div className="min-w-0 w-full overflow-x-auto">
          <StyleSheetManager shouldForwardProp={shouldForwardProp}>
            <DataTable
              columns={visibleColumns}
              data={data}
              customStyles={mergedCustomStyles}
              theme={darkMode ? "solarized" : "default"}
              striped
              fixedHeader
              highlightOnHover
              pointerOnHover={!!onRowClicked}
              onRowClicked={onRowClicked ? handleRowClicked : undefined}
              selectableRows={selectableRows}
              onSelectedRowsChange={onSelectedRowsChange}
              pagination={pagination}
              paginationPerPage={paginationPerPage}
              paginationRowsPerPageOptions={paginationRowsPerPageOptions}
              paginationServer={paginationServer}
              paginationTotalRows={effectivePaginationTotalRows}
              paginationDefaultPage={paginationDefaultPage}
              onChangePage={(nextPage, totalRows) => {
                notifyPageNavigation(location.pathname, nextPage);
                onChangePage?.(nextPage, totalRows);
              }}
              onChangeRowsPerPage={(nextPerPage, nextPage) => {
                notifyPageNavigation(location.pathname, nextPage);
                onChangeRowsPerPage?.(nextPerPage, nextPage);
              }}
              responsive={responsive}
              {...rest}
            />
          </StyleSheetManager>
          
        </div>
      </div>
    </div>
  );
}
