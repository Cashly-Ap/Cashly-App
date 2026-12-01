import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { LoadingSpinnerComponent } from '@shared/components/ui/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-modal-loading-overlay',
  standalone: true,
  imports: [TranslatePipe, LoadingSpinnerComponent],
  templateUrl: './modal-loading-overlay.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalLoadingOverlayComponent {
  readonly messageKey = input('shared.loading');
}
