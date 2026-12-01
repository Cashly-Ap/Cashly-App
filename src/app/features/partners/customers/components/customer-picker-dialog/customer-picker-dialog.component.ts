import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CustomerApiService } from '@features/partners/customers/services/api/customer-api.service';
import { CustomerList } from '@features/partners/customers/models/interfaces/customer-list.interface';
import {
  CUSTOMER_TYPES,
  CustomerType,
} from '@features/partners/customers/models/enums/customer-type.enum';
import { PartnerPickerDialogComponent } from '@shared/components/partner-picker-dialog/partner-picker-dialog.component';
import {
  PartnerPickerFilters,
  PartnerPickerItem,
} from '@shared/components/partner-picker-dialog/partner-picker.models';

@Component({
  selector: 'app-customer-picker-dialog',
  standalone: true,
  imports: [PartnerPickerDialogComponent],
  templateUrl: './customer-picker-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerPickerDialogComponent {
  private readonly customerApi = inject(CustomerApiService);

  readonly visible = input<boolean>(false);
  readonly description = input('Busque y seleccione el cliente para el pedido');
  readonly hasExistingItems = input<boolean>(false);
  readonly multiple = input<boolean>(false);
  readonly requireConfirmation = input(false);
  readonly initialSelected = input<CustomerList[]>([]);
  readonly customerSelected = output<CustomerList>();
  readonly customersSelected = output<CustomerList[]>();
  readonly cancelled = output<void>();

  readonly customerTypes = CUSTOMER_TYPES;

  readonly title = computed(() =>
    this.multiple() ? 'sales.orders.selectCustomers' : 'finance.billing.invoices.selectCustomer',
  );

  readonly subtitle = computed(() =>
    this.multiple() ? 'sales.orders.selectOneOrMoreCustomers' : this.description(),
  );

  readonly loadCustomers = (filters: PartnerPickerFilters) =>
    this.customerApi.getForPicker({
      search: filters.search,
      type: filters.type as CustomerType | undefined,
      page: filters.page,
      size: filters.size,
    });

  onItemSelected(item: PartnerPickerItem): void {
    this.customerSelected.emit(item as CustomerList);
  }

  onItemsSelected(items: PartnerPickerItem[]): void {
    this.customersSelected.emit(items as CustomerList[]);
  }
}
