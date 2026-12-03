import { OrderItemFormData } from '@features/sales/orders/models/interfaces/order-form-data.interface';
import { QuoteList } from '@features/sales/quotes/models/interfaces/quote-list.interface';
import { quoteItemsToForm } from '@features/sales/invoices/invoices/models/invoice-source-lookup.mapper';
import { mergeOrderItems } from '@features/sales/orders/utils/merge-order-items';

export function isQuoteStockInsufficient(quote: QuoteList): boolean {
  if (!quote.lines?.length) return false;
  return quote.lines.some((line) => {
    const available = (line.warehouseStocks ?? []).reduce(
      (sum, stock) => sum + Number(stock.available ?? 0),
      0,
    );
    return Number(line.quantity) > available;
  });
}

export function findStockIssue(items: OrderItemFormData[]): string | null {
  for (const item of items) {
    const available = item.stock.reduce((sum, stock) => sum + Number(stock.available ?? 0), 0);
    if (item.stock.length > 0 && item.quantity > available + 0.0001) {
      return `${item.productName}: solicitado ${item.quantity}, disponible ${available}.`;
    }
    for (const allocation of item.warehouseAllocations) {
      const stock = item.stock.find((entry) => entry.warehouseId === allocation.warehouseId);
      const availableInWarehouse = stock?.available ?? allocation.available;
      if (allocation.allocated > availableInWarehouse + 0.0001) {
        return `${item.productName}: solicitado ${allocation.allocated} en ${allocation.warehouseName}, disponible ${availableInWarehouse}.`;
      }
    }
  }
  return null;
}

export function quoteSelectionWouldExceedStock(
  currentItems: OrderItemFormData[],
  candidate: QuoteList,
  selected: readonly QuoteList[],
): boolean {
  const items = [...selected, candidate].flatMap(quoteItemsToForm);
  return findStockIssue(mergeOrderItems(currentItems, items)) !== null;
}
