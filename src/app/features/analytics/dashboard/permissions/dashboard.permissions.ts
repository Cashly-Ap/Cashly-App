export enum DashboardPermission {
  VIEW = 'DASHBOARD_VIEW',
  REPORT_SALES = 'SALES_INVOICES_INVOICES_REPORT_SALES',
}

export const DASHBOARD_PERMISSIONS = [
  { code: DashboardPermission.VIEW, labelKey: 'analytics.dashboard.permissions.view' },
  {
    code: DashboardPermission.REPORT_SALES,
    labelKey: 'platform.auth.permissions.sales_invoices_invoices.report_sales',
  },
] as const;
