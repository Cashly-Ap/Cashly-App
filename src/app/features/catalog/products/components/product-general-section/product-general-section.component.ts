import { TranslatePipe } from '@core/i18n/translate.pipe';
import { TranslateOptionsPipe } from '@core/i18n/translate-options.pipe';
import {
  Component,
  input,
  output,
  ChangeDetectionStrategy,
  inject,
  computed,
  signal,
  OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup, FormControl } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { InputNumberModule } from 'primeng/inputnumber';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ButtonModule } from 'primeng/button';
import {
  TextInputComponent,
  SelectInputComponent,
  NumberInputComponent,
  FileInputComponent,
} from '@core/forms/components/inputs';
import { TabContentComponent } from '@core/forms/components/cards';
import { CategoryApplicationService } from '@features/catalog/categories/services/application/category-application.service';
import { FormMode } from '@core/forms/enums/form-mode.enum';
import { ProductPricesSectionComponent } from '@features/catalog/products/components/product-prices-section/product-prices-section.component';
import { ProductMinimumStockSectionComponent } from '@features/catalog/products/components/product-minimum-stock-section/product-minimum-stock-section.component';
import { ProductMinimumStockRow } from '@features/catalog/products/models/interfaces/product-minimum-stock-row.interface';
import { CompanyUnitsService } from '@core/units/company-units.service';
import { LOT_TYPES } from '@core/units/lot.models';

@Component({
  selector: 'app-product-general-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    TranslateOptionsPipe,
    CommonModule,
    ReactiveFormsModule,
    SelectModule,
    InputNumberModule,
    TextareaModule,
    ToggleSwitchModule,
    ButtonModule,
    TextInputComponent,
    SelectInputComponent,
    NumberInputComponent,
    FileInputComponent,
    TabContentComponent,
    ProductPricesSectionComponent,
    ProductMinimumStockSectionComponent,
  ],
  templateUrl: './product-general-section.component.html',
})
export class ProductGeneralSectionComponent implements OnInit {
  private readonly categoryService = inject(CategoryApplicationService);
  private readonly companyUnits = inject(CompanyUnitsService);

  readonly form = input.required<FormGroup>();
  readonly mode = input.required<FormMode>();
  readonly existingPhotoUrl = input<string | null>(null);
  readonly productId = input<string | null>(null);
  readonly initialMinimumRows = input<ProductMinimumStockRow[]>([]);

  readonly deletePhoto = output<void>();
  readonly minimumsChange = output<ProductMinimumStockRow[]>();
  readonly minimumEdited = output<void>();

  readonly categoryOptions = computed(() =>
    this.categoryService.categories().map((c) => ({ value: c.id, label: c.name })),
  );

  readonly unitOptions = computed(() =>
    this.companyUnits.enabledUnitOptions().map((unit) => ({
      value: unit.code,
      label: `${unit.label} (${unit.symbol})`,
    })),
  );

  readonly productTypeOptions = [
    { value: false, label: 'Simple' },
    { value: true, label: 'Compuesto' },
  ];

  readonly baseUnit = signal('');
  readonly isUnit = computed(() => this.baseUnit() === 'UNIT');
  readonly lotTypeOptions = LOT_TYPES;

  ngOnInit(): void {
    if (this.categoryService.categories().length === 0) {
      this.categoryService.loadAll({ size: 1000 }).subscribe();
    }
    if (!this.companyUnits.units()) {
      this.companyUnits.load().subscribe({ error: () => undefined });
    }
    this.baseUnit.set(this.form().get('baseUnit')?.value ?? '');
    this.syncLotControls();
    this.form()
      .get('baseUnit')
      ?.valueChanges.subscribe((value: string | null) => {
        this.baseUnit.set(value ?? '');
        this.syncLotControls();
      });
  }

  private syncLotControls(): void {
    const unitsPerLot = this.form().get('unitsPerLot');
    if (!unitsPerLot) return;
    if (this.isUnit()) {
      unitsPerLot.enable({ emitEvent: false });
    } else {
      unitsPerLot.disable({ emitEvent: false });
    }
  }

  get photoControl(): FormControl<File | null> {
    return this.form().get('photo') as FormControl<File | null>;
  }

  selectedUnitLabel(): string {
    return this.companyUnits.displayLabel(this.form().get('baseUnit')?.value ?? 'UNIT');
  }

  asFormControl(field: string): FormControl {
    return this.form().get(field) as FormControl;
  }
}
