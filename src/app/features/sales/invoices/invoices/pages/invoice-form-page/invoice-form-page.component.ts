import { LanguageService } from '@core/i18n/language.service';
import { TranslationService } from '@core/i18n/translation.service';
import { requiredFieldsMessage } from '@core/forms/utils/required-fields';
import { deepEqual } from '@shared/utils/value-comparison';
import { TranslateOptionsPipe } from '@core/i18n/translate-options.pipe';
import { LocalizedCurrencyPipe, LocalizedDatePipe } from '@core/i18n/localized-format.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { NavigationHistoryService } from '@core/navigation/navigation-history.service';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { FormContainerComponent } from '@core/forms/components/cards/form-container/form-container.component';
import { FormHeaderComponent } from '@core/forms/components/headers/form-header/form-header.component';

import { FormActionsComponent } from '@core/forms/components/headers/form-actions/form-actions.component';
import { PendingTabsService } from '@core/pending-tabs';
import { PENDING_TABS_CONFIG } from '@core/pending-tabs/constants';
import { InvoiceApplicationService } from '@features/sales/invoices/invoices/services/application/invoice-application.service';
import { OrderItemsTableComponent } from '@features/sales/orders/components/order-items-table/order-items-table.component';
import { OrderItemFormData } from '@features/sales/orders/models/interfaces/order-form-data.interface';
import { CustomerList } from '@features/partners/customers/models/interfaces/customer-list.interface';
import { RecordSelectionService } from '@core/layouts/services/record-selection.service';
import {
  PaymentType,
  PAYMENT_TYPE_LABELS,
} from '@features/sales/invoices/invoices/models/enums/payment-type.enum';
import { InvoiceFormData } from '@features/sales/invoices/invoices/models/interfaces/invoice-form-data.interface';
import { INVOICE_SUCCESS_MESSAGES } from '@features/sales/invoices/invoices/messages/success-messages';
import {
  INVOICE_ERROR_MESSAGES,
  invoiceErrorDetail,
} from '@features/sales/invoices/invoices/messages/error-messages';
import { ReceivablesApiService } from '@features/finance/treasury/receivables/services/api/receivables-api.service';
import { CreditStatusSummary } from '@features/finance/treasury/receivables/models/interfaces/credit-status.interface';
import { SingleWarehouseResolverService } from '@features/inventory/warehouses/services/application/single-warehouse-resolver.service';
import { SingleWarehouseContext } from '@features/inventory/warehouses/models/interfaces/single-warehouse.interface';
import { catchError, forkJoin, map, Observable, of, tap } from 'rxjs';
import {
  LookupItem,
  LookupQuery,
  LookupResult,
} from '@core/layouts/models/lookup-definition.model';
import { OrderApiService } from '@features/sales/orders/services/api/order-api.service';
import { QuoteApiService } from '@features/sales/quotes/services/api/quote-api.service';
import { OrderList } from '@features/sales/orders/models/interfaces/order-list.interface';
import { QuoteList } from '@features/sales/quotes/models/interfaces/quote-list.interface';
import {
  InvoiceSourceSelection,
  orderItemsToForm,
  orderLinesToForm,
  orderLinesToLookupRows,
  orderToLookupItem,
  quoteItemsToForm,
  quoteLinesToForm,
  quoteLinesToLookupRows,
  quoteToLookupItem,
  SOURCE_DOCUMENT_COLUMNS,
  SOURCE_LINE_COLUMNS,
} from '@features/sales/invoices/invoices/models/invoice-source-lookup.mapper';
import { InvoiceCreate } from '@features/sales/invoices/invoices/models/interfaces/invoice-create.interface';

import { PanelCardComponent } from '@shared/components/ui/panel-card/panel-card.component';
import { PickerTriggerComponent } from '@shared/components/ui/picker-trigger/picker-trigger.component';
import { DateInputComponent } from '@shared/components/ui/selection/date-input/date-input.component';
@Component({
  selector: 'app-invoice-form-page',
  standalone: true,
  imports: [
    DateInputComponent,
    PickerTriggerComponent,
    PanelCardComponent,
    TranslateOptionsPipe,
    TranslatePipe,
    LocalizedDatePipe,
    LocalizedCurrencyPipe,
    ReactiveFormsModule,
    ButtonModule,
    TextareaModule,
    SelectModule,
    InputTextModule,
    FormContainerComponent,
    FormHeaderComponent,
    FormActionsComponent,
    OrderItemsTableComponent,
  ],
  templateUrl: './invoice-form-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoiceFormPageComponent implements OnInit, OnDestroy {
  readonly locale = inject(LanguageService).locale;

  private readonly navigationHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly invoiceService = inject(InvoiceApplicationService);
  private readonly messageService = inject(MessageService);
  private readonly pendingTabsService = inject(PendingTabsService);
  private readonly receivablesApi = inject(ReceivablesApiService);
  private readonly singleWarehouseResolver = inject(SingleWarehouseResolverService);
  private readonly translations = inject(TranslationService);
  private readonly selection = inject(RecordSelectionService);
  private readonly orderApi = inject(OrderApiService);
  private readonly quoteApi = inject(QuoteApiService);
  private readonly orderFormItemsCache = new Map<string, OrderItemFormData[]>();
  private readonly quoteFormItemsCache = new Map<string, OrderItemFormData[]>();

  private autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private isSubmitted = false;
  private tabId = '';
  readonly isEditMode = signal<boolean>(false);
  readonly invoiceId = signal<string | null>(null);
  readonly invoiceNumber = signal<string | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly selectedCustomer = signal<CustomerList | null>(null);
  readonly selectedCustomerLabel = signal<{ alias: string; legalName: string } | null>(null);
  readonly bulkMode = signal(false);
  readonly bulkCreationStarted = signal(false);
  readonly selectedCustomers = signal<CustomerList[]>([]);
  readonly sourceOrderIds = signal<string[]>([]);
  readonly sourceQuoteIds = signal<string[]>([]);
  readonly selectedCustomerId = computed(() => this.selectedCustomer()?.id ?? null);
  readonly selectedCustomerIds = computed(() =>
    this.selectedCustomers().map((customer) => customer.id),
  );
  readonly singleWarehouse = signal<SingleWarehouseContext | null>(null);
  readonly submitTooltip = signal('');

  readonly creditStatus = signal<CreditStatusSummary | null>(null);
  readonly creditStatusByCustomer = signal<Record<string, CreditStatusSummary>>({});
  readonly customerCreditDays = signal<number | null>(null);
  readonly creditDaysByCustomer = signal<Record<string, number>>({});
  readonly dueDate = signal<Date | null>(null);
  readonly dueDatesByCustomer = signal<Record<string, Date>>({});
  readonly isCreditPayment = signal(false);

  readonly creditInfo = computed(() => {
    const s = this.creditStatus();
    if (!s) return null;
    return {
      creditLimit: s.creditLimit,
      customerBalance: s.customerBalance,
      availableCredit: s.availableCredit,
    };
  });

  readonly creditWarningMessage = computed(() => {
    const status = this.creditStatus();
    const total = this.total();
    if (!status || !this.isCreditPayment() || total <= 0) return null;
    if (status.availableCredit >= total) return null;
    return this.buildCreditWarning(status, total);
  });

  creditWarningForCustomer(customerId: string) {
    const total = this.total();
    if (!this.isCreditPayment() || total <= 0) return null;
    const status = this.creditStatusByCustomer()[customerId];
    if (!status || status.availableCredit >= total) {
      return null;
    }
    return this.buildCreditWarning(status, total);
  }

  private buildCreditWarning(status: CreditStatusSummary, total: number) {
    return {
      hasOverdue: status.hasOverdue,
      canCreateCreditInvoice: status.canCreateCreditInvoice,
      creditLimit: status.creditLimit,
      availableCredit: status.availableCredit,
      invoiceTotal: total,
      message: this.buildCreditWarningMessage(status, total),
    };
  }

  private buildCreditWarningMessage(status: CreditStatusSummary, total: number): string {
    if (total <= status.availableCredit) return '';
    const deficit = total - status.availableCredit;
    return this.translations.t('finance.billing.invoices.theTotalExceedsTheAvailableCreditBy', {
      deficit: deficit.toLocaleString(),
    });
  }

  private readonly FIELD_LABELS: Record<string, string> = {
    customerId: 'shared.fields.customer',
    paymentType: 'shared.fields.paymentType',
  };

  readonly paymentTypeOptions = computed(() =>
    Object.values(PaymentType).map((pt) => ({
      label: PAYMENT_TYPE_LABELS[pt],
      value: pt,
    })),
  );

  readonly hasCreditEnabled = computed(() => {
    if (this.bulkMode()) {
      return this.selectedCustomers().some((customer) => customer.paymentType === 'CREDIT');
    }
    const customer = this.selectedCustomer();
    if (customer?.paymentType) return customer.paymentType === 'CREDIT';
    return (this.creditStatus()?.creditLimit ?? 0) > 0;
  });

  readonly items = signal<OrderItemFormData[]>([]);
  private readonly initialItemsSnapshot = signal<unknown>(null);

  readonly hasExternalChanges = computed(() => {
    const baseline = this.initialItemsSnapshot();
    return baseline !== null && !deepEqual(this.itemsSnapshot(this.items()), baseline);
  });

  readonly total = computed(() =>
    this.items().reduce((sum, i) => sum + i.quantity * i.unitPrice, 0),
  );

  readonly form = this.fb.group({
    customerId: ['', [Validators.required]],
    paymentType: [PaymentType.CASH, [Validators.required]],
    notes: [''],
    issueDate: [new Date(), [Validators.required]],
  });

  ngOnInit(): void {
    this.form.statusChanges.subscribe(() => this.updateSubmitTooltip());
    this.updateSubmitTooltip();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEditMode.set(true);
      this.invoiceId.set(id);
      this.tabId = `invoices-edit-${id}`;
      this.loadInvoice(id);
    } else {
      const queryTabId = this.route.snapshot.queryParamMap.get('tabId');
      this.tabId = queryTabId || `invoices-create-${Date.now()}`;
      this.restoreFromPendingTab();
    }
    this.form.controls.notes.valueChanges.subscribe(() => this.scheduleAutoSave());
    this.form.controls.issueDate.valueChanges.subscribe(() => {
      this.recalculateDueDate();
      this.recalculateAllCustomerDueDates();
      this.scheduleAutoSave();
    });
    this.form.controls.paymentType.valueChanges.subscribe((paymentType) => {
      this.isCreditPayment.set(paymentType === PaymentType.CREDIT);
      this.recalculateDueDate();
      this.recalculateAllCustomerDueDates();
    });
  }

  ngOnDestroy(): void {
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
    if (this.form.dirty && !this.isSubmitted) this.savePendingTab();
  }

  private scheduleAutoSave(): void {
    if (this.isSubmitted) return;
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = setTimeout(() => this.savePendingTab(), PENDING_TABS_CONFIG.DEBOUNCE_TIME);
  }

  private savePendingTab(): void {
    const label = this.selectedCustomerLabel();
    const formData: InvoiceFormData = {
      customerId: this.form.value.customerId ?? '',
      customerAlias: label?.alias ?? '',
      customerLegalName: label?.legalName ?? '',
      paymentType: this.form.value.paymentType ?? PaymentType.CASH,
      creditDays: this.customerCreditDays() ?? 0,
      notes: this.form.value.notes ?? '',
      issueDate: this.toIsoDate(this.form.value.issueDate),
      items: this.items(),
      orderIds: this.sourceOrderIds(),
      quoteIds: this.sourceQuoteIds(),
    };
    const title = this.invoiceNumber()
      ? `Editar Factura ${this.invoiceNumber()}`
      : this.isEditMode()
        ? 'Editar Factura'
        : 'Nueva Factura';
    const route = this.isEditMode()
      ? `/facturas/${this.invoiceId()}/edit`
      : `/facturas/new?tabId=${this.tabId}`;
    this.pendingTabsService.save(
      this.tabId,
      title,
      route,
      formData,
      this.isEditMode() ? 'edit' : 'create',
      'invoices',
    );
  }

  private restoreFromPendingTab(): void {
    const tab = this.pendingTabsService.get<InvoiceFormData>(this.tabId);
    if (!tab) return;
    this.form.patchValue({
      customerId: tab.formData.customerId,
      notes: tab.formData.notes,
      paymentType: tab.formData.paymentType ?? PaymentType.CASH,
      issueDate: tab.formData.issueDate ? this.fromIsoDate(tab.formData.issueDate) : new Date(),
    });
    this.items.set(tab.formData.items);
    this.updateSubmitTooltip();
    this.sourceOrderIds.set(tab.formData.orderIds ?? []);
    this.sourceQuoteIds.set(tab.formData.quoteIds ?? []);
    this.isCreditPayment.set((tab.formData.paymentType ?? PaymentType.CASH) === PaymentType.CREDIT);
    if (tab.formData.customerId) {
      this.selectedCustomer.set({ id: tab.formData.customerId } as CustomerList);
      this.selectedCustomerLabel.set({
        alias: tab.formData.customerAlias,
        legalName: tab.formData.customerLegalName,
      });
      if (tab.formData.creditDays !== undefined) {
        this.customerCreditDays.set(tab.formData.creditDays);
        this.creditDaysByCustomer.update((current) => ({
          ...current,
          [tab.formData.customerId]: tab.formData.creditDays ?? 0,
        }));
        this.setCustomerDueDate(tab.formData.customerId, tab.formData.creditDays);
        this.recalculateDueDate();
      }
      this.loadCreditStatus(tab.formData.customerId);
      this.resolveSingleWarehouse(tab.formData.customerId);
    }
  }

  private markAsSubmitted(): void {
    this.isSubmitted = true;
    this.pendingTabsService.remove(this.tabId);
  }

  private updateSubmitTooltip(): void {
    const invalid = Object.entries(this.FIELD_LABELS)
      .filter(([key]) => this.form.get(key)?.invalid)
      .map(([, label]) => label);
    if (this.items().length === 0) invalid.push('shared.fields.product');
    this.submitTooltip.set(requiredFieldsMessage(this.translations, invalid));
  }

  private loadInvoice(id: string): void {
    this.invoiceService.loadById(id).subscribe({
      next: (invoice) => {
        this.invoiceNumber.set(invoice.invoiceNumber ?? null);
        this.form.patchValue({
          notes: invoice.notes ?? '',
          paymentType: invoice.paymentType,
          issueDate: invoice.issueDate ? this.fromIsoDate(invoice.issueDate) : new Date(),
        });
        this.isCreditPayment.set(invoice.paymentType === PaymentType.CREDIT);
        this.selectedCustomerLabel.set({
          alias: invoice.customerName,
          legalName: invoice.customerName,
        });
        this.form.patchValue({ customerId: invoice.customerId });
        this.selectedCustomer.set({ id: invoice.customerId } as CustomerList);
        this.dueDate.set(invoice.dueDate ? this.fromIsoDate(invoice.dueDate) : null);
        this.loadCreditStatus(invoice.customerId);
        this.resolveSingleWarehouse(invoice.customerId);
        const loadedItems: OrderItemFormData[] = invoice.lines.map((item) => ({
          productId: item.productId,
          productCode: item.productCode,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          stock: (item.warehouseStocks ?? []).map((s) => ({
            warehouseId: s.warehouseId,
            warehouseCode: s.warehouseCode,
            warehouseName: s.warehouseName,
            quantity: s.quantity,
            reserved: s.reserved,
            available: s.available,
          })),
          warehouseAllocations: item.warehouseAllocations.map((a) => ({
            warehouseId: a.warehouseId,
            warehouseCode: a.warehouseCode,
            warehouseName: a.warehouseName,
            available: a.available,
            allocated: a.allocated,
          })),
        }));
        this.items.set(loadedItems);
        this.initialItemsSnapshot.set(this.itemsSnapshot(loadedItems));
      },
      error: () => {
        this.messageService.add(INVOICE_ERROR_MESSAGES.load);
        this.router.navigate(['/sales/invoices']);
      },
    });
  }

  private loadCreditStatus(customerId: string): void {
    this.receivablesApi.getCreditSummary(customerId).subscribe({
      next: (status) => {
        this.creditStatus.set(status);
        this.creditStatusByCustomer.update((current) => ({ ...current, [customerId]: status }));
      },
      error: () => {
        this.creditStatus.set(null);
        this.creditStatusByCustomer.update((current) => {
          const next = { ...current };
          delete next[customerId];
          return next;
        });
      },
    });
  }

  private loadCreditStatusForBulk(customers: CustomerList[]): void {
    forkJoin(
      customers.map((customer) => this.receivablesApi.getCreditSummary(customer.id)),
    ).subscribe({
      next: (statuses) => {
        const statusByCustomer = statuses.reduce<Record<string, CreditStatusSummary>>(
          (result, status) => {
            result[status.customerId] = status;
            return result;
          },
          {},
        );
        this.creditStatusByCustomer.set(statusByCustomer);
        this.creditStatus.set(statusByCustomer[customers[0].id] ?? null);
      },
      error: () => {
        this.creditStatusByCustomer.set({});
        this.creditStatus.set(null);
      },
    });
  }

  private applyCustomerCreditDays(customerId: string, creditDays: number): void {
    this.customerCreditDays.set(creditDays);
    this.creditDaysByCustomer.update((current) => ({
      ...current,
      [customerId]: creditDays,
    }));
    this.recalculateDueDate();
    this.setCustomerDueDate(customerId, creditDays);
  }

  private applyCustomerPaymentType(paymentType: string | undefined): void {
    if (this.isEditMode()) return;
    const value = this.resolvePaymentType(paymentType);
    if (this.form.controls.paymentType.value !== value) {
      this.form.patchValue({ paymentType: value });
    }
  }

  private resolvePaymentType(paymentType: string | undefined): PaymentType {
    return paymentType === 'CREDIT' ? PaymentType.CREDIT : PaymentType.CASH;
  }

  private applyBulkCreditDays(customers: CustomerList[]): void {
    const creditDaysByCustomer = customers.reduce<Record<string, number>>((result, customer) => {
      result[customer.id] = customer.creditDays ?? 0;
      return result;
    }, {});
    this.creditDaysByCustomer.set(creditDaysByCustomer);
    this.recalculateAllCustomerDueDates();
  }

  private setCustomerDueDate(customerId: string, creditDays: number): void {
    this.dueDatesByCustomer.update((current) => ({
      ...current,
      [customerId]: this.calculateDueDate(creditDays),
    }));
  }

  private removeCustomerDueDate(customerId: string): void {
    this.dueDatesByCustomer.update((current) => {
      const next = { ...current };
      delete next[customerId];
      return next;
    });
  }

  private recalculateAllCustomerDueDates(): void {
    const creditDaysByCustomer = this.creditDaysByCustomer();
    this.dueDatesByCustomer.update(() =>
      Object.entries(creditDaysByCustomer).reduce<Record<string, Date>>(
        (result, [customerId, creditDays]) => {
          result[customerId] = this.calculateDueDate(creditDays);
          return result;
        },
        {},
      ),
    );
  }

  private calculateDueDate(creditDays: number): Date {
    const issueDate = this.form.controls.issueDate.value;
    const dueDate = issueDate instanceof Date ? new Date(issueDate) : new Date();
    dueDate.setDate(dueDate.getDate() + creditDays);
    return dueDate;
  }

  dueDateForCustomer(customerId: string): Date | null {
    return this.dueDatesByCustomer()[customerId] ?? null;
  }

  private recalculateDueDate(): void {
    const issueDate = this.form.controls.issueDate.value;
    const creditDays = this.customerCreditDays();
    if (!(issueDate instanceof Date) || Number.isNaN(issueDate.getTime()) || creditDays === null) {
      this.dueDate.set(null);
      return;
    }

    const dueDate = new Date(issueDate);
    dueDate.setDate(dueDate.getDate() + creditDays);
    this.dueDate.set(dueDate);
  }

  openPicker(): void {
    this.openCustomerSelection(false);
  }

  toggleBulkMode(): void {
    if (this.isEditMode()) return;
    this.resetInvoiceForCustomerChange();
    this.bulkMode.update((value) => !value);
    this.openCustomerSelection(this.bulkMode());
  }

  private openCustomerSelection(multiple: boolean): void {
    this.selection.open('/partners/customers', {
      title: 'shared.customer',
      multiple,
      selectedIds: multiple ? this.selectedCustomers().map((customer) => customer.id) : [],
      onConfirm: (items) => {
        const customers = items
          .map((item) => item.data)
          .filter((customer): customer is CustomerList => !!customer);
        if (multiple) this.onCustomersSelected(customers);
        else if (customers[0]) this.onCustomerSelected(customers[0]);
      },
    });
  }

  openOrdersPicker(): void {
    if (!this.selectedCustomerId() || this.bulkMode() || this.isEditMode()) return;
    this.selection.open('/sales/orders', {
      title: 'finance.billing.invoices.loadOrders',
      multiple: true,
      selectedIds: this.sourceOrderIds(),
      confirmLabel: 'finance.billing.invoices.loadSelected',
      selectedLabel: 'finance.billing.invoices.selectedDocuments',
      loader: (query) => this.loadOrderSources(query),
      columns: SOURCE_DOCUMENT_COLUMNS,
      detailColumns: SOURCE_LINE_COLUMNS,
      filterDefinitions: () => [
        { key: 'dateFrom', label: 'shared.dateFrom', kind: 'date', defaultValue: '' },
        { key: 'dateTo', label: 'shared.dateTo', kind: 'date', defaultValue: '' },
      ],
      onConfirm: (items) => this.onOrdersConfirmed(items),
    });
  }

  openQuotesPicker(): void {
    if (!this.selectedCustomerId() || this.bulkMode() || this.isEditMode()) return;
    this.selection.open('/sales/quotes', {
      title: 'finance.billing.invoices.loadQuotes',
      multiple: true,
      selectedIds: this.sourceQuoteIds(),
      confirmLabel: 'finance.billing.invoices.loadSelected',
      selectedLabel: 'finance.billing.invoices.selectedDocuments',
      loader: (query) => this.loadQuoteSources(query),
      columns: SOURCE_DOCUMENT_COLUMNS,
      detailColumns: SOURCE_LINE_COLUMNS,
      filterDefinitions: () => [
        { key: 'dateFrom', label: 'shared.dateFrom', kind: 'date', defaultValue: '' },
        { key: 'dateTo', label: 'shared.dateTo', kind: 'date', defaultValue: '' },
      ],
      onConfirm: (items) => this.onQuotesConfirmed(items),
    });
  }

  private loadOrderSources(query: LookupQuery): Observable<LookupResult> {
    const customerId = this.selectedCustomerId();
    if (!customerId) return of({ items: [], total: 0 });
    return this.orderApi
      .getAll({
        customerId,
        statuses: ['CONFIRMED'],
        dateFrom: this.textFilter(query.filters['dateFrom']),
        dateTo: this.textFilter(query.filters['dateTo']),
        search: query.search || undefined,
        includeLines: true,
        page: query.page,
        size: query.size,
        orderBy: 'createdAt',
        orderDir: 'desc',
      })
      .pipe(
        map((response) => ({
          items: response.content.map((order) =>
            orderToLookupItem(order, () => this.loadOrderDetailRows(order.id)),
          ),
          total: response.totalElements,
        })),
      );
  }

  private loadQuoteSources(query: LookupQuery): Observable<LookupResult> {
    const customerId = this.selectedCustomerId();
    if (!customerId) return of({ items: [], total: 0 });
    return this.quoteApi
      .getAll({
        customerId,
        statuses: ['CONFIRMED'],
        dateFrom: this.textFilter(query.filters['dateFrom']),
        dateTo: this.textFilter(query.filters['dateTo']),
        search: query.search || undefined,
        includeLines: true,
        page: query.page,
        size: query.size,
        orderBy: 'createdAt',
        orderDir: 'desc',
      })
      .pipe(
        map((response) => ({
          items: response.content.map((quote) =>
            quoteToLookupItem(quote, () => this.loadQuoteDetailRows(quote.id)),
          ),
          total: response.totalElements,
        })),
      );
  }

  private textFilter(value: string | readonly string[] | undefined): string | undefined {
    return typeof value === 'string' && value ? value : undefined;
  }

  private loadOrderFormItems(orderId: string): Observable<OrderItemFormData[]> {
    const cached = this.orderFormItemsCache.get(orderId);
    if (cached) return of(cached);
    return this.orderApi.getLines(orderId).pipe(
      catchError(() => this.orderApi.getById(orderId).pipe(map((detail) => detail.items))),
      map((lines) => orderLinesToForm(lines)),
      tap((items) => this.orderFormItemsCache.set(orderId, items)),
    );
  }

  private loadQuoteFormItems(quoteId: string): Observable<OrderItemFormData[]> {
    const cached = this.quoteFormItemsCache.get(quoteId);
    if (cached) return of(cached);
    return this.quoteApi.getLines(quoteId).pipe(
      catchError(() => this.quoteApi.getById(quoteId).pipe(map((detail) => detail.lines))),
      map((lines) => quoteLinesToForm(lines)),
      tap((items) => this.quoteFormItemsCache.set(quoteId, items)),
    );
  }

  private loadOrderDetailRows(
    orderId: string,
  ): Observable<readonly Readonly<Record<string, string | number>>[]> {
    return this.orderApi.getLines(orderId).pipe(
      catchError(() => this.orderApi.getById(orderId).pipe(map((detail) => detail.items))),
      tap((lines) => this.orderFormItemsCache.set(orderId, orderLinesToForm(lines))),
      map((lines) => orderLinesToLookupRows(lines)),
    );
  }

  private loadQuoteDetailRows(
    quoteId: string,
  ): Observable<readonly Readonly<Record<string, string | number>>[]> {
    return this.quoteApi.getLines(quoteId).pipe(
      catchError(() => this.quoteApi.getById(quoteId).pipe(map((detail) => detail.lines))),
      tap((lines) => this.quoteFormItemsCache.set(quoteId, quoteLinesToForm(lines))),
      map((lines) => quoteLinesToLookupRows(lines)),
    );
  }

  private onOrdersConfirmed(items: readonly LookupItem[]): void {
    const orders = items.map((item) => item.data).filter((order): order is OrderList => !!order);
    const newOrders = orders.filter(
      (order) => order.status === 'CONFIRMED' && !this.sourceOrderIds().includes(order.id),
    );
    if (newOrders.length === 0) return;

    const orderIds = newOrders.map((order) => order.id);
    const embedded = newOrders.filter((order) => order.lines?.length);
    const missing = newOrders.filter((order) => !order.lines?.length);
    const baseItems = embedded.flatMap(orderItemsToForm);
    if (missing.length === 0) {
      this.onSourcesSelected({ orderIds, quoteIds: [], items: baseItems });
      return;
    }

    forkJoin(missing.map((order) => this.loadOrderFormItems(order.id))).subscribe({
      next: (items) => {
        this.onSourcesSelected({
          orderIds,
          quoteIds: [],
          items: [...baseItems, ...items.flat()],
        });
      },
      error: () => this.onSourcesSelected({ orderIds, quoteIds: [], items: baseItems }),
    });
  }

  private onQuotesConfirmed(items: readonly LookupItem[]): void {
    const quotes = items.map((item) => item.data).filter((quote): quote is QuoteList => !!quote);
    const newQuotes = quotes.filter((quote) => !this.sourceQuoteIds().includes(quote.id));
    if (newQuotes.length === 0) return;

    const quoteIds = newQuotes.map((quote) => quote.id);
    const embedded = newQuotes.filter((quote) => quote.lines?.length);
    const missing = newQuotes.filter((quote) => !quote.lines?.length);
    const baseItems = embedded.flatMap(quoteItemsToForm);
    if (missing.length === 0) {
      this.onSourcesSelected({ orderIds: [], quoteIds, items: baseItems });
      return;
    }

    forkJoin(missing.map((quote) => this.loadQuoteFormItems(quote.id))).subscribe({
      next: (items) => {
        this.onSourcesSelected({
          orderIds: [],
          quoteIds,
          items: [...baseItems, ...items.flat()],
        });
      },
      error: () => this.onSourcesSelected({ orderIds: [], quoteIds, items: baseItems }),
    });
  }

  onCustomerSelected(customer: CustomerList): void {
    this.resetInvoiceForCustomerChange(false);
    this.applyCustomerPaymentType(customer.paymentType);
    this.form.patchValue({ customerId: customer.id });
    this.selectedCustomer.set(customer);
    this.selectedCustomerLabel.set({ alias: customer.alias, legalName: customer.legalName });
    this.applyCustomerCreditDays(customer.id, customer.creditDays ?? 0);
    this.scheduleAutoSave();
    this.loadCreditStatus(customer.id);
    this.resolveSingleWarehouse(customer.id);
  }

  onCustomersSelected(customers: CustomerList[]): void {
    if (customers.length === 0) return;
    this.resetInvoiceForCustomerChange(false);
    this.singleWarehouse.set(null);
    const primary = customers[0];
    this.applyCustomerPaymentType(primary.paymentType);
    this.form.patchValue({ customerId: primary.id });
    this.selectedCustomers.set(customers);
    this.selectedCustomer.set(primary);
    this.selectedCustomerLabel.set({ alias: primary.alias, legalName: primary.legalName });
    this.applyBulkCreditDays(customers);
    this.scheduleAutoSave();
    this.loadCreditStatusForBulk(customers);
  }

  private resolveSingleWarehouse(customerId: string): void {
    this.singleWarehouseResolver.resolveForCustomer(customerId).subscribe({
      next: (warehouse) => this.singleWarehouse.set(warehouse),
      error: () => this.singleWarehouse.set(null),
    });
  }

  private resetInvoiceForCustomerChange(notify = true): void {
    const hadInvoiceData =
      this.items().length > 0 ||
      this.sourceOrderIds().length > 0 ||
      this.sourceQuoteIds().length > 0 ||
      this.selectedCustomer() !== null ||
      this.selectedCustomers().length > 0;

    this.items.set([]);
    this.updateSubmitTooltip();
    this.orderFormItemsCache.clear();
    this.quoteFormItemsCache.clear();
    this.sourceOrderIds.set([]);
    this.sourceQuoteIds.set([]);
    this.selectedCustomers.set([]);
    this.selectedCustomer.set(null);
    this.selectedCustomerLabel.set(null);
    this.singleWarehouse.set(null);
    this.creditStatus.set(null);
    this.creditStatusByCustomer.set({});
    this.customerCreditDays.set(null);
    this.creditDaysByCustomer.set({});
    this.dueDate.set(null);
    this.dueDatesByCustomer.set({});
    this.isCreditPayment.set(false);
    this.form.reset({
      customerId: '',
      paymentType: PaymentType.CASH,
      notes: '',
      issueDate: this.form.controls.issueDate.value ?? new Date(),
    });

    if (notify && hadInvoiceData) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Factura reiniciada',
        detail:
          'Al cambiar entre factura individual y varios clientes se han eliminado el cliente, las líneas y los documentos cargados.',
        life: 5000,
      });
    }
  }

  onSourcesSelected(selection: InvoiceSourceSelection): void {
    this.sourceOrderIds.update((ids) => [...new Set([...ids, ...selection.orderIds])]);
    this.sourceQuoteIds.update((ids) => [...new Set([...ids, ...selection.quoteIds])]);
    this.items.update((items) => this.mergeSourceItems(items, selection.items));
    this.scheduleAutoSave();
  }

  private mergeSourceItems(
    current: OrderItemFormData[],
    incoming: OrderItemFormData[],
  ): OrderItemFormData[] {
    const merged = new Map(current.map((item) => [item.productId, this.cloneItem(item)]));

    for (const item of incoming) {
      const existing = merged.get(item.productId);
      if (!existing) {
        merged.set(item.productId, this.cloneItem(item));
        continue;
      }

      existing.quantity += item.quantity;
      if (!existing.unitPrice) existing.unitPrice = item.unitPrice;
      existing.stock = this.mergeStock(existing.stock, item.stock);
      existing.warehouseAllocations = this.mergeAllocations(
        existing.warehouseAllocations,
        item.warehouseAllocations,
      );
    }

    return [...merged.values()];
  }

  private cloneItem(item: OrderItemFormData): OrderItemFormData {
    return {
      ...item,
      stock: item.stock.map((stock) => ({ ...stock })),
      warehouseAllocations: item.warehouseAllocations.map((allocation) => ({
        ...allocation,
      })),
    };
  }

  private mergeStock(
    current: OrderItemFormData['stock'],
    incoming: OrderItemFormData['stock'],
  ): OrderItemFormData['stock'] {
    const merged = new Map(current.map((stock) => [stock.warehouseId, { ...stock }]));
    for (const stock of incoming) {
      if (!merged.has(stock.warehouseId)) {
        merged.set(stock.warehouseId, { ...stock });
      }
    }
    return [...merged.values()];
  }

  private mergeAllocations(
    current: OrderItemFormData['warehouseAllocations'],
    incoming: OrderItemFormData['warehouseAllocations'],
  ): OrderItemFormData['warehouseAllocations'] {
    const merged = new Map(
      current.map((allocation) => [allocation.warehouseId, { ...allocation }]),
    );
    for (const allocation of incoming) {
      const existing = merged.get(allocation.warehouseId);
      if (!existing) {
        merged.set(allocation.warehouseId, { ...allocation });
        continue;
      }
      existing.allocated += allocation.allocated;
      existing.available = Math.max(existing.available, allocation.available);
    }
    return [...merged.values()];
  }

  private hasInvalidSourceAllocation(): boolean {
    if (this.sourceOrderIds().length === 0 && this.sourceQuoteIds().length === 0) return false;
    return this.items().some((item) => {
      const allocated = item.warehouseAllocations.reduce(
        (sum, allocation) => sum + allocation.allocated,
        0,
      );
      return Math.abs(allocated - item.quantity) > 0.0001;
    });
  }

  private hasInsufficientBulkStock(): boolean {
    const customerCount = this.selectedCustomers().length;
    if (!this.bulkMode() || customerCount < 2) return false;

    return this.items().some((item) => {
      const required = item.quantity * customerCount;
      const available = item.stock.reduce((sum, stock) => sum + stock.available, 0);
      if (available < required) return true;

      return item.warehouseAllocations.some((allocation) => {
        const stock = item.stock.find((entry) => entry.warehouseId === allocation.warehouseId);
        const availableInWarehouse = stock?.available ?? allocation.available;
        return allocation.allocated * customerCount > availableInWarehouse;
      });
    });
  }

  onItemsChange(updated: OrderItemFormData[]): void {
    this.items.set(updated);
    this.form.markAsDirty();
    this.updateSubmitTooltip();
    this.scheduleAutoSave();
  }

  private itemsSnapshot(items: OrderItemFormData[]): unknown {
    return items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      warehouseAllocations: item.warehouseAllocations
        .map((allocation) => ({
          warehouseId: allocation.warehouseId,
          allocated: allocation.allocated,
        }))
        .sort((left, right) => left.warehouseId.localeCompare(right.warehouseId)),
    }));
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.messageService.add({
        severity: 'warn',
        summary: 'Formulario incompleto',
        detail: this.submitTooltip() || 'Revise los campos requeridos antes de continuar.',
        life: 5000,
      });
      return;
    }
    if (this.items().length === 0) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Advertencia',
        detail: 'Debes agregar al menos un producto.',
        life: 4000,
      });
      return;
    }
    if (this.hasInvalidSourceAllocation()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Stock insuficiente',
        detail:
          'Revisa la distribución por almacén: no hay stock suficiente para cubrir todos los productos cargados.',
        life: 5000,
      });
      return;
    }
    if (this.hasInsufficientBulkStock()) {
      const customerCount = this.selectedCustomers().length;
      this.messageService.add({
        severity: 'warn',
        summary: 'Stock insuficiente',
        detail: `La cantidad de cada producto se multiplica por los ${customerCount} clientes. Revisa el stock total y la distribución por almacén antes de crear las facturas.`,
        life: 6000,
      });
      return;
    }
    if (this.items().filter((i) => i.warehouseAllocations.length === 0).length > 0) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Advertencia',
        detail: 'Todos los productos deben tener asignación de almacén.',
        life: 5000,
      });
      return;
    }

    this.isSubmitting.set(true);
    const formValue = this.form.value;
    const baseData: InvoiceCreate = {
      customerId: formValue.customerId ?? '',
      orders: this.sourceOrderIds(),
      quotes: this.sourceQuoteIds(),
      paymentType: formValue.paymentType as PaymentType,
      issueDate: this.toIsoDate(formValue.issueDate),
      notes: formValue.notes ?? '',
      lines: this.items().map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        warehouseAllocations: i.warehouseAllocations
          .filter((a) => a.allocated > 0)
          .map((a) => ({ warehouseId: a.warehouseId, allocated: a.allocated })),
      })),
    };

    if (this.bulkMode() && !this.isEditMode()) {
      const customers = this.selectedCustomers();
      if (customers.length < 2) {
        this.isSubmitting.set(false);
        this.messageService.add({
          severity: 'warn',
          summary: 'Advertencia',
          detail: 'Selecciona al menos dos clientes.',
          life: 4000,
        });
        return;
      }
      this.bulkCreationStarted.set(true);
      forkJoin(
        customers.map((customer) =>
          this.invoiceService.create({
            ...baseData,
            customerId: customer.id,
            paymentType: this.resolvePaymentType(customer.paymentType),
            orders: [],
            quotes: [],
          }),
        ),
      ).subscribe({
        next: (invoices) => {
          this.isSubmitting.set(false);
          this.markAsSubmitted();
          this.messageService.add({
            severity: 'success',
            summary: 'Éxito',
            detail: `Se crearon ${customers.length} facturas.`,
            life: 4000,
          });
          this.router.navigate(['/sales/invoices', invoices[0].id]);
        },
        error: (err: unknown) => {
          this.isSubmitting.set(false);
          this.messageService.add({
            ...INVOICE_ERROR_MESSAGES.create,
            detail: invoiceErrorDetail(err, INVOICE_ERROR_MESSAGES.create.detail),
          });
        },
      });
    } else if (this.isEditMode() && this.invoiceId()) {
      this.invoiceService
        .update(this.invoiceId()!, {
          paymentType: baseData.paymentType,
          issueDate: baseData.issueDate,
          notes: baseData.notes ?? null,
          lines: baseData.lines,
        })
        .subscribe({
          next: (inv) => {
            this.isSubmitting.set(false);
            this.markAsSubmitted();
            this.messageService.add(INVOICE_SUCCESS_MESSAGES.updated);
            this.router.navigate(['/sales/invoices', inv.id]);
          },
          error: (err: unknown) => {
            this.isSubmitting.set(false);
            this.messageService.add({
              ...INVOICE_ERROR_MESSAGES.update,
              detail: invoiceErrorDetail(err, INVOICE_ERROR_MESSAGES.update.detail),
            });
          },
        });
    } else {
      this.invoiceService.create(baseData).subscribe({
        next: (inv) => {
          this.isSubmitting.set(false);
          this.markAsSubmitted();
          this.messageService.add(INVOICE_SUCCESS_MESSAGES.created);
          this.router.navigate(['/sales/invoices', inv.id]);
        },
        error: (err: unknown) => {
          this.isSubmitting.set(false);
          this.messageService.add({
            ...INVOICE_ERROR_MESSAGES.create,
            detail: invoiceErrorDetail(err, INVOICE_ERROR_MESSAGES.create.detail),
          });
        },
      });
    }
  }

  cancel(): void {
    this.navigationHistory.back(['/sales/invoices']);
  }

  private toIsoDate(value: Date | string | null | undefined): string {
    if (!value) return new Date().toISOString().slice(0, 10);
    if (typeof value === 'string') return value;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private fromIsoDate(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
}
