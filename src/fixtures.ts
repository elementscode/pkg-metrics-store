import { CartFact, DayRange, LineFact, OrderFact, StockFact, StoreFacts } from "./models";

/*
 * A small store the tests share. The range is ten days of June 2026 and
 * the range before it is the ten days before. Every amount is whole cents.
 */

/** The range the fixtures are written around. */
export const RANGE: DayRange = { fromDay: "2026-06-11", toDay: "2026-06-20" };

/** The ten days before RANGE. */
export const PREVIOUS: DayRange = { fromDay: "2026-06-01", toDay: "2026-06-10" };

function order(
  id: string,
  day: string,
  customerKey: string,
  totalCents: number,
  refundedCents: number = 0,
): OrderFact {
  return {
    id,
    day,
    customerKey,
    totalCents,
    subtotalCents: totalCents,
    shippingCents: 0,
    taxCents: 0,
    refundedCents,
  };
}

/*
 * In the range: $40 from Ann, $60 from Cat that was paid back in full, and
 * $20 and $80 less $5 from Dan. That is $135.00 from 4 orders by 3
 * customers. Ann ordered before the range and Dan ordered twice in it, so
 * 2 of the 3 are returning.
 *
 * In the range before: $100 less $10 from Bob and $30 from Ann, $120.00
 * from 2 orders. Ann ordered in May, so 1 of the 2 is returning.
 */
export const ORDERS: OrderFact[] = [
  order("o1", "2026-05-20", "ann@example.com", 5000),
  order("o2", "2026-06-02", "bob@example.com", 10000, 1000),
  order("o3", "2026-06-05", "ann@example.com", 3000),
  order("o4", "2026-06-11", "ann@example.com", 4000),
  order("o5", "2026-06-11", "cat@example.com", 6000, 6000),
  order("o6", "2026-06-15", "dan@example.com", 2000),
  order("o7", "2026-06-20", "dan@example.com", 8000, 500),
  order("o8", "2026-06-21", "eve@example.com", 9900),
];

const PRODUCTS: Record<string, string> = {
  p1: "Dutch Oven",
  p2: "Linen Apron",
  p3: "Oak Spoon",
};

function line(
  orderId: string,
  day: string,
  variantId: string,
  productId: string,
  variantTitle: string,
  quantity: number,
  amountCents: number,
): LineFact {
  return {
    orderId,
    day,
    variantId,
    productId,
    productTitle: PRODUCTS[productId],
    variantTitle,
    quantity,
    amountCents,
  };
}

/*
 * In the range 11 units sold: the Dutch Oven 3 units for $90, the Linen
 * Apron 3 units for $30 and the Oak Spoon 5 units for $25. In the range
 * before 3 units sold.
 */
export const LINES: LineFact[] = [
  line("o2", "2026-06-02", "v1", "p1", "Moss", 2, 10000),
  line("o3", "2026-06-05", "v3", "p2", "", 1, 3000),
  line("o4", "2026-06-11", "v1", "p1", "Moss", 1, 3000),
  line("o4", "2026-06-11", "v3", "p2", "", 1, 1000),
  line("o5", "2026-06-11", "v2", "p1", "Clay", 2, 6000),
  line("o6", "2026-06-15", "v3", "p2", "", 2, 2000),
  line("o7", "2026-06-20", "v4", "p3", "", 5, 2500),
  line("o8", "2026-06-21", "v1", "p1", "Moss", 9, 27000),
];

/* 10 of 20 carts became an order in the range, and 5 of 20 in the range before. */
export const CARTS: CartFact[] = [
  { day: "2026-06-01", carts: 10, ordered: 2 },
  { day: "2026-06-10", carts: 10, ordered: 3 },
  { day: "2026-06-11", carts: 8, ordered: 4 },
  { day: "2026-06-20", carts: 12, ordered: 6 },
  { day: "2026-06-21", carts: 100, ordered: 100 },
];

function stock(
  variantId: string,
  productTitle: string,
  variantTitle: string,
  onHand: number,
  available: number,
  lowStockAt: number,
  productId?: string,
): StockFact {
  const row: StockFact = {
    variantId,
    productTitle,
    variantTitle,
    sku: `SKU-${variantId}`,
    onHand,
    available,
    lowStockAt,
  };

  if (productId !== undefined) {
    row.productId = productId;
  }

  return row;
}

/*
 * The Oak Spoon, v4, has no stock row. The Old Kettle has no stock and no
 * sale. Three variants are at or below their low stock level. The stock
 * rows of the Dutch Oven name their product, and the others do not.
 */
export const STOCK: StockFact[] = [
  stock("v1", "Dutch Oven", "Moss", 3, 2, 5, "p1"),
  stock("v2", "Dutch Oven", "Clay", 0, 0, 5, "p1"),
  stock("v3", "Linen Apron", "", 9, 9, 5),
  stock("v5", "Cast Trivet", "", 10, 10, 5),
  stock("v6", "Old Kettle", "", 0, 0, 0),
];

export const FACTS: StoreFacts = { orders: ORDERS, lines: LINES, carts: CARTS, stock: STOCK };
