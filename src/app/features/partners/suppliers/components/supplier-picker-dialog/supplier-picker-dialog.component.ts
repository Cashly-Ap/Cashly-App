import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { SupplierApiService } from '@features/partners/suppliers/services/api/supplier-api.service';
import { SupplierList } from '@features/partners/suppliers/models/interfaces/supplier-list.interface';
import {
  SUPPLIER_TYPES,
  SupplierType,
} from '@features/partners/suppliers/models/enums/supplier-type.enum';
import { PartnerPickerDialogComponent } from '@shared/components/partner-picker-dialog/partner-picker-dialog.component';
import {
  PartnerPickerFilters,
  PartnerPickerItem,
} from '@shared/components/partner-picker-dialog/partner-picker.models';

@Component({
  selector: 'app-supplier-picker-dialog',
  standalone: true,
  imports: [PartnerPickerDialogComponent],
  templateUrl: './supplier-picker-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplierPickerDialogComponent {
  private readonly supplierApi = inject(SupplierApiService);

  readonly visible = input<boolean>(false);
  readonly supplierSelected = output<SupplierList>();
  readonly cancelled = output<void>();

  readonly supplierTypes = SUPPLIER_TYPES;

  readonly loadSuppliers = (filters: PartnerPickerFilters) =>
    this.supplierApi.getAll({
      search: filters.search,
      type: filters.type as SupplierType | undefined,
      active: true,
      page: filters.page,
      size: filters.size,
    });

  onItemSelected(item: PartnerPickerItem): void {
    this.supplierSelected.emit(item as SupplierList);
  }
}
