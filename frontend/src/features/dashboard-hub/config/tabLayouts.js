/** Section layout definitions per dashboard tab (matches backend registry keys). */

export const TAB_LAYOUTS = {
  overview: [
    { type: "summary", sectionKey: "summary_cards", title: null },
    { type: "chart", sectionKey: "pipeline_chart", title: "Procurement pipeline", chartKey: "pipeline_chart" },
    { type: "table", sectionKey: "activity_table", title: "Operational snapshot", tableKey: "activity_table" },
  ],
  procurement: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "pipeline_chart", title: "Procurement volume", chartKey: "pipeline_chart" },
    { type: "table", sectionKey: "pending_table", title: "Pending requisitions", tableKey: "pending_table" },
  ],
  receiving: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "outcomes_chart", title: "QC outcomes", chartKey: "outcomes_chart" },
    { type: "table", sectionKey: "backlog_table", title: "QC backlog", tableKey: "backlog_table" },
  ],
  inventory: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "value_chart", title: "Stock value by sector", chartKey: "value_chart" },
    { type: "table", sectionKey: "sector_table", title: "Sector summary", tableKey: "sector_table" },
    { type: "table", sectionKey: "expiring_table", title: "Expiring stock", tableKey: "expiring_table" },
  ],
  production: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "output_chart", title: "Production output trend", chartKey: "output_chart" },
    { type: "table", sectionKey: "work_orders_table", title: "Work orders", tableKey: "work_orders_table" },
  ],
  recovery: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "status_chart", title: "Exception status", chartKey: "status_chart" },
    { type: "table", sectionKey: "exceptions_table", title: "Recent exceptions", tableKey: "exceptions_table" },
  ],
  accounts: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "bank_flow_chart", title: "Bank collections", chartKey: "bank_flow_chart" },
    { type: "chart", sectionKey: "monthly_trend_chart", title: "Daily collection trend", chartKey: "monthly_trend_chart" },
    { type: "table", sectionKey: "dealer_balance_table", title: "Company collections", tableKey: "dealer_balance_table" },
  ],
  reports: [
    { type: "summary", sectionKey: "summary_cards" },
    { type: "chart", sectionKey: "compliance_chart", title: "Compliance metrics", chartKey: "compliance_chart" },
    { type: "table", sectionKey: "summary_table", title: "Report summary", tableKey: "summary_table" },
  ],
};

export const TAB_ICONS = {
  overview: "heroicons:home-modern",
  procurement: "heroicons:shopping-cart",
  receiving: "heroicons:clipboard-document-check",
  inventory: "heroicons:cube",
  production: "heroicons:cog-6-tooth",
  recovery: "heroicons:wrench-screwdriver",
  accounts: "heroicons:banknotes",
  reports: "heroicons:document-chart-bar",
};
