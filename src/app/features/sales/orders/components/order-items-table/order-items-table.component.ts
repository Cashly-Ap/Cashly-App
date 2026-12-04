import { LocalizedCurrencyPipe, LocalizedNumberPipe } from '@core/i18n/localized-format.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { StockQuantityPipe } from '@core/i18n/stock-quantity.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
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
import { SelectModule } from 'primeng/select';
import { EmptyStateComponent } from '@shared/components/ui/empty-state/empty-state.component';
import { OrderItemFormData } from '@features/sales/orders/models/interfaces/order-form-data.interface';
import { ProductList } from '@features/catalog/products/models/interfaces/product-list.interface';
import { OrderApiService } from '@features/sales/orders/services/api/order-api.service';
import { OrderProduct } from '@features/sales/orders/models/interfaces/order-product.interface';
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
import { bulkStockIssueFor, requiredStockFor } from '@shared/utils/bulk-stock';
import { CompanyUnitsService } from '@core/units/company-units.service';
import {
  baseQuantityForLot,
  clampQuantityToStock,
  lotFactor,
  lotTypeLabel,
  maxQuantityForStock,
  unitsPerLotValue,
} from '@core/units/lot.models';
import { normalizeQuantity, quantityInputFor } from '@core/units/quantity-input';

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
    width: '8rem',
    alignRight: true,
    unit: true,
  },
  {
    key: 'reserved',
    label: 'shared.reservedStock',
    width: '8rem',
    alignRight: true,
    unit: true,
  },
];

@Component({
  selector: 'app-order-items-table',
  standalone: true,
  imports: [
    TranslatePipe,
    LocalizedNumberPipe,
    StockQuantityPipe,
    LocalizedCurrencyPipe,
    FormsModule,
    ButtonModule,
    TooltipModule,
    SelectModule,
    EmptyStateComponent,
    StockAllocationButtonComponent,
    WarehouseStockDialogComponent,
  ],
  templateUrl: './order-items-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderItemsTableComponent implements OnInit {
  private readonly orderApi = inject(OrderApiService);
  private readonly selection = inject(RecordSelectionService);
  private readonly units = inject(CompanyUnitsService);

  readonly context = input<'order' | 'invoice' | 'quote'>('order');
  readonly items = input<OrderItemFormData[]>([]);
  readonly products = input<ProductList[]>([]);
  readonly customerId = input<string | null>(null);
  readonly customerIds = input<string[]>([]);
  readonly readonly = input<boolean>(false);
  readonly stockMultiplier = input<number>(1);
  readonly singleWarehouse = input<SingleWarehouseContext | null>(null);
  readonly itemsChange = output<OrderItemFormData[]>();

  readonly lookupStockVisible = signal(false);
  readonly lookupStockEntries = signal<WarehouseStockEntry[]>([]);
  private lookupStockProduct: ProductPickerItem | null = null;
  private lookupStockResolve: (() => void) | null = null;
  private readonly lookupStockControls = new Map<string, LookupStockControl>();

  ngOnInit(): void {
    this.units.load().subscribe({ error: () => undefined });
  }

  readonly excludedProductIds = computed(() => new Set(this.items().map((i) => i.productId)));

  readonly loadProducts = (filters: ProductPickerFilters): Observable<ProductPickerPage> =>
    this.orderApi
      .getProductsForOrder({
        customerId: this.customerId() ?? '',
        customerIds: this.customerIds(),
        search: filters.search,
        categoryId: filters.categoryId,
        composite: filters.composite,
        withStock: filters.withStock,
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
    this.items().reduce((sum, i) => sum + i.quantity * i.unitPrice, 0),
  );

  readonly titleLabel = computed(() => {
    if (this.context() === 'quote') return 'sales.quotes.quoteLines';
    if (this.context() === 'invoice') return 'sales.orders.invoiceLines';
    return 'sales.orders.orderLines';
  });
  readonly totalLabel = computed(() => {
    if (this.context() === 'quote') return 'sales.quotes.quoteTotal';
    if (this.context() === 'invoice') return 'sales.orders.invoiceTotal';
    return 'sales.orders.orderTotal';
  });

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
            const sellByLotCapable = product.sellByLot === true && !!product.lotType;
            const lookupProduct = this.toLookupProduct(product);
            const available = product.stockItems.reduce((sum, item) => sum + item.available, 0);
            const reserved = product.stockItems.reduce((sum, item) => sum + item.reserved, 0);
            const cells: Record<string, string> = {
              code: product.code,
              name: product.name,
              category: product.categoryName,
              price: `$${product.price.toFixed(2)}`,
              available: String(available),
              reserved: String(reserved),
              saleMode: sellByLotCapable
                ? `${lotTypeLabel(product.lotType)} (${product.unitsPerLot ?? 0} u)`
                : this.units.displayLabel(product.baseUnit) || 'Unidad',
            };
            return {
              id: product.id,
              label: product.name,
              description: product.code,
              cells,
              stock: lookupProduct.stock,
              unit: product.baseUnit,
              lot: sellByLotCapable
                ? {
                    sellByLot: false,
                    label: lotTypeLabel(product.lotType),
                    change: (sellByLot: boolean) => {
                      product.sellByLot = sellByLot;
                      const basePrice = product.basePrice ?? product.price;
                      product.basePrice = basePrice;
                      product.price = sellByLot
                        ? basePrice * unitsPerLotValue(product.unitsPerLot)
                        : basePrice;
                      cells['price'] = `$${product.price.toFixed(2)}`;
                    },
                  }
                : undefined,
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
    const multiplier = Math.max(this.stockMultiplier(), 1);
    const unlimited = this.context() === 'quote';
    const initial = product.quantity ?? 1;
    const allowsDecimals = this.units.allowsDecimals(product.baseUnit);
    const input = quantityInputFor(allowsDecimals);

    if (!single) {
      const control: LookupStockControl = {
        mode: 'button',
        labelKey: 'shared.quantity',
        value: initial,
        min: input.min,
        step: input.step,
        maxFractionDigits: input.maxFractionDigits,
        actionLabelKey: 'shared.modifyStock',
        action: () => this.openLookupStock(product),
      };
      this.lookupStockControls.set(product.id, control);
      product.sellByLot = false;
      this.applyLookupTotal(product, initial, multiplier);

      return { data: product, stock: control };
    }

    const stockEntry = product.stockItems.find((entry) => entry.warehouseId === single.id);
    const available = stockEntry?.available ?? 0;
    const unitsPerLot = unitsPerLotValue(product.unitsPerLot);
    const sellByLotCapable = product.sellByLot === true && !!product.lotType;
    let lotMode = false;
    const applyAllocation = (value: number): void => {
      const allocated = clampQuantityToStock(value, {
        available,
        sellByLot: lotMode,
        unitsPerLot,
        allowsDecimals,
        multiplier,
        unlimited,
      });
      product.quantity = allocated;
      product.sellByLot = lotMode;
      product.allocations =
        allocated > 0
          ? [
              {
                warehouseId: single.id,
                warehouseCode: single.code || stockEntry?.warehouseCode || '',
                warehouseName: single.name || stockEntry?.warehouseName || '',
                available,
                allocated,
              },
            ]
          : [];
    };
    applyAllocation(initial);

    const control: LookupStockControl = {
      mode: 'inline',
      labelKey: 'shared.quantity',
      value: initial,
      min: input.min,
      max: maxQuantityForStock({
        available,
        allowsDecimals,
        multiplier,
        unlimited,
      }),
      step: input.step,
      maxFractionDigits: input.maxFractionDigits,
      change: applyAllocation,
    };
    if (sellByLotCapable && product.lotType) {
      control.lot = {
        sellByLot: false,
        label: lotTypeLabel(product.lotType),
        change: (sellByLot: boolean) => {
          lotMode = sellByLot;
          product.sellByLot = sellByLot;
          control.max = maxQuantityForStock({
            available,
            sellByLot,
            unitsPerLot,
            allowsDecimals,
            multiplier,
            unlimited,
          });
          control.step = sellByLot ? 1 : input.step;
          control.maxFractionDigits = sellByLot ? 0 : input.maxFractionDigits;
          const next = clampQuantityToStock(1, {
            available,
            sellByLot,
            unitsPerLot,
            allowsDecimals,
            multiplier,
            unlimited,
          });
          control.value = next;
          applyAllocation(next);
        },
      };
    }

    return { data: product, stock: control };
  }

  private applyLookupTotal(product: ProductPickerItem, total: number, multiplier: number): void {
    let remaining = Math.max(0, total);
    const allocations: ProductPickerAllocation[] = [];
    const allowsDecimals = this.units.allowsDecimals(product.baseUnit);
    for (const stock of product.stockItems) {
      if (remaining <= 0) break;
      const allocated = normalizeQuantity(
        Math.min(remaining, stock.available / multiplier),
        allowsDecimals,
      );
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
    product.quantity =
      normalizeQuantity(
        allocations.reduce((sum, allocation) => sum + allocation.allocated, 0),
        this.units.allowsDecimals(product.baseUnit),
      ) || 1;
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
      const incoming = this.toOrderItem(selection);
      const existingIndex = merged.findIndex((i) => i.productId === incoming.productId);
      if (existingIndex >= 0) {
        merged[existingIndex] = { ...merged[existingIndex] };
      } else {
        merged.push(incoming);
      }
    }

    this.itemsChange.emit(merged);
  }

  private toOrderItem(selection: ProductPickerSelection): OrderItemFormData {
    return {
      productId: selection.product.id,
      productCode: selection.product.code,
      productName: selection.product.name,
      quantity: selection.quantity,
      unitPrice: selection.unitPrice,
      stock: selection.product.stockItems,
      warehouseAllocations: selection.allocations,
      baseUnit: selection.product.baseUnit,
      sellByLot: selection.product.sellByLot ?? false,
      lotType: selection.product.lotType,
      unitsPerLot: selection.product.unitsPerLot,
    };
  }

  private toPickerItem(product: OrderProduct): ProductPickerItem {
    return {
      id: product.id,
      code: product.code,
      name: product.name,
      categoryName: product.categoryName,
      active: product.active,
      composite: product.composite,
      baseUnit: product.baseUnit,
      sellByLot: product.sellByLot,
      lotType: product.lotType,
      unitsPerLot: product.unitsPerLot,
      price: product.customerPrice,
      basePrice: product.customerPrice,
      totalStock: product.totalStock,
      stockItems: product.stock,
    };
  }

  removeItem(index: number): void {
    const updated = this.items().filter((_, i) => i !== index);
    this.itemsChange.emit(updated);
  }

  allowsDecimalsFor(item: OrderItemFormData): boolean {
    return this.units.allowsDecimals(item.baseUnit);
  }

  canSellByLot(item: OrderItemFormData): boolean {
    return (
      (item.baseUnit === 'UNIT' || item.sellByLot === true) &&
      !!item.lotType &&
      (item.unitsPerLot ?? 0) > 0
    );
  }

  lotTypeLabel(item: OrderItemFormData): string {
    return item.lotType ? lotTypeLabel(item.lotType) : '';
  }

  baseQuantity(item: OrderItemFormData): number {
    return baseQuantityForLot(item.quantity, item.sellByLot, item.unitsPerLot);
  }

  availableLots(item: OrderItemFormData): number {
    const multiplier = Math.max(this.stockMultiplier(), 1);
    return Math.floor(
      this.getItemTotalAvailable(item) / multiplier / lotFactor(item.sellByLot, item.unitsPerLot),
    );
  }

  onLotModeChange(item: OrderItemFormData, sellByLot: boolean): void {
    if ((item.sellByLot ?? false) === sellByLot) return;

    const unitsPerLot = unitsPerLotValue(item.unitsPerLot);
    const allowsDecimals = this.allowsDecimalsFor(item);
    const multiplier = Math.max(this.stockMultiplier(), 1);
    const unlimited = this.context() === 'quote';
    const available = this.getItemTotalAvailable(item);
    const limit = {
      sellByLot,
      unitsPerLot: item.unitsPerLot,
      allowsDecimals,
      multiplier,
      unlimited,
    };
    const initial = 1;

    let remaining = initial;
    const allocations = item.warehouseAllocations.map((allocation) => {
      const availableInWarehouse = allocation.available > 0 ? allocation.available : available;
      const availableForAllocation = maxQuantityForStock({
        ...limit,
        available: availableInWarehouse,
      });
      const allocated =
        remaining <= 0
          ? 0
          : normalizeQuantity(
              Math.min(remaining, Math.max(1, availableForAllocation)),
              allowsDecimals,
            );
      remaining -= allocated;
      return {
        ...allocation,
        available: availableInWarehouse,
        allocated,
      };
    });
    const quantity = normalizeQuantity(
      allocations.length > 0
        ? Math.max(
            1,
            allocations.reduce((sum, allocation) => sum + allocation.allocated, 0),
          )
        : initial,
      allowsDecimals,
    );
    const unitPrice = sellByLot ? item.unitPrice * unitsPerLot : item.unitPrice / unitsPerLot;

    const updated = this.items().map((entry) =>
      entry === item
        ? { ...entry, sellByLot, quantity, unitPrice, warehouseAllocations: allocations }
        : entry,
    );
    this.itemsChange.emit(updated);
  }

  lotModeOptions(item: OrderItemFormData): { value: boolean; label: string }[] {
    return [
      { value: false, label: 'Unidad' },
      { value: true, label: this.lotTypeLabel(item) },
    ];
  }

  unitLabelOf(item: OrderItemFormData): string {
    return this.units.displayLabel(item.baseUnit) || '—';
  }

  unitSymbolOf(item: OrderItemFormData): string {
    return this.units.symbol(item.baseUnit) || '';
  }

  allocationEntriesFor(item: OrderItemFormData): () => WarehouseStockEntry[] {
    return () => {
      const factor = lotFactor(item.sellByLot, item.unitsPerLot);
      const allowsDecimals = this.units.allowsDecimals(item.baseUnit);
      const allocate = (value: number): number => {
        const amount = value / factor;
        return allowsDecimals ? Number(amount.toFixed(3)) : Math.floor(amount + 0.000001);
      };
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
            quantity: allocate(stock.quantity),
            reserved: allocate(stock.reserved),
            available: allocate(stock.available),
            allocated: existingMap.get(stock.warehouseId) ?? 0,
            allowsDecimals,
          }))
        : item.warehouseAllocations.map((allocation) => ({
            warehouseId: allocation.warehouseId,
            warehouseCode: allocation.warehouseCode,
            warehouseName: allocation.warehouseName,
            quantity: allocate(allocation.available),
            reserved: 0,
            available: allocate(allocation.available),
            allocated: allocation.allocated,
            allowsDecimals,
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

    const quantity = normalizeQuantity(
      allocations.reduce((sum, allocation) => sum + allocation.allocated, 0),
      this.units.allowsDecimals(this.items()[itemIdx]?.baseUnit),
    );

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

  resolveProductStock(productId: string): number | null {
    const item = this.items().find((i) => i.productId === productId);
    if (item?.stock) return item.stock.reduce((sum, s) => sum + s.quantity, 0);
    const product = this.products().find((p) => p.id === productId);
    return product?.stockTotal ?? null;
  }

  getItemTotalReserved(item: OrderItemFormData): number {
    return (item.stock ?? []).reduce((sum, s) => sum + (s.reserved ?? 0), 0);
  }

  getItemTotalAvailable(item: OrderItemFormData): number {
    const stock = item.stock ?? [];
    if (stock.length > 0) {
      return stock.reduce((sum, entry) => sum + (entry.available ?? 0), 0);
    }
    return (item.warehouseAllocations ?? []).reduce(
      (sum, allocation) => sum + (allocation.available ?? 0),
      0,
    );
  }

  isItemOverAllocated(item: OrderItemFormData): boolean {
    if (this.context() === 'quote') return false;
    if (this.stockMultiplier() > 1) {
      return bulkStockIssueFor(item, this.stockMultiplier()) !== null;
    }
    const requiredBase = baseQuantityForLot(item.quantity, item.sellByLot, item.unitsPerLot);
    return requiredBase - this.getItemTotalAvailable(item) > 0.000001;
  }

  getItemRequiredStock(item: OrderItemFormData): number {
    const requiredBase = baseQuantityForLot(item.quantity, item.sellByLot, item.unitsPerLot);
    return requiredStockFor(requiredBase, this.stockMultiplier());
  }

  warehouseForItem(item: OrderItemFormData): SingleWarehouseContext | null {
    const warehouse = this.singleWarehouse();
    if (!warehouse) return null;
    return item.warehouseAllocations.length <= 1 ? warehouse : null;
  }
}
