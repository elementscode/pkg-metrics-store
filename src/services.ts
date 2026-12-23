import { cartRows, lineRows, orderRows, stockRows } from "./configure";
import { dayOf, previousRangeOf, rangeOf, summaryOf } from "./metrics";
import { Day, DayRange, MetricsRange, StoreFacts, StoreSummary } from "./models";

/**
 * Each function here asks the app's hooks for rows and returns one result.
 * The math and each number's exact definition are in metrics.ts. Nothing
 * is written. A day is a UTC day, "2026-12-22". A day left out is today.
 */

/**
 * The day the orders are asked for from. A customer is returning when they
 * have an earlier order, so the orders hook is asked for every paid order
 * up to the last day of the range.
 */
export const FIRST_DAY: Day = "1970-01-01";

/**
 * Today as a UTC day.
 *
 * @server
 */
export function today(): Day {
  return dayOf(new Date());
}

/**
 * The rows a range's numbers are worked out from. Each hook is called once:
 * the orders from FIRST_DAY, the lines and the carts from the first day of
 * the range before, and the stock as it is now.
 *
 * @server
 */
export function storeFacts(range: DayRange): StoreFacts {
  const fromDay = previousRangeOf(range).fromDay;

  return {
    orders: orderRows(FIRST_DAY, range.toDay),
    lines: lineRows(fromDay, range.toDay),
    carts: cartRows(fromDay, range.toDay),
    stock: stockRows(),
  };
}

/**
 * Every number of the overview page for a range that ends on a day:
 * revenue, orders, average order value, units sold, conversion and
 * returning customers, each beside the range before, with the days, the
 * months, the top products, sell-through and low stock.
 *
 * @server
 */
export function storeSummary(
  range: MetricsRange = MetricsRange.Days30,
  end: Day = today(),
): StoreSummary {
  const days = rangeOf(range, end);

  return summaryOf(storeFacts(days), days);
}
