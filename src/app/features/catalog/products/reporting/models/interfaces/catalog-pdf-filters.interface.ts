export interface CatalogPdfFilters {
  search?: string;
  categoryIds?: string[];
  warehouseIds?: string[];
  showStock?: boolean;
  withStock?: boolean;
  lowStock?: boolean;
}
