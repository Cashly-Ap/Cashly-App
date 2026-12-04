export interface BulkStockItem {
  productId: string;
  quantity: number;
  stock: readonly { warehouseId: string; available: number }[];
  warehouseAllocations: readonly {
    warehouseId: string;
    allocated: number;
    available?: number;
  }[];
}

export interface BulkStockIssue {
  productId: string;
  required: number;
  available: number;
  warehouseId: string | null;
}

const EPSILON = 0.000001;

export function stockMultiplierFor(customerCount: number): number {
  return Math.max(customerCount, 1);
}

export function requiredStockFor(quantity: number, customerCount: number): number {
  return quantity * stockMultiplierFor(customerCount);
}

export function maxAllocationFor(available: number, customerCount: number): number {
  return available / stockMultiplierFor(customerCount);
}

export function bulkStockIssueFor(
  item: BulkStockItem,
  customerCount: number,
): BulkStockIssue | null {
  const multiplier = stockMultiplierFor(customerCount);
  if (multiplier <= 1) return null;

  const required = item.quantity * multiplier;
  const totalAvailable = item.stock.reduce((sum, entry) => sum + entry.available, 0);
  if (required - totalAvailable > EPSILON) {
    return {
      productId: item.productId,
      required,
      available: totalAvailable,
      warehouseId: null,
    };
  }

  for (const allocation of item.warehouseAllocations) {
    if (allocation.allocated <= 0) continue;
    const stock = item.stock.find((entry) => entry.warehouseId === allocation.warehouseId);
    const available = stock?.available ?? allocation.available ?? 0;
    if (allocation.allocated * multiplier - available > EPSILON) {
      return {
        productId: item.productId,
        required: allocation.allocated * multiplier,
        available,
        warehouseId: allocation.warehouseId,
      };
    }
  }

  return null;
}
