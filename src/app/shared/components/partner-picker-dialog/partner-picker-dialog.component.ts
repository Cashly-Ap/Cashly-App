import { TranslateOptionsPipe } from '@core/i18n/translate-options.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { CancelButtonComponent } from '@shared/components/ui/cancel-button/cancel-button.component';
import { DataTableComponent } from '@shared/components/ui/data-table/data-table.component';
import { DialogHeaderComponent } from '@shared/components/ui/dialog-header/dialog-header.component';
import { LoadingSpinnerComponent } from '@shared/components/ui/loading-spinner/loading-spinner.component';
import { ModalComponent } from '@shared/components/ui/modal/modal.component';
import { SearchFieldComponent } from '@shared/components/ui/search-field/search-field.component';
import { TableCardComponent } from '@shared/components/ui/table-card/table-card.component';
import { ListFilterComponent } from '@shared/components/list/list-filter/list-filter.component';
import {
  PartnerPickerItem,
  PartnerPickerLoader,
  PartnerPickerTypeOption,
} from '@shared/components/partner-picker-dialog/partner-picker.models';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-partner-picker-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DataTableComponent,
    DialogHeaderComponent,
    TableCardComponent,
    CancelButtonComponent,
    ListFilterComponent,
    TranslateOptionsPipe,
    TranslatePipe,
    ModalComponent,
    LoadingSpinnerComponent,
    ButtonModule,
    FormsModule,
    SelectModule,
    SearchFieldComponent,
  ],
  templateUrl: './partner-picker-dialog.component.html',
})
export class PartnerPickerDialogComponent {
  readonly visible = input<boolean>(false);
  readonly icon = input<string>('pi pi-user');
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly searchPlaceholder = input.required<string>();
  readonly typeOptions = input<readonly PartnerPickerTypeOption[]>([]);
  readonly countSingular = input.required<string>();
  readonly countPlural = input.required<string>();
  readonly emptyMessage = input.required<string>();
  readonly warningMessage = input<string | null>(null);
  readonly selectedCountMessage = input<string>('sales.orders.selectedCustomerCount');
  readonly useSelectedLabel = input<string>('sales.orders.useSelected');
  readonly loader = input.required<PartnerPickerLoader>();
  readonly multiple = input<boolean>(false);
  readonly requireConfirmation = input<boolean>(false);
  readonly initialSelected = input<PartnerPickerItem[]>([]);
  readonly hasExistingItems = input<boolean>(false);

  readonly itemSelected = output<PartnerPickerItem>();
  readonly itemsSelected = output<PartnerPickerItem[]>();
  readonly cancelled = output<void>();

  readonly search = signal<string>('');
  readonly items = signal<PartnerPickerItem[]>([]);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly loading = signal<boolean>(true);
  readonly selected = signal<PartnerPickerItem[]>([]);
  readonly filterType = signal<string | null>(null);

  readonly pageSize = PAGE_SIZE;

  readonly confirmedItem = computed(() => {
    const item = this.selected()[0];
    return !this.loading() && item && this.items().some((current) => current.id === item.id)
      ? item
      : null;
  });

  readonly pageLabel = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage() + 1;
    return total > 0 ? `Página ${current} de ${total}` : '';
  });

  readonly activeFilterCount = computed(() => {
    return this.filterType() !== null ? 1 : 0;
  });

  private initialized = false;

  private readonly loadOnOpen = effect(() => {
    if (!this.visible() || this.initialized) return;
    this.initialized = true;
    this.loading.set(true);
    this.resetSelectionState();
    this.load(0);
  });

  typeLabel(type: string): string {
    return this.typeOptions().find((option) => option.value === type)?.label ?? type;
  }

  onDialogShow(): void {
    if (!this.initialized) {
      this.initialized = true;
      this.loading.set(true);
      this.resetSelectionState();
      this.load(0);
    }
    this.resetSelectionState();
  }

  onSearchChange(value: string): void {
    this.search.set(value);
    this.load(0);
  }

  onPagePrev(): void {
    if (this.currentPage() > 0) {
      this.load(this.currentPage() - 1);
    }
  }

  onPageNext(): void {
    if (this.currentPage() < this.totalPages() - 1) {
      this.load(this.currentPage() + 1);
    }
  }

  onSelect(item: PartnerPickerItem): void {
    if (!this.multiple()) {
      if (this.requireConfirmation()) {
        this.selected.set([item]);
        return;
      }
      this.itemSelected.emit(item);
      return;
    }
    this.selected.update((current) =>
      current.some((selected) => selected.id === item.id)
        ? current.filter((selected) => selected.id !== item.id)
        : [...current, item],
    );
  }

  isSelected(item: PartnerPickerItem): boolean {
    return (
      (this.multiple() || this.requireConfirmation()) &&
      this.selected().some((selected) => selected.id === item.id)
    );
  }

  confirmSingle(): void {
    const item = this.confirmedItem();
    if (this.requireConfirmation() && !this.multiple() && item) {
      this.itemSelected.emit(item);
    }
  }

  confirmMultiple(): void {
    if (this.selected().length > 0) this.itemsSelected.emit(this.selected());
  }

  onCancel(): void {
    this.cancelled.emit();
  }

  selectType(type: string | null): void {
    this.filterType.set(type ?? null);
    this.load(0);
  }

  clearFilters(): void {
    this.filterType.set(null);
    this.load(0);
  }

  private load(page: number): void {
    if (this.requireConfirmation() && !this.multiple()) this.selected.set([]);
    this.loading.set(true);
    this.loader()({
      search: this.search() || undefined,
      type: this.filterType() ?? undefined,
      page,
      size: PAGE_SIZE,
    }).subscribe({
      next: (response) => {
        this.items.set(response.content);
        this.totalElements.set(response.totalElements);
        this.totalPages.set(response.totalPages);
        this.currentPage.set(response.number);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private resetSelectionState(): void {
    this.search.set('');
    this.currentPage.set(0);
    this.selected.set(this.multiple() ? [...this.initialSelected()] : []);
  }
}
