import {
  LocalizedCurrencyPipe,
  LocalizedDatePipe,
  LocalizedNumberPipe,
} from '@core/i18n/localized-format.pipe';
import { StatusVariant } from '@shared/models/status-variant';
import {
  invoiceStatusVariant,
  returnStatusVariant,
} from '@features/sales/invoices/invoices/models/invoice-status.presentation';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { NavigationHistoryService } from '@core/navigation/navigation-history.service';
import { PermissionDirective } from '@features/platform/auth/authorization/directives/permission.directive';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { MessageService } from 'primeng/api';
import { DetailActionsMenuComponent } from '@shared/components/details/detail-actions-menu/detail-actions-menu.component';

import { DetailsCardHeaderComponent } from '@shared/components/details/details-card-header/details-card-header.component';
import { DetailsInfoFieldComponent } from '@shared/components/details/details-info-field/details-info-field.component';
import { DetailsInfoGridComponent } from '@shared/components/details/details-info-grid/details-info-grid.component';

import { EmptyStateComponent } from '@shared/components/ui/empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '@shared/components/ui/loading-spinner/loading-spinner.component';
import { PageHeaderComponent } from '@shared/components/ui/page-header/page-header.component';
import { TextBadgeComponent } from '@shared/components/ui/text-badge/text-badge.component';
import { DuplicateInvoiceDialogComponent } from '@features/sales/invoices/invoices/components/duplicate-invoice-dialog/duplicate-invoice-dialog.component';
import {
  ConfirmInvoiceDialogComponent,
  type ConfirmInvoiceSubmit,
} from '@features/sales/invoices/invoices/components/confirm-invoice-dialog/confirm-invoice-dialog.component';
import { CancelInvoiceDialogComponent } from '@features/sales/invoices/invoices/components/cancel-invoice-dialog/cancel-invoice-dialog.component';
import { DeleteDialogService } from '@shared/services/delete-dialog.service';
import { PdfViewerService } from '@core/pdf-viewer';
import { InvoiceList } from '@features/sales/invoices/invoices/models/interfaces/invoice-list.interface';
import { InvoiceApplicationService } from '@features/sales/invoices/invoices/services/application/invoice-application.service';
import {
  InvoiceStatus,
  getInvoiceStatusLabel,
} from '@features/sales/invoices/invoices/models/enums/invoice-status.enum';
import {
  PaymentType,
  getPaymentTypeLabel,
} from '@features/sales/invoices/invoices/models/enums/payment-type.enum';

import { PanelCardComponent } from '@shared/components/ui/panel-card/panel-card.component';
import { BackButtonComponent } from '@shared/components/ui/back-button/back-button.component';
@Component({
  selector: 'app-invoice-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BackButtonComponent,
    PanelCardComponent,
    TranslatePipe,
    LocalizedDatePipe,
    LocalizedCurrencyPipe,
    LocalizedNumberPipe,
    PermissionDirective,
    ButtonModule,
    TableModule,
    DetailActionsMenuComponent,
    DetailsCardHeaderComponent,
    DetailsInfoFieldComponent,
    DetailsInfoGridComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    PageHeaderComponent,
    TextBadgeComponent,
    DuplicateInvoiceDialogComponent,
    ConfirmInvoiceDialogComponent,
    CancelInvoiceDialogComponent,
  ],
  templateUrl: './invoice-detail-page.component.html',
})
export class InvoiceDetailPageComponent implements OnInit {
  private readonly navigationHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly invoiceService = inject(InvoiceApplicationService);
  private readonly messageService = inject(MessageService);
  private readonly deletion = inject(DeleteDialogService);
  private readonly pdfViewerService = inject(PdfViewerService);

  readonly invoice = this.invoiceService.currentInvoice;
  readonly loading = this.invoiceService.loading;

  readonly creditNotes = computed(
    () => this.invoice()?.notesList?.filter((n) => n.type === 'CREDIT') ?? [],
  );
  readonly debitNotes = computed(
    () => this.invoice()?.notesList?.filter((n) => n.type === 'DEBIT') ?? [],
  );

  readonly InvoiceStatus = InvoiceStatus;

  readonly duplicateDialogVisible = signal(false);
  readonly confirmDialogVisible = signal(false);
  readonly cancelDialogVisible = signal(false);
  readonly invoiceForDialog = computed(() => this.invoice() as unknown as InvoiceList | null);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.invoiceService.loadById(id).subscribe({
        error: () => {
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'Error al cargar la factura. Es posible que no exista.',
            life: 5000,
          });
          this.router.navigate(['/sales/invoices']);
        },
      });
    }
  }

  onDownloadPdf(): void {
    const invoice = this.invoice();
    if (!invoice) return;
    this.pdfViewerService.open({
      url: `/api/reports/invoices/${invoice.id}/pdf`,
      title: `Factura #${invoice.invoiceNumber}`,
      fileName: `factura-${invoice.invoiceNumber}.pdf`,
    });
  }

  onConfirmInvoice(): void {
    this.confirmDialogVisible.set(true);
  }

  onConfirmDialogConfirmed(data: ConfirmInvoiceSubmit): void {
    const invoice = this.invoice();
    if (!invoice) return;
    this.invoiceService.confirm(invoice.id, data).subscribe({
      next: () => {
        this.confirmDialogVisible.set(false);
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Factura confirmada exitosamente',
          life: 3000,
        });
        this.invoiceService.loadById(invoice.id).subscribe();
      },
      error: (err: { error?: { message?: string } }) => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: err?.error?.message || 'Error al confirmar.',
          life: 5000,
        });
      },
    });
  }

  onConfirmDialogDismissed(): void {
    this.confirmDialogVisible.set(false);
  }

  onCancelInvoice(): void {
    this.cancelDialogVisible.set(true);
  }

  onCancelDialogConfirmed(event: { invoiceId: string; reason: string }): void {
    this.cancelDialogVisible.set(false);
    this.invoiceService.cancel(event.invoiceId, event.reason).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Factura cancelada exitosamente',
          life: 3000,
        });
        this.invoiceService.loadById(event.invoiceId).subscribe();
      },
      error: () => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'Error al cancelar la factura. Por favor, intente nuevamente.',
          life: 5000,
        });
      },
    });
  }

  onCancelDialogDismissed(): void {
    this.cancelDialogVisible.set(false);
  }

  onDelete(): void {
    const invoice = this.invoice();
    if (!invoice) return;
    this.deletion.open('invoices', invoice.id, invoice.invoiceNumber, () =>
      this.router.navigate(['/sales/invoices']),
    );
  }

  goToOrder(orderId: string): void {
    this.router.navigate(['/sales/orders', orderId]);
  }

  goToQuote(quoteId: string): void {
    this.router.navigate(['/sales/quotes', quoteId]);
  }

  onBack(): void {
    this.navigationHistory.back(['/sales/invoices']);
  }

  onEdit(): void {
    const id = this.invoice()?.id;
    if (id) this.router.navigate(['/sales/invoices', id, 'edit']);
  }

  onDuplicate(): void {
    this.duplicateDialogVisible.set(true);
  }

  onDuplicateDialogConfirmed(event: { invoiceId: string; customerId?: string }): void {
    this.duplicateDialogVisible.set(false);
    this.invoiceService.duplicate(event.invoiceId, event.customerId).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Factura duplicada exitosamente',
          life: 3000,
        });
        this.router.navigate(['/sales/invoices']);
      },
      error: () => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'Error al duplicar la factura. Por favor, intente nuevamente.',
          life: 5000,
        });
      },
    });
  }

  onDuplicateDialogDismissed(): void {
    this.duplicateDialogVisible.set(false);
  }

  getStatusLabel(status: InvoiceStatus): string {
    return getInvoiceStatusLabel(status);
  }

  getStatusVariant(status: InvoiceStatus): StatusVariant {
    return invoiceStatusVariant(status);
  }

  getReturnStatusLabel(returnStatus: string | null): string {
    const labels: Record<string, string> = {
      PARTIAL: 'Parcialmente Devuelta',
      FULL: 'Totalmente Devuelta',
    };
    return returnStatus ? (labels[returnStatus] ?? '') : '';
  }

  getReturnStatusVariant(returnStatus: string | null): StatusVariant | undefined {
    return returnStatusVariant(returnStatus);
  }

  canCancel(status: InvoiceStatus): boolean {
    return (
      status !== InvoiceStatus.DRAFT &&
      status !== InvoiceStatus.CANCELLED &&
      status !== InvoiceStatus.PAID &&
      status !== InvoiceStatus.FULLY_RETURNED
    );
  }

  getPaymentTypeLabel(paymentType: PaymentType): string {
    return getPaymentTypeLabel(paymentType);
  }
}
