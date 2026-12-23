import {
  CartFact,
  Day,
  DayRange,
  DayTotal,
  LineFact,
  MetricsRange,
  Month,
  MonthTotal,
  OrderFact,
  ProductTotal,
  RangeTotals,
  SellThrough,
  Stat,
  StockFact,
  StoreFacts,
  StoreStats,
  StoreSummary,
  TopBy,
} from "./models";

/*
 * The math of the store metrics. Every function here takes plain rows and
 * returns a number or a typed result, reads no database and no clock, so a
 * test gives it fixed rows and checks the result.
 *
 * Each list of rows is read once, whatever its order. summaryOf reads the
 * orders once, the lines once and the carts once for the range and the
 * range before it together, so a year of ten thousand orders and twenty
 * thousand lines is three short loops.
 */

const DAY_MS = 86400000;

/** The day of a time as a UTC day, "2026-12-22". */
export function dayOf(time: Date): Day {
  return time.toISOString().slice(0, 10);
}

/** The month of a day: "2026-12" for "2026-12-22". */
export function monthOf(day: Day): Month {
  return day.slice(0, 7);
}

/** A day a number of days after another. A negative count goes back. */
export function addDays(day: Day, count: number): Day {
  return dayOf(new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS));
}

/** A month a number of months after another. A negative count goes back. */
export function addMonths(month: Month, count: number): Month {
  const [year, number] = month.split("-").map(Number);

  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

/** How many days a range has, both ends counted. */
export function daysIn(range: DayRange): number {
  const from = Date.parse(`${range.fromDay}T00:00:00Z`);
  const to = Date.parse(`${range.toDay}T00:00:00Z`);

  return Math.round((to - from) / DAY_MS) + 1;
}

/** Whether a string is a day that exists, written "2026-12-22". */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }

  const time = Date.parse(`${text}T00:00:00Z`);

  return !Number.isNaN(time) && dayOf(new Date(time)) === text;
}

/**
 * The days of a range that ends on a day. 30 and 90 days count back from
 * the last day. Twelve months is the month of the last day and the eleven
 * months before it, from the first of the month, so its chart has twelve
 * whole months and the one that is running.
 */
export function rangeOf(range: MetricsRange, end: Day): DayRange {
  if (range === MetricsRange.Months12) {
    return { fromDay: `${addMonths(monthOf(end), -11)}-01`, toDay: end };
  }

  return { fromDay: addDays(end, 1 - range), toDay: end };
}

/** The days just before a range, as many as the range has. */
export function previousRangeOf(range: DayRange): DayRange {
  return {
    fromDay: addDays(range.fromDay, -daysIn(range)),
    toDay: addDays(range.fromDay, -1),
  };
}

/* A range no day is in, for a function that has no range before to count. */
const NO_DAYS: DayRange = { fromDay: "", toDay: "" };

/* Days are written so that the order of the text is the order of the days. */
function inRange(day: Day, range: DayRange): boolean {
  return day >= range.fromDay && day <= range.toDay;
}

/** The revenue of one order: what the customer paid less what was paid back. */
export function netRevenueOf(order: OrderFact): number {
  return order.totalCents - order.refundedCents;
}

/**
 * One number beside the same number of the range before. The change is
 * value less previous, or null when either is missing.
 */
export function statOf(value: number | null, previous: number | null): Stat {
  return {
    value,
    previous,
    change: value === null || previous === null ? null : value - previous,
  };
}

/* A part over a whole, from 0 to 1, or null when the whole is zero. */
function shareOf(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

function noTotals(): RangeTotals {
  return {
    revenueCents: 0,
    orders: 0,
    units: 0,
    carts: 0,
    cartsOrdered: 0,
    customers: 0,
    returningCustomers: 0,
  };
}

/* Every day of a range with zeros, the oldest first, and the same rows by day. */
function emptyDays(range: DayRange): { days: DayTotal[]; byDay: Map<Day, DayTotal> } {
  const days: DayTotal[] = [];
  const byDay = new Map<Day, DayTotal>();
  const count = daysIn(range);

  for (let index = 0; index < count; index += 1) {
    const total: DayTotal = { day: addDays(range.fromDay, index), cents: 0, orders: 0 };

    days.push(total);
    byDay.set(total.day, total);
  }

  return { days, byDay };
}

/* What one customer's orders say: the first one in the rows, and how many are in each range. */
interface CustomerSeen {
  firstDay: Day;
  current: number;
  previous: number;
}

/*
 * Reads the orders once. Revenue, the order count, the customers and the
 * days of the range go into totals and days, and the same totals of the
 * range before into previousTotals.
 *
 * A customer of a range is returning when an order of theirs in it was not
 * their first: they have an order before the range, or two in it. Orders
 * before both ranges are read for that alone.
 */
function readOrders(
  orders: OrderFact[],
  range: DayRange,
  previous: DayRange,
  totals: RangeTotals,
  previousTotals: RangeTotals,
): DayTotal[] {
  const { days, byDay } = emptyDays(range);
  const customers = new Map<string, CustomerSeen>();

  for (const order of orders) {
    let seen = customers.get(order.customerKey);

    if (seen === undefined) {
      seen = { firstDay: order.day, current: 0, previous: 0 };
      customers.set(order.customerKey, seen);
    } else if (order.day < seen.firstDay) {
      seen.firstDay = order.day;
    }

    if (inRange(order.day, range)) {
      const cents = netRevenueOf(order);
      const day = byDay.get(order.day) as DayTotal;

      totals.revenueCents += cents;
      totals.orders += 1;
      day.cents += cents;
      day.orders += 1;
      seen.current += 1;
    } else if (inRange(order.day, previous)) {
      previousTotals.revenueCents += netRevenueOf(order);
      previousTotals.orders += 1;
      seen.previous += 1;
    }
  }

  for (const seen of customers.values()) {
    if (seen.current > 0) {
      totals.customers += 1;

      if (seen.firstDay < range.fromDay || seen.current > 1) {
        totals.returningCustomers += 1;
      }
    }

    if (seen.previous > 0) {
      previousTotals.customers += 1;

      if (seen.firstDay < previous.fromDay || seen.previous > 1) {
        previousTotals.returningCustomers += 1;
      }
    }
  }

  return days;
}

/* What one variant sold in the range, with the names its lines carry. */
interface VariantSold {
  productId: string;
  productTitle: string;
  variantTitle: string;
  units: number;
}

/* What the lines of a range add up to, by product and by variant. */
interface LinesRead {
  products: Map<string, ProductTotal>;
  variants: Map<string, VariantSold>;
}

/*
 * Reads the lines once. Units go into totals and previousTotals, and the
 * lines of the range are added up by product and by variant.
 */
function readLines(
  lines: LineFact[],
  range: DayRange,
  previous: DayRange,
  totals: RangeTotals,
  previousTotals: RangeTotals,
): LinesRead {
  const products = new Map<string, ProductTotal>();
  const variants = new Map<string, VariantSold>();

  for (const line of lines) {
    if (inRange(line.day, range)) {
      totals.units += line.quantity;

      const product = products.get(line.productId);

      if (product === undefined) {
        products.set(line.productId, {
          productId: line.productId,
          productTitle: line.productTitle,
          units: line.quantity,
          cents: line.amountCents,
        });
      } else {
        product.units += line.quantity;
        product.cents += line.amountCents;
      }

      const variant = variants.get(line.variantId);

      if (variant === undefined) {
        variants.set(line.variantId, {
          productId: line.productId,
          productTitle: line.productTitle,
          variantTitle: line.variantTitle,
          units: line.quantity,
        });
      } else {
        variant.units += line.quantity;
      }
    } else if (inRange(line.day, previous)) {
      previousTotals.units += line.quantity;
    }
  }

  return { products, variants };
}

/* Reads the carts once: the carts started and the ones that became an order, in each range. */
function readCarts(
  carts: CartFact[],
  range: DayRange,
  previous: DayRange,
  totals: RangeTotals,
  previousTotals: RangeTotals,
): void {
  for (const each of carts) {
    if (inRange(each.day, range)) {
      totals.carts += each.carts;
      totals.cartsOrdered += each.ordered;
    } else if (inRange(each.day, previous)) {
      previousTotals.carts += each.carts;
      previousTotals.cartsOrdered += each.ordered;
    }
  }
}

/** Revenue of a range in whole cents: its orders' totals less their refunds. */
export function revenueOf(orders: OrderFact[], range: DayRange): number {
  let cents = 0;

  for (const order of orders) {
    if (inRange(order.day, range)) {
      cents += netRevenueOf(order);
    }
  }

  return cents;
}

/** How many orders were paid in a range. */
export function orderCountOf(orders: OrderFact[], range: DayRange): number {
  let count = 0;

  for (const order of orders) {
    if (inRange(order.day, range)) {
      count += 1;
    }
  }

  return count;
}

/** Revenue over orders, rounded to a cent. Null with no order. */
export function averageOrderValueOf(revenueCents: number, orders: number): number | null {
  return orders > 0 ? Math.round(revenueCents / orders) : null;
}

/** The units on the lines of a range's orders. */
export function unitsSoldOf(lines: LineFact[], range: DayRange): number {
  let units = 0;

  for (const line of lines) {
    if (inRange(line.day, range)) {
      units += line.quantity;
    }
  }

  return units;
}

/**
 * Of the carts started in a range, the share that became an order, from 0
 * to 1. Null when no cart was started.
 */
export function conversionOf(carts: CartFact[], range: DayRange): number | null {
  const totals = noTotals();

  readCarts(carts, range, NO_DAYS, totals, noTotals());

  return shareOf(totals.cartsOrdered, totals.carts);
}

/**
 * Of the customers with an order in a range, the share who are returning,
 * from 0 to 1. A customer is returning when an order of theirs in the range
 * was not their first: the rows hold an earlier order of theirs before the
 * range, or two in it. Pass the orders from before the range too. Null when
 * no customer ordered in the range.
 */
export function returningShareOf(orders: OrderFact[], range: DayRange): number | null {
  const totals = noTotals();

  readOrders(orders, range, NO_DAYS, totals, noTotals());

  return shareOf(totals.returningCustomers, totals.customers);
}

/** Revenue and orders of each day of a range, the oldest first. A day with no order has zeros. */
export function revenueByDayOf(orders: OrderFact[], range: DayRange): DayTotal[] {
  return readOrders(orders, range, NO_DAYS, noTotals(), noTotals());
}

/* The days of a range added up by month, the oldest first. */
function monthsOf(days: DayTotal[]): MonthTotal[] {
  const months: MonthTotal[] = [];
  let current: MonthTotal | null = null;

  for (const each of days) {
    const month = monthOf(each.day);

    if (current === null || current.month !== month) {
      current = { month, fromDay: each.day, toDay: each.day, cents: 0, orders: 0 };
      months.push(current);
    }

    current.toDay = each.day;
    current.cents += each.cents;
    current.orders += each.orders;
  }

  return months;
}

/**
 * Revenue and orders of each month a range touches, the oldest first. A
 * month the range holds part of counts that part alone.
 */
export function revenueByMonthOf(orders: OrderFact[], range: DayRange): MonthTotal[] {
  return monthsOf(revenueByDayOf(orders, range));
}

/*
 * Products in order: the highest revenue or the most units first, then the
 * other, then the name, then the id, so no two products share a place.
 */
function sortProducts(products: Iterable<ProductTotal>, by: TopBy): ProductTotal[] {
  const sorted = [...products];

  sorted.sort((a, b) => {
    const first = by === TopBy.Revenue ? b.cents - a.cents : b.units - a.units;
    const second = by === TopBy.Revenue ? b.units - a.units : b.cents - a.cents;

    return first
      || second
      || a.productTitle.localeCompare(b.productTitle)
      || a.productId.localeCompare(b.productId);
  });

  return sorted;
}

/**
 * The products sold in a range, the highest revenue or the most units
 * first. A product's revenue is the amounts of its lines: shipping, tax and
 * refunds are not in it. With a limit, at most that many.
 */
export function topProductsOf(
  lines: LineFact[],
  range: DayRange,
  by: TopBy,
  limit?: number,
): ProductTotal[] {
  const read = readLines(lines, range, NO_DAYS, noTotals(), noTotals());
  const sorted = sortProducts(read.products.values(), by);

  return limit === undefined ? sorted : sorted.slice(0, limit);
}

/*
 * Sell-through of every variant with a stock row or a sale, the highest
 * rate first, then the most units sold. A variant that sold with no stock
 * row has nothing on hand and no SKU.
 */
function sellThroughFrom(variants: Map<string, VariantSold>, stock: StockFact[]): SellThrough[] {
  const rows: SellThrough[] = [];
  const stocked = new Set<string>();

  for (const each of stock) {
    const sold = variants.get(each.variantId);
    const unitsSold = sold?.units ?? 0;
    const onHand = Math.max(each.onHand, 0);

    stocked.add(each.variantId);
    rows.push({
      variantId: each.variantId,
      productId: each.productId ?? sold?.productId ?? null,
      productTitle: each.productTitle,
      variantTitle: each.variantTitle,
      sku: each.sku,
      unitsSold,
      onHand,
      rate: shareOf(unitsSold, unitsSold + onHand),
    });
  }

  for (const [variantId, sold] of variants) {
    if (!stocked.has(variantId)) {
      rows.push({
        variantId,
        productId: sold.productId,
        productTitle: sold.productTitle,
        variantTitle: sold.variantTitle,
        sku: "",
        unitsSold: sold.units,
        onHand: 0,
        rate: shareOf(sold.units, sold.units),
      });
    }
  }

  rows.sort((a, b) => {
    return (b.rate ?? -1) - (a.rate ?? -1)
      || b.unitsSold - a.unitsSold
      || a.productTitle.localeCompare(b.productTitle)
      || a.variantTitle.localeCompare(b.variantTitle)
      || a.variantId.localeCompare(b.variantId);
  });

  return rows;
}

/**
 * How much of each variant's stock sold in a range: units sold in the range
 * over units sold plus units on hand now, from 0 to 1. The highest rate is
 * first. The rate is null for a variant with no sale and nothing on hand.
 */
export function sellThroughOf(
  lines: LineFact[],
  stock: StockFact[],
  range: DayRange,
): SellThrough[] {
  const read = readLines(lines, range, NO_DAYS, noTotals(), noTotals());

  return sellThroughFrom(read.variants, stock);
}

/** The variants at or below their low stock level, the fewest available first. */
export function lowStockOf(stock: StockFact[]): StockFact[] {
  const low = stock.filter((each) => each.available <= each.lowStockAt);

  low.sort((a, b) => {
    return a.available - b.available
      || a.productTitle.localeCompare(b.productTitle)
      || a.variantTitle.localeCompare(b.variantTitle)
      || a.variantId.localeCompare(b.variantId);
  });

  return low;
}

/** The six headline numbers, each beside the same number of the range before. */
export function statsOf(totals: RangeTotals, previous: RangeTotals): StoreStats {
  return {
    revenue: statOf(totals.revenueCents, previous.revenueCents),
    orders: statOf(totals.orders, previous.orders),
    averageOrderValue: statOf(
      averageOrderValueOf(totals.revenueCents, totals.orders),
      averageOrderValueOf(previous.revenueCents, previous.orders),
    ),
    unitsSold: statOf(totals.units, previous.units),
    conversion: statOf(
      shareOf(totals.cartsOrdered, totals.carts),
      shareOf(previous.cartsOrdered, previous.carts),
    ),
    returningShare: statOf(
      shareOf(totals.returningCustomers, totals.customers),
      shareOf(previous.returningCustomers, previous.customers),
    ),
  };
}

/**
 * Every number of the overview page for a range, with each headline number
 * of the days just before it. The orders, the lines and the carts are each
 * read once. For the returning customers of both ranges to be right, the
 * orders go back before the range before.
 */
export function summaryOf(facts: StoreFacts, range: DayRange): StoreSummary {
  const previous = previousRangeOf(range);
  const totals = noTotals();
  const previousTotals = noTotals();

  const days = readOrders(facts.orders, range, previous, totals, previousTotals);
  const read = readLines(facts.lines, range, previous, totals, previousTotals);

  readCarts(facts.carts, range, previous, totals, previousTotals);

  return {
    range,
    previous,
    totals,
    previousTotals,
    stats: statsOf(totals, previousTotals),
    days,
    months: monthsOf(days),
    topByRevenue: sortProducts(read.products.values(), TopBy.Revenue),
    topByUnits: sortProducts(read.products.values(), TopBy.Units),
    sellThrough: sellThroughFrom(read.variants, facts.stock),
    lowStock: lowStockOf(facts.stock),
  };
}
