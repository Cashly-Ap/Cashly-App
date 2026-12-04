import { DecimalPipe } from '@angular/common';
import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core/i18n/language.service';
import { CompanyUnitsService } from '@core/units/company-units.service';

const decimalPipes = new Map<string, DecimalPipe>();

function decimalPipe(locale: string): DecimalPipe {
  let pipe = decimalPipes.get(locale);
  if (!pipe) {
    pipe = new DecimalPipe(locale);
    decimalPipes.set(locale, pipe);
  }
  return pipe;
}

@Pipe({ name: 'stockQuantity', standalone: true, pure: false })
export class StockQuantityPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly units = inject(CompanyUnitsService);
  private lastKey: string | null = null;
  private lastValue = '';

  constructor() {
    this.units.ensureLoaded().subscribe({ error: () => undefined });
  }

  transform(
    value: number | string | null | undefined,
    unitCode?: string | null,
    digitsInfo = '1.0-3',
  ): string {
    if (value === null || value === undefined || value === '') return '';
    const locale = this.language.language();
    const symbol = unitCode ? this.units.symbol(unitCode) : '';
    const key =
      locale + '\u0000' + digitsInfo + '\u0000' + value + '\u0000' + symbol;
    if (key === this.lastKey) return this.lastValue;

    const formatted = decimalPipe(this.language.locale()).transform(value, digitsInfo) ?? '';
    this.lastKey = key;
    this.lastValue = symbol ? `${formatted} (${symbol})` : formatted;
    return this.lastValue;
  }
}
