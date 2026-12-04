import { LocalizedNumberPipe } from '@core/i18n/localized-format.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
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
import { CompanyUnitsService } from '@core/units/company-units.service';
import { normalizeQuantity, quantityInputFor } from '@core/units/quantity-input';
import {
  baseQuantityForLot,
  clampQuantityToStock,
  lotFactor,
  lotTypeLabel,
  maxQuantityForStock,
  unitsPerLotValue,
} from '@core/units/lot.models';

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
  selector: 'app-purchase-items-table',
  standalone: true,
  imports: [
    TranslatePipe,
    LocalizedNumberPipe,
    FormsModule,
    ButtonModule,
    TooltipModule,
    SelectModule,
    EmptyStateComponent,
    StockAllocationButtonComponent,
    WarehouseStockDialogComponent,
  ],
  templateUrl: './purchase-items-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseItemsTableComponent implements OnInit {
  private readonly purchaseApi = inject(PurchaseApiService);
  private readonly selection = inject(RecordSelectionService);
  private readonly units = inject(CompanyUnitsService);

  ngOnInit(): void {
    this.units.load().subscribe({ error: () => undefined });
  }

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
      this.applyLookupTotal(product, initial);

      return { data: product, stock: control };
    }

    const stockEntry = product.stockItems.find((entry) => entry.warehouseId === single.id);
    const unitsPerLot = unitsPerLotValue(product.unitsPerLot);
    const sellByLotCapable = product.sellByLot === true && !!product.lotType;
    let lotMode = false;
    const applyAllocation = (value: number): void => {
      const allocated = clampQuantityToStock(value, {
        available: stockEntry?.available ?? 0,
        sellByLot: lotMode,
        unitsPerLot,
        allowsDecimals,
        unlimited: true,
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
                available: stockEntry?.available ?? 999999,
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
      max: 999999,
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
            available: stockEntry?.available ?? 0,
            sellByLot,
            unitsPerLot,
            allowsDecimals,
            unlimited: true,
          });
          control.step = sellByLot ? 1 : input.step;
          control.maxFractionDigits = sellByLot ? 0 : input.maxFractionDigits;
          control.value = 1;
          applyAllocation(1);
        },
      };
    }

    return { data: product, stock: control };
  }

  private applyLookupTotal(product: ProductPickerItem, total: number): void {
    let remaining = Math.max(0, total);
    const allocations: ProductPickerAllocation[] = [];
    const allowsDecimals = this.units.allowsDecimals(product.baseUnit);
    for (const stock of product.stockItems) {
      if (remaining <= 0) break;
      const allocated = normalizeQuantity(Math.min(remaining, stock.available), allowsDecimals);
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
      baseUnit: selection.product.baseUnit,
      sellByLot: selection.product.sellByLot ?? false,
      lotType: selection.product.lotType,
      unitsPerLot: selection.product.unitsPerLot,
    };
  }

  private toPickerItem(product: PurchaseProduct): ProductPickerItem {
    return {
      id: product.id,
      code: product.code,
      name: product.name,
      categoryName: product.categoryName,
      active: product.active,
      baseUnit: product.baseUnit,
      sellByLot: product.sellByLot,
      lotType: product.lotType,
      unitsPerLot: product.unitsPerLot,
      price: product.purchasePrice,
      basePrice: product.purchasePrice,
      totalStock: product.stock,
      stockItems: product.stockItems,
    };
  }

  removeItem(index: number): void {
    const updated = this.items().filter((_, i) => i !== index);
    this.itemsChange.emit(updated);
  }

  allowsDecimalsFor(item: PurchaseLineFormData): boolean {
    return this.units.allowsDecimals(item.baseUnit);
  }

  canSellByLot(item: PurchaseLineFormData): boolean {
    return item.baseUnit === 'UNIT' && !!item.lotType && (item.unitsPerLot ?? 0) > 0;
  }

  lotModeOptions(item: PurchaseLineFormData): { value: boolean; label: string }[] {
    return [
      { value: false, label: 'Unidad' },
      { value: true, label: item.lotType ? lotTypeLabel(item.lotType) : '' },
    ];
  }

  baseQuantity(item: PurchaseLineFormData): number {
    return baseQuantityForLot(item.quantity, item.sellByLot, item.unitsPerLot);
  }

  unitLabelOf(item: PurchaseLineFormData): string {
    return this.units.displayLabel(item.baseUnit) || '—';
  }

  unitSymbolOf(item: PurchaseLineFormData): string {
    return this.units.symbol(item.baseUnit) || '';
  }

  onLotModeChange(item: PurchaseLineFormData, sellByLot: boolean): void {
    if ((item.sellByLot ?? false) === sellByLot) return;

    const unitsPerLot = unitsPerLotValue(item.unitsPerLot);
    const allowsDecimals = this.allowsDecimalsFor(item);
    let remaining = 1;
    const allocations = item.warehouseAllocations.map((allocation) => {
      const allocated = normalizeQuantity(remaining > 0 ? 1 : 0, allowsDecimals);
      remaining -= allocated;
      return { ...allocation, allocated };
    });
    const quantity = 1;
    const unitCost = sellByLot ? item.unitCost * unitsPerLot : item.unitCost / unitsPerLot;
    this.itemsChange.emit(
      this.items().map((entry) =>
        entry === item
          ? { ...entry, sellByLot, quantity, unitCost, warehouseAllocations: allocations }
          : entry,
      ),
    );
  }

  allocationEntriesFor(item: PurchaseLineFormData): () => WarehouseStockEntry[] {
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
            available: 999999,
            allocated: existingMap.get(stock.warehouseId) ?? 0,
            allowsDecimals,
          }))
        : item.warehouseAllocations.map((allocation) => ({
            warehouseId: allocation.warehouseId,
            warehouseCode: allocation.warehouseCode,
            warehouseName: allocation.warehouseName,
            quantity: allocate(allocation.available),
            reserved: 0,
            available: 999999,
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

  warehouseForItem(item: PurchaseLineFormData): SingleWarehouseContext | null {
    const warehouse = this.singleWarehouse();
    if (!warehouse) return null;
    return item.warehouseAllocations.length <= 1 ? warehouse : null;
  }
}
