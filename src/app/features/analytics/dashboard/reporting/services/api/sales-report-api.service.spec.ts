import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SalesReportApiService } from '@features/analytics/dashboard/reporting/services/api/sales-report-api.service';

describe('SalesReportApiService', () => {
  let service: SalesReportApiService;
  let httpMock: HttpTestingController;

  const mockBlob = new Blob(['content'], { type: 'application/octet-stream' });

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [SalesReportApiService, provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(SalesReportApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should request the PDF report with every filter', () => {
    service
      .downloadPdf({
        dateFrom: '2025-01-01',
        dateTo: '2025-12-31',
        mode: 'DETAILED',
        groupBy: 'PRODUCT',
        customerIds: ['customer-1', 'customer-2'],
        productIds: ['product-1'],
        categoryIds: ['category-1'],
      })
      .subscribe((result) => expect(result).toBeInstanceOf(Blob));

    const req = httpMock.expectOne((request) => request.url === '/api/reports/sales/pdf');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('dateFrom')).toBe('2025-01-01');
    expect(req.request.params.get('dateTo')).toBe('2025-12-31');
    expect(req.request.params.get('mode')).toBe('DETAILED');
    expect(req.request.params.get('groupBy')).toBe('PRODUCT');
    expect(req.request.params.getAll('customerIds')).toEqual(['customer-1', 'customer-2']);
    expect(req.request.params.getAll('productIds')).toEqual(['product-1']);
    expect(req.request.params.getAll('categoryIds')).toEqual(['category-1']);
    req.flush(mockBlob);
  });

  it('should request the Excel report with the shared filters', () => {
    service
      .downloadExcel({ mode: 'SIMPLE', groupBy: 'CUSTOMER' })
      .subscribe((result) => expect(result).toBeInstanceOf(Blob));

    const req = httpMock.expectOne((request) => request.url === '/api/reports/sales/excel');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('mode')).toBe('SIMPLE');
    expect(req.request.params.get('groupBy')).toBe('CUSTOMER');
    expect(req.request.params.has('customerIds')).toBe(false);
    expect(req.request.params.has('productIds')).toBe(false);
    expect(req.request.params.has('categoryIds')).toBe(false);
    req.flush(mockBlob);
  });
});
