import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NO_ERRORS_SCHEMA, Component } from '@angular/core';
import { of, throwError } from 'rxjs';
import { CustomerPickerDialogComponent } from '@features/partners/customers/components/customer-picker-dialog/customer-picker-dialog.component';
import { CustomerApiService } from '@features/partners/customers/services/api/customer-api.service';
import { CustomerList } from '@features/partners/customers/models/interfaces/customer-list.interface';
import { CustomerType } from '@features/partners/customers/models/enums/customer-type.enum';
import { SearchFieldComponent } from '@shared/components/ui/search-field/search-field.component';
import { PartnerPickerDialogComponent } from '@shared/components/partner-picker-dialog/partner-picker-dialog.component';

@Component({
  template: `<app-customer-picker-dialog
    [visible]="visible"
    [requireConfirmation]="requireConfirmation"
    (customerSelected)="onCustomerSelected($event)"
    (cancelled)="onCancelled()"
  ></app-customer-picker-dialog>`,
  imports: [CustomerPickerDialogComponent],
})
class HostComponent {
  visible = false;
  requireConfirmation = false;
  onCustomerSelected = vi.fn();
  onCancelled = vi.fn();
}

function getPicker(fixture: ComponentFixture<HostComponent>): PartnerPickerDialogComponent {
  return fixture.debugElement.query(By.directive(PartnerPickerDialogComponent)).componentInstance;
}

describe('CustomerPickerDialogComponent', () => {
  let hostComponent: HostComponent;
  let fixture: ComponentFixture<HostComponent>;
  let picker: PartnerPickerDialogComponent;
  let mockCustomerApi: Partial<CustomerApiService>;

  const mockCustomers: CustomerList[] = [
    {
      id: 'c1',
      code: 1001,
      legalName: 'Customer One',
      rif: 'J-12345678-9',
      type: CustomerType.BUSINESS,
      active: true,
      alias: '',
      deletable: true,
    },
    {
      id: 'c2',
      code: 1002,
      legalName: 'Customer Two',
      rif: 'V-98765432-1',
      type: CustomerType.INDIVIDUAL,
      active: true,
      alias: '',
      deletable: true,
    },
  ];

  const mockPageResponse = {
    content: mockCustomers,
    totalElements: 2,
    totalPages: 1,
    number: 0,
  };

  beforeEach(() => {
    mockCustomerApi = {
      getForPicker: vi.fn().mockReturnValue(of(mockPageResponse)),
    };

    TestBed.configureTestingModule({
      imports: [HostComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: CustomerApiService, useValue: mockCustomerApi }],
    });

    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    fixture.detectChanges();
    picker = getPicker(fixture);
  });

  it('should create', () => {
    expect(picker).toBeTruthy();
  });

  it('should have default visible input as false', () => {
    expect(picker.visible()).toBe(false);
  });

  it('should have default search as empty string', () => {
    expect(picker.search()).toBe('');
  });

  it('should have default items as empty array', () => {
    expect(picker.items()).toEqual([]);
  });

  it('should wait for the first load before showing the dialog', () => {
    expect(picker.loading()).toBe(true);
  });

  it('should have default currentPage as 0', () => {
    expect(picker.currentPage()).toBe(0);
  });

  it('should have default filterType as null', () => {
    expect(picker.filterType()).toBeNull();
  });

  it('should have type options', () => {
    expect(picker.typeOptions().length).toBeGreaterThan(0);
  });

  it('should have pageSize of 10', () => {
    expect(picker.pageSize).toBe(10);
  });

  it('should have pageLabel computed', () => {
    picker.totalPages.set(3);
    picker.currentPage.set(0);
    expect(picker.pageLabel()).toBe('Página 1 de 3');
  });

  it('should have empty pageLabel when no pages', () => {
    picker.totalPages.set(0);
    expect(picker.pageLabel()).toBe('');
  });

  it('should have activeFilterCount as 0 when no filter', () => {
    expect(picker.activeFilterCount()).toBe(0);
  });

  it('should have activeFilterCount as 1 when filterType is set', () => {
    picker.filterType.set(CustomerType.BUSINESS);
    expect(picker.activeFilterCount()).toBe(1);
  });

  it('should emit cancelled on cancel', () => {
    picker.onCancel();
    expect(hostComponent.onCancelled).toHaveBeenCalled();
  });

  it('waits for acceptance after selecting a customer when confirmation is required', () => {
    hostComponent.requireConfirmation = true;
    fixture.detectChanges();
    picker.loading.set(false);
    picker.items.set(mockCustomers);
    picker.onSelect(mockCustomers[0]);
    expect(hostComponent.onCustomerSelected).not.toHaveBeenCalled();
    expect(picker.isSelected(mockCustomers[0])).toBe(true);
    picker.confirmSingle();
    expect(hostComponent.onCustomerSelected).toHaveBeenCalledWith(mockCustomers[0]);
  });

  it('clears a pending selection when searching and does not accept stale results', () => {
    hostComponent.requireConfirmation = true;
    fixture.detectChanges();
    picker.items.set(mockCustomers);
    picker.onSelect(mockCustomers[0]);
    picker.onSearchChange('Another customer');
    expect(picker.selected()).toEqual([]);
    picker.confirmSingle();
    expect(hostComponent.onCustomerSelected).not.toHaveBeenCalled();
  });

  it('does not emit a customer on cancel after selection', () => {
    hostComponent.requireConfirmation = true;
    fixture.detectChanges();
    picker.onSelect(mockCustomers[0]);
    picker.onCancel();
    expect(hostComponent.onCustomerSelected).not.toHaveBeenCalled();
    expect(hostComponent.onCancelled).toHaveBeenCalledOnce();
  });

  it('should emit customerSelected on select', () => {
    picker.onSelect(mockCustomers[0]);
    expect(hostComponent.onCustomerSelected).toHaveBeenCalledWith(mockCustomers[0]);
  });
});

describe('CustomerPickerDialogComponent - visible', () => {
  let hostComponent: HostComponent;
  let fixture: ComponentFixture<HostComponent>;
  let picker: PartnerPickerDialogComponent;
  let mockCustomerApi: Partial<CustomerApiService>;

  const mockCustomers: CustomerList[] = [
    {
      id: 'c1',
      code: 1001,
      legalName: 'Customer One',
      rif: 'J-12345678-9',
      type: CustomerType.BUSINESS,
      active: true,
      alias: '',
      deletable: true,
    },
  ];

  const mockPageResponse = {
    content: mockCustomers,
    totalElements: 1,
    totalPages: 1,
    number: 0,
  };

  beforeEach(() => {
    mockCustomerApi = {
      getForPicker: vi.fn().mockReturnValue(of(mockPageResponse)),
    };

    TestBed.configureTestingModule({
      imports: [HostComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: CustomerApiService, useValue: mockCustomerApi }],
    });

    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    hostComponent.visible = true;
    fixture.detectChanges();
    picker = getPicker(fixture);
  });

  it('should load customers on dialog show', () => {
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 0,
        size: 10,
      }),
    );
  });

  it('should set items after loading', async () => {
    await fixture.whenStable();
    expect(picker.items()).toHaveLength(1);
    expect(picker.items()[0].legalName).toBe('Customer One');
  });

  it('should set totalElements after loading', async () => {
    await fixture.whenStable();
    expect(picker.totalElements()).toBe(1);
  });

  it('should set totalPages after loading', async () => {
    await fixture.whenStable();
    expect(picker.totalPages()).toBe(1);
  });

  it('should set loading to false after success', async () => {
    await fixture.whenStable();
    expect(picker.loading()).toBe(false);
  });

  it('should render the desktop search outside the filter popover', () => {
    const desktopSearch = fixture.debugElement.query(
      By.css('[data-testid="desktop-entity-search"]'),
    );

    expect(desktopSearch).toBeTruthy();
    expect(desktopSearch.componentInstance).toBeInstanceOf(SearchFieldComponent);
    expect(desktopSearch.nativeElement.classList).toContain('hidden');
    expect(desktopSearch.nativeElement.classList).toContain('sm:block');
  });

  it('should render the mobile search inside the filter popover', async () => {
    const filterButton = fixture.debugElement.query(By.css('button[aria-label="Filtros"]'));

    filterButton.nativeElement.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const mobileSearch = document.body.querySelector(
      '[data-testid="mobile-entity-search"]',
    ) as HTMLElement | null;

    expect(mobileSearch).toBeTruthy();
    expect(mobileSearch?.classList).toContain('sm:hidden');
    expect(mobileSearch?.closest('.p-popover')).toBeTruthy();
  });

  it('should set loading to false on error', async () => {
    mockCustomerApi.getForPicker = vi.fn().mockReturnValue(throwError(() => new Error('Failed')));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HostComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: CustomerApiService, useValue: mockCustomerApi }],
    });

    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    hostComponent.visible = true;
    fixture.detectChanges();
    picker = getPicker(fixture);
    await fixture.whenStable();

    expect(picker.loading()).toBe(false);
  });

  it('should only load once on multiple dialog shows', () => {
    picker.onDialogShow();
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledTimes(1);
  });

  it('should reset search and page on dialog show', () => {
    picker.search.set('test');
    picker.currentPage.set(2);
    picker.onDialogShow();
    expect(picker.search()).toBe('');
    expect(picker.currentPage()).toBe(0);
  });
});

describe('CustomerPickerDialogComponent - interactions', () => {
  let hostComponent: HostComponent;
  let fixture: ComponentFixture<HostComponent>;
  let picker: PartnerPickerDialogComponent;
  let mockCustomerApi: Partial<CustomerApiService>;

  const mockPageResponse = {
    content: [],
    totalElements: 0,
    totalPages: 1,
    number: 0,
  };

  beforeEach(() => {
    mockCustomerApi = {
      getForPicker: vi.fn().mockReturnValue(of(mockPageResponse)),
    };

    TestBed.configureTestingModule({
      imports: [HostComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: CustomerApiService, useValue: mockCustomerApi }],
    });

    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    hostComponent.visible = true;
    fixture.detectChanges();
    picker = getPicker(fixture);
  });

  it('should load page 0 on search change', () => {
    picker.onSearchChange('test');
    expect(picker.search()).toBe('test');
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'test', page: 0 }),
    );
  });

  it('should load previous page', () => {
    picker.currentPage.set(2);
    picker.onPagePrev();
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it('should not load previous page when on first page', () => {
    picker.currentPage.set(0);
    picker.onPagePrev();
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledTimes(1);
  });

  it('should load next page', () => {
    picker.totalPages.set(3);
    picker.currentPage.set(0);
    picker.onPageNext();
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it('should not load next page when on last page', () => {
    picker.totalPages.set(3);
    picker.currentPage.set(2);
    picker.onPageNext();
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledTimes(1);
  });

  it('should load with type filter when selectType is called', () => {
    picker.selectType(CustomerType.INDIVIDUAL);
    expect(picker.filterType()).toBe(CustomerType.INDIVIDUAL);
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledWith(
      expect.objectContaining({ type: CustomerType.INDIVIDUAL, page: 0 }),
    );
  });

  it('should clear filters and reload', () => {
    picker.filterType.set(CustomerType.BUSINESS);
    picker.clearFilters();
    expect(picker.filterType()).toBeNull();
    expect(mockCustomerApi.getForPicker).toHaveBeenCalledWith(
      expect.objectContaining({ type: undefined, page: 0 }),
    );
  });
});
