export type SalesReportMode = 'SIMPLE' | 'DETAILED';

export type SalesReportGroupBy = 'CUSTOMER' | 'PRODUCT';

export interface SalesReportFilters {
  dateFrom?: string;
  dateTo?: string;
  mode: SalesReportMode;
  groupBy: SalesReportGroupBy;
  customerIds?: string[];
  productIds?: string[];
  categoryIds?: string[];
}

export interface SalesReportSelection {
  id: string;
  label: string;
}
