import { Observable } from 'rxjs';

export interface PartnerPickerItem {
  id: string;
  code: number;
  legalName: string;
  rif: string;
  type: string;
}

export interface PartnerPickerFilters {
  search?: string;
  type?: string;
  page: number;
  size: number;
}

export interface PartnerPickerPage {
  content: PartnerPickerItem[];
  totalElements: number;
  totalPages: number;
  number: number;
}

export interface PartnerPickerTypeOption {
  label: string;
  value: string;
}

export type PartnerPickerLoader = (filters: PartnerPickerFilters) => Observable<PartnerPickerPage>;
