import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { LanguageService } from '@core/i18n/language.service';
import { TranslateOptionsPipe } from '@core/i18n/translate-options.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { RecordSelectionService } from '@core/layouts/services/record-selection.service';
import {
  SalesReportFilters,
  SalesReportGroupBy,
  SalesReportMode,
  SalesReportSelection,
} from '@features/analytics/dashboard/reporting/models/interfaces/sales-report-filters.interface';
import { PermissionDirective } from '@features/platform/auth/authorization/directives/permission.directive';
import { DateInputComponent } from '@shared/components/ui/selection/date-input/date-input.component';
import { ReportPdfModalComponent } from '@shared/components/ui/report-pdf-modal/report-pdf-modal.component';
import { SelectComponent } from '@shared/components/ui/selection/select/select.component';

interface SelectOption {
  value: string;
  label: string;
}

const CUSTOMER_ROUTE = '/partners/customers';
const PRODUCT_ROUTE = '/catalog/products';
const CATEGORY_ROUTE = '/catalog/categories';

@Component({
  selector: 'app-sales-report-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateInputComponent,
    ReportPdfModalComponent,
    SelectComponent,
    TranslateOptionsPipe,
    TranslatePipe,
    PermissionDirective,
    FormsModule,
    ButtonModule,
  ],
  templateUrl: './sales-report-modal.component.html',
})
export class SalesReportModalComponent {
  private readonly selection = inject(RecordSelectionService);

  readonly locale = inject(LanguageService).locale;

  readonly visible = input(false);
  readonly visibleChange = output<boolean>();
  readonly onGeneratePdf = output<SalesReportFilters>();
  readonly onGenerateExcel = output<SalesReportFilters>();

  readonly dateFrom = signal<Date | null>(null);
  readonly dateTo = signal<Date | null>(null);
  readonly mode = signal<SalesReportMode>('SIMPLE');
  readonly groupBy = signal<SalesReportGroupBy>('CUSTOMER');
  readonly customers = signal<SalesReportSelection[]>([]);
  readonly products = signal<SalesReportSelection[]>([]);
  readonly categories = signal<SalesReportSelection[]>([]);

  readonly modeOptions: SelectOption[] = [
    { value: 'SIMPLE', label: 'analytics.dashboard.salesReportSimple' },
    { value: 'DETAILED', label: 'analytics.dashboard.salesReportDetailed' },
  ];

  readonly groupByOptions: SelectOption[] = [
    { value: 'CUSTOMER', label: 'analytics.dashboard.salesReportGroupByCustomer' },
    { value: 'PRODUCT', label: 'analytics.dashboard.salesReportGroupByProduct' },
  ];

  readonly dateFormat = computed(() => (this.locale() === 'en-US' ? 'mm/dd/yy' : 'dd/mm/yy'));

  openCustomerPicker(): void {
    this.selection.open(CUSTOMER_ROUTE, {
      title: 'analytics.dashboard.salesReportSelectCustomers',
      multiple: true,
      selectedIds: this.customers().map((customer) => customer.id),
      selectedLabel: 'shared.selectedCustomers',
      onConfirm: (items) =>
        this.customers.set(items.map((item) => ({ id: item.id, label: item.label }))),
    });
  }

  openProductPicker(): void {
    this.selection.open(PRODUCT_ROUTE, {
      title: 'analytics.dashboard.salesReportSelectProducts',
      multiple: true,
      selectedIds: this.products().map((product) => product.id),
      selectedLabel: 'shared.selectedProducts',
      onConfirm: (items) =>
        this.products.set(items.map((item) => ({ id: item.id, label: item.label }))),
    });
  }

  openCategoryPicker(): void {
    this.selection.open(CATEGORY_ROUTE, {
      title: 'analytics.dashboard.salesReportSelectCategories',
      multiple: true,
      selectedIds: this.categories().map((category) => category.id),
      selectedLabel: 'shared.selectedCategories',
      onConfirm: (items) =>
        this.categories.set(items.map((item) => ({ id: item.id, label: item.label }))),
    });
  }

  removeCustomer(id: string): void {
    this.customers.update((customers) => customers.filter((customer) => customer.id !== id));
  }

  removeProduct(id: string): void {
    this.products.update((products) => products.filter((product) => product.id !== id));
  }

  removeCategory(id: string): void {
    this.categories.update((categories) => categories.filter((category) => category.id !== id));
  }

  onHide(): void {
    this.visibleChange.emit(false);
  }

  generatePdf(): void {
    this.onGeneratePdf.emit(this.buildFilters());
    this.visibleChange.emit(false);
  }

  generateExcel(): void {
    this.onGenerateExcel.emit(this.buildFilters());
  }

  private buildFilters(): SalesReportFilters {
    return {
      dateFrom: this.dateFrom() ? this.formatDate(this.dateFrom()!) : undefined,
      dateTo: this.dateTo() ? this.formatDate(this.dateTo()!) : undefined,
      mode: this.mode(),
      groupBy: this.groupBy(),
      customerIds: this.customers().length
        ? this.customers().map((customer) => customer.id)
        : undefined,
      productIds: this.products().length ? this.products().map((product) => product.id) : undefined,
      categoryIds: this.categories().length
        ? this.categories().map((category) => category.id)
        : undefined,
    };
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
