import { LocalizedNumberPipe } from '@core/i18n/localized-format.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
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
import { Observable, map } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { EmptyStateComponent } from '@shared/components/ui/empty-state/empty-state.component';
import { PurchaseLineFormData } from '@features/procurement/purchases/models/interfaces/purchase-form-data.interface';
import { PurchaseProduct } from '@features/procurement/purchases/models/interfaces/purchase-product.interface';
import { PurchaseApiService } from '@features/procurement/purchases/services/api/purchase-api.service';
import { ProductList } from '@features/catalog/products/models/interfaces/product-list.interface';
import { RecordSelectionService } from '@core/layouts/services/record-selection.service';
import {
  LookupColumn,
  LookupItem,
  LookupQuery,
  LookupResult,
  LookupStockControl,
} from '@core/layouts/models/lookup-definition.model';
import {
  ProductPickerFilters,
  ProductPickerItem,
  ProductPickerPage,
  ProductPickerSelection,
} from '@shared/components/product-picker-dialog/product-picker.models';
import { StockAllocationButtonComponent } from '@shared/components/stock-allocation-button/stock-allocation-button.component';
import { WarehouseAllocation } from '@features/sales/orders/models/interfaces/order-item-allocation.interface';
import { WarehouseStockEntry } from '@shared/components/warehouse-stock-dialog/warehouse-stock-entry.interface';
import { WarehouseStockDialogComponent } from '@shared/components/warehouse-stock-dialog/warehouse-stock-dialog.component';
import { ProductPickerAllocation } from '@shared/components/product-picker-dialog/product-picker.models';
import { SingleWarehouseContext } from '@features/inventory/warehouses/models/interfaces/single-warehouse.interface';

const PRODUCT_LOOKUP_COLUMNS: readonly LookupColumn[] = [
  {
    key: 'code',
    label: 'finance.treasury.paymentmethods.code',
    width: '8rem',
    mono: true,
    muted: true,
  },
  { key: 'name', label: 'finance.treasury.paymentmethods.name', emphasis: true },
  { key: 'category', label: 'finance.billing.invoices.category' },
  { key: 'price', label: 'procurement.purchases.price', width: '8rem', alignRight: true },
  {
    key: 'available',
    label: 'shared.availableStock',
    width: '7rem',
    alignRight: true,
  },
  {
    key: 'reserved',
    label: 'shared.reservedStock',
    width: '7rem',
    alignRight: true,
  },
];

@Component({
  selector: 'app-purchase-items-table',
  standalone: true,
  imports: [
    TranslatePipe,
    LocalizedNumberPipe,
    FormsModule,
    ButtonModule,
    TooltipModule,
    EmptyStateComponent,
    StockAllocationButtonComponent,
    WarehouseStockDialogComponent,
  ],
  templateUrl: './purchase-items-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseItemsTableComponent {
  private readonly purchaseApi = inject(PurchaseApiService);
  private readonly selection = inject(RecordSelectionService);

  readonly items = input<PurchaseLineFormData[]>([]);
  readonly products = input<ProductList[]>([]);
  readonly readonly = input<boolean>(false);
  readonly singleWarehouse = input<SingleWarehouseContext | null>(null);
  readonly itemsChange = output<PurchaseLineFormData[]>();

  readonly lookupStockVisible = signal(false);
  readonly lookupStockEntries = signal<WarehouseStockEntry[]>([]);
  private lookupStockProduct: ProductPickerItem | null = null;
  private lookupStockResolve: (() => void) | null = null;
  private readonly lookupStockControls = new Map<string, LookupStockControl>();

  readonly excludedProductIds = computed(() => new Set(this.items().map((i) => i.productId)));

  readonly loadProducts = (filters: ProductPickerFilters): Observable<ProductPickerPage> =>
    this.purchaseApi
      .getProductsForPurchase({
        search: filters.search,
        categoryId: filters.categoryId,
        composite: filters.composite,
        page: filters.page,
        size: filters.size,
      })
      .pipe(
        map((response) => ({
          content: response.content.map((product) => this.toPickerItem(product)),
          totalElements: response.totalElements,
          totalPages: response.totalPages,
          number: response.number,
        })),
      );

  readonly total = computed(() =>
    this.items().reduce((sum, i) => sum + i.quantity * i.unitCost, 0),
  );

  openPicker(): void {
    this.selection.open('/catalog/products', {
      title: 'shared.products',
      multiple: true,
      selectedLabel: 'shared.selectedProducts',
      columns: PRODUCT_LOOKUP_COLUMNS,
      loader: (query) => this.loadProductLookup(query),
      onConfirm: (items) => this.onProductsPicked(items),
    });
  }

  private loadProductLookup(query: LookupQuery): Observable<LookupResult> {
    return this.loadProducts({
      search: query.search || undefined,
      page: query.page,
      size: query.size,
    }).pipe(
      map((page) => ({
        items: page.content
          .filter((product) => !this.excludedProductIds().has(product.id))
          .map((product) => {
            const lookupProduct = this.toLookupProduct(product);
            const available = product.stockItems.reduce((sum, item) => sum + item.available, 0);
            const reserved = product.stockItems.reduce((sum, item) => sum + item.reserved, 0);
            return {
              id: product.id,
              label: product.name,
              description: product.code,
              cells: {
                code: product.code,
                name: product.name,
                category: product.categoryName,
                price: `$${product.price.toFixed(2)}`,
                available: String(available),
                reserved: String(reserved),
              },
              stock: lookupProduct.stock,
              data: lookupProduct.data,
            };
          }),
        total: page.totalElements,
      })),
    );
  }

  private onProductsPicked(items: readonly LookupItem[]): void {
    const selections = items
      .map((item) => item.data as ProductPickerItem | undefined)
      .filter((product): product is ProductPickerItem => !!product)
      .map((product) => ({
        product,
        quantity: product.quantity ?? 1,
        unitPrice: product.price,
        allocations: product.allocations ?? [],
      }));
    this.onProductsAdded(selections);
  }

  private toLookupProduct(product: ProductPickerItem): {
    data: ProductPickerItem;
    stock: LookupStockControl;
  } {
    const single = this.singleWarehouse();
    const initial = product.quantity ?? 1;

    if (!single) {
      const control: LookupStockControl = {
        mode: 'button',
        labelKey: 'shared.quantity',
        value: initial,
        actionLabelKey: 'shared.modifyStock',
        action: () => this.openLookupStock(product),
      };
      this.lookupStockControls.set(product.id, control);
      this.applyLookupTotal(product, initial);

      return { data: product, stock: control };
    }

    const stockEntry = product.stockItems.find((entry) => entry.warehouseId === single.id);
    const applyAllocation = (value: number): void => {
      const allocated = Math.max(0, value);
      product.quantity = allocated;
      product.allocations =
        allocated > 0
          ? [
              {
                warehouseId: single.id,
                warehouseCode: single.code || stockEntry?.warehouseCode || '',
                warehouseName: single.name || stockEntry?.warehouseName || '',
                available: stockEntry?.available ?? 999999,
                allocated,
              },
            ]
          : [];
    };
    applyAllocation(initial);

    return {
      data: product,
      stock: {
        mode: 'inline',
        labelKey: 'shared.quantity',
        value: initial,
        max: 999999,
        change: applyAllocation,
      },
    };
  }

  private applyLookupTotal(product: ProductPickerItem, total: number): void {
    let remaining = Math.max(0, total);
    const allocations: ProductPickerAllocation[] = [];
    for (const stock of product.stockItems) {
      if (remaining <= 0) break;
      const allocated = Math.min(remaining, stock.available);
      if (allocated <= 0) continue;
      allocations.push({
        warehouseId: stock.warehouseId,
        warehouseCode: stock.warehouseCode,
        warehouseName: stock.warehouseName,
        available: stock.available,
        allocated,
      });
      remaining -= allocated;
    }
    product.allocations = allocations;
    product.quantity = allocations.reduce((sum, allocation) => sum + allocation.allocated, 0);
  }

  private openLookupStock(product: ProductPickerItem): Promise<void> {
    this.lookupStockProduct = product;
    this.lookupStockEntries.set(this.lookupStockEntriesFor(product));
    this.lookupStockVisible.set(true);
    return new Promise<void>((resolve) => {
      this.lookupStockResolve = resolve;
    });
  }

  private lookupStockEntriesFor(product: ProductPickerItem): WarehouseStockEntry[] {
    const allocatedByWarehouse = new Map(
      (product.allocations ?? []).map((allocation) => [
        allocation.warehouseId,
        allocation.allocated,
      ]),
    );
    return product.stockItems.map((stock) => ({
      ...stock,
      allocated: allocatedByWarehouse.get(stock.warehouseId) ?? 0,
    }));
  }

  onLookupStockSaved(entries: WarehouseStockEntry[]): void {
    const product = this.lookupStockProduct;
    if (!product) return;

    const allocations: ProductPickerAllocation[] = entries
      .filter((entry) => entry.allocated > 0)
      .map((entry) => ({
        warehouseId: entry.warehouseId,
        warehouseCode: entry.warehouseCode,
        warehouseName: entry.warehouseName,
        available: entry.available,
        allocated: entry.allocated,
      }));

    product.allocations = allocations;
    product.quantity = allocations.reduce((sum, allocation) => sum + allocation.allocated, 0) || 1;
    const control = this.lookupStockControls.get(product.id);
    if (control) control.value = product.quantity;
    this.lookupStockProduct = null;
    this.lookupStockResolve?.();
    this.lookupStockResolve = null;
  }

  onProductsAdded(selections: ProductPickerSelection[]): void {
    const current = this.items();
    const merged = [...current];

    for (const selection of selections) {
      const incoming = this.toPurchaseLine(selection);
      const existingIndex = merged.findIndex((i) => i.productId === incoming.productId);
      if (existingIndex >= 0) {
        merged[existingIndex] = { ...merged[existingIndex] };
      } else {
        merged.push(incoming);
      }
    }

    this.itemsChange.emit(merged);
  }

  private toPurchaseLine(selection: ProductPickerSelection): PurchaseLineFormData {
    return {
      productId: selection.product.id,
      productCode: selection.product.code,
      productName: selection.product.name,
      quantity: selection.quantity,
      unitCost: selection.unitPrice,
      stock: selection.product.stockItems,
      warehouseAllocations: selection.allocations,
    };
  }

  private toPickerItem(product: PurchaseProduct): ProductPickerItem {
    return {
      id: product.id,
      code: product.code,
      name: product.name,
      categoryName: product.categoryName,
      active: product.active,
      price: product.purchasePrice,
      totalStock: product.stock,
      stockItems: product.stockItems,
    };
  }

  removeItem(index: number): void {
    const updated = this.items().filter((_, i) => i !== index);
    this.itemsChange.emit(updated);
  }

  allocationEntriesFor(item: PurchaseLineFormData): () => WarehouseStockEntry[] {
    return () => {
      const existingMap = new Map(
        item.warehouseAllocations.map((allocation) => [
          allocation.warehouseId,
          allocation.allocated,
        ]),
      );

      return item.stock.length > 0
        ? item.stock.map((stock) => ({
            warehouseId: stock.warehouseId,
            warehouseCode: stock.warehouseCode,
            warehouseName: stock.warehouseName,
            quantity: stock.quantity,
            reserved: stock.reserved,
            available: 999999,
            allocated: existingMap.get(stock.warehouseId) ?? 0,
          }))
        : item.warehouseAllocations.map((allocation) => ({
            warehouseId: allocation.warehouseId,
            warehouseCode: allocation.warehouseCode,
            warehouseName: allocation.warehouseName,
            quantity: allocation.available,
            reserved: 0,
            available: 999999,
            allocated: allocation.allocated,
          }));
    };
  }

  onAllocationSaved(itemIdx: number, entries: WarehouseStockEntry[]): void {
    if (itemIdx < 0 || itemIdx >= this.items().length) return;

    const allocations: WarehouseAllocation[] = entries
      .filter((entry) => entry.allocated > 0)
      .map((entry) => ({
        warehouseId: entry.warehouseId,
        warehouseCode: entry.warehouseCode,
        warehouseName: entry.warehouseName,
        available: entry.available,
        allocated: entry.allocated,
      }));

    const quantity = allocations.reduce((sum, allocation) => sum + allocation.allocated, 0);

    const updated = this.items().map((item, i) => {
      if (i !== itemIdx) return item;
      return { ...item, quantity, warehouseAllocations: allocations };
    });

    this.itemsChange.emit(updated);
  }

  resolveProductName(productId: string): string {
    const item = this.items().find((i) => i.productId === productId);
    if (item?.productCode && item?.productName) return `${item.productCode} — ${item.productName}`;
    const product = this.products().find((p) => p.id === productId);
    return product ? `${product.code} — ${product.name}` : productId;
  }

  warehouseForItem(item: PurchaseLineFormData): SingleWarehouseContext | null {
    const warehouse = this.singleWarehouse();
    if (!warehouse) return null;
    return item.warehouseAllocations.length <= 1 ? warehouse : null;
  }
}
