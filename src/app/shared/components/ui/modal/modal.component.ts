import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  contentChild,
  input,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DialogModule } from 'primeng/dialog';
import { ModalLoadingOverlayComponent } from '@shared/components/ui/modal-loading-overlay/modal-loading-overlay.component';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [NgTemplateOutlet, DialogModule, ModalLoadingOverlayComponent],
  templateUrl: './modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalComponent {
  readonly visible = input(false);
  readonly loading = input(false);
  readonly loadingMessageKey = input('shared.loading');
  readonly header = input<string | null | undefined>(null);
  readonly style = input<Record<string, string> | string | null>(null);
  readonly styleClass = input<string | undefined>(undefined);
  readonly contentStyle = input<Record<string, string> | string | null>(null);
  readonly contentStyleClass = input<string | undefined>(undefined);
  readonly breakpoints = input<Record<string, string> | null>(null);
  readonly dismissableMask = input(false);
  readonly closable = input(true);
  readonly closeOnEscape = input(true);
  readonly maximizable = input(false);
  readonly draggable = input(false);
  readonly resizable = input(false);
  readonly appendTo = input<string | null>(null);
  readonly showHeader = input(true);
  readonly closeAriaLabel = input<string | undefined>(undefined);
  readonly maskStyleClass = input<string | undefined>(undefined);

  readonly visibleChange = output<boolean>();
  readonly onShow = output<void>();
  readonly onHide = output<void>();

  readonly headerTemplate = contentChild('modalHeader', { read: TemplateRef });
  readonly footerTemplate = contentChild('modalFooter', { read: TemplateRef });
}
