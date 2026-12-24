import { test, equal } from "@elements/app";
import { FACTS, ORDERS, PREVIOUS, RANGE, STOCK } from "./fixtures";
import { changeTone, pointChange, relativeChange } from "./format";
import {
  addDays,
  addMonths,
  averageOrderValueOf,
  dayOf,
  daysIn,
  isDay,
  lowStockOf,
  monthOf,
  netRevenueOf,
  previousRangeOf,
  rangeOf,
  sellingBy,
  uncompared,
  statOf,
  summaryOf,
} from "./metrics";
import { MetricsRange, StoreFacts } from "./models";

test("the day of a time is the day on the server's clock", () => {
  // Half past eleven at night on the server's clock is still that day,
  // in whatever time zone the server runs.
  equal(dayOf(new Date(2026, 11, 23, 23, 30)), "2026-12-23");
  equal(dayOf(new Date(2026, 11, 24, 0, 30)), "2026-12-24");
});

/* Facts with no row, for a test that passes one list alone. */
const NONE: StoreFacts = { orders: [], lines: [], carts: [], stock: [] };

test("calendar", () => {
  test("days and months are added across the end of a month and of a year", () => {
    equal(addDays("2026-12-31", 1), "2027-01-01");
    equal(addDays("2026-03-01", -1), "2026-02-28");
    equal(addMonths("2026-01", -1), "2025-12");
    equal(addMonths("2026-12", 2), "2027-02");
    equal(monthOf("2026-06-11"), "2026-06");
  });

  test("a range counts both of its ends", () => {
    equal(daysIn(RANGE), 10);
    equal(daysIn({ fromDay: "2026-06-11", toDay: "2026-06-11" }), 1);
  });

  test("only a day that exists is a day", () => {
    equal(isDay("2026-12-23"), true);
    equal(isDay("2026-02-30"), false);
    equal(isDay("2026-12"), false);
    equal(isDay("yesterday"), false);
  });
});

test("ranges", () => {
  test("30 and 90 days end on the last day and count it", () => {
    equal(rangeOf(MetricsRange.Days30, "2026-12-23"), { fromDay: "2026-11-24", toDay: "2026-12-23" });
    equal(rangeOf(MetricsRange.Days90, "2026-12-23"), { fromDay: "2026-09-25", toDay: "2026-12-23" });
    equal(daysIn(rangeOf(MetricsRange.Days90, "2026-12-23")), 90);
  });

  test("12 months start on the first day of the month eleven months back", () => {
    equal(rangeOf(MetricsRange.Months12, "2026-12-23"), { fromDay: "2026-01-01", toDay: "2026-12-23" });
    equal(rangeOf(MetricsRange.Months12, "2026-02-10"), { fromDay: "2025-03-01", toDay: "2026-02-10" });
  });

  test("a store that opened part way through a range was not selling by its start", () => {
    const order = (day: string, firstDay?: string) => ({
      id: day,
      day,
      customerKey: "a@example.test",
      firstDay,
      totalCents: 100,
      subtotalCents: 100,
      shippingCents: 0,
      taxCents: 0,
      refundedCents: 0,
    });
    const before = { fromDay: "2026-01-01", toDay: "2026-12-31" };

    // The first order of every customer is in October: the store opened then.
    equal(sellingBy([order("2026-11-02", "2026-10-20")] as never, before), false);

    // A customer who first ordered the year before: the store was open.
    equal(sellingBy([order("2026-11-02", "2025-06-01")] as never, before), true);

    // An order in the first tenth of the range.
    equal(sellingBy([order("2026-01-20", "2026-01-20")] as never, before), true);

    // Rows that do not say when a customer first ordered.
    equal(sellingBy([order("2026-11-02")] as never, before), true);
    equal(sellingBy([], before), false);

    const stat = { value: 5, previous: 1, change: 4 };
    const stats = {
      revenue: stat,
      orders: stat,
      averageOrderValue: stat,
      unitsSold: stat,
      conversion: stat,
      returningShare: stat,
    };

    equal(uncompared(stats).revenue, { value: 5, previous: null, change: null });
  });

  test("the range before has as many days and ends the day before", () => {
    equal(previousRangeOf(RANGE), PREVIOUS);

    const year = rangeOf(MetricsRange.Months12, "2026-12-23");
    const before = previousRangeOf(year);

    equal(before, { fromDay: "2025-01-09", toDay: "2025-12-31" });
    equal(daysIn(before), daysIn(year));
  });
});

test("revenue and orders", () => {
  test("the revenue of an order is its total less its refunds", () => {
    equal(netRevenueOf(ORDERS[1]), 9000);
    equal(netRevenueOf(ORDERS[4]), 0);
  });

  test("revenue counts the orders paid in the range alone", () => {
    const summary = summaryOf(FACTS, RANGE);

    equal(summary.totals.revenueCents, 13500);
    equal(summary.previousTotals.revenueCents, 12000);
    equal(summaryOf(NONE, RANGE).totals.revenueCents, 0);
  });

  test("an order that was paid back in full is still an order", () => {
    const summary = summaryOf(FACTS, RANGE);

    equal(summary.totals.orders, 4);
    equal(summary.previousTotals.orders, 2);
  });

  test("the average order value is revenue over orders, and null with no order", () => {
    equal(averageOrderValueOf(13500, 4), 3375);
    equal(averageOrderValueOf(1000, 3), 333);
    equal(averageOrderValueOf(0, 0), null);
  });

  test("revenue by day has every day of the range, the oldest first", () => {
    const days = summaryOf(FACTS, RANGE).days;

    equal(days.length, 10);
    equal(days[0], { day: "2026-06-11", cents: 4000, orders: 2 });
    equal(days[1], { day: "2026-06-12", cents: 0, orders: 0 });
    equal(days[4], { day: "2026-06-15", cents: 2000, orders: 1 });
    equal(days[9], { day: "2026-06-20", cents: 7500, orders: 1 });
  });

  test("the rows can come in any order", () => {
    const backwards = summaryOf({ ...FACTS, orders: [...ORDERS].reverse() }, RANGE);
    const forwards = summaryOf(FACTS, RANGE);

    equal(backwards.days, forwards.days);
    equal(backwards.stats.returningShare, forwards.stats.returningShare);
  });

  test("revenue by month counts the part of a month the range holds", () => {
    const months = summaryOf(FACTS, { fromDay: "2026-05-20", toDay: "2026-06-20" }).months;

    equal(months, [
      { month: "2026-05", fromDay: "2026-05-20", toDay: "2026-05-31", cents: 5000, orders: 1 },
      { month: "2026-06", fromDay: "2026-06-01", toDay: "2026-06-20", cents: 25500, orders: 6 },
    ]);
  });

  test("a month with no order is still a month of the range", () => {
    const months = summaryOf(NONE, rangeOf(MetricsRange.Months12, "2026-12-23")).months;

    equal(months.length, 12);
    equal(months[0].month, "2026-01");
    equal(months[11], { month: "2026-12", fromDay: "2026-12-01", toDay: "2026-12-23", cents: 0, orders: 0 });
  });
});

test("units, carts and customers", () => {
  test("units sold adds the quantities of the range's lines", () => {
    const summary = summaryOf(FACTS, RANGE);

    equal(summary.totals.units, 11);
    equal(summary.previousTotals.units, 3);
  });

  test("conversion is the carts that became an order over the carts started", () => {
    const summary = summaryOf(FACTS, RANGE);
    const empty = summaryOf({ ...NONE, carts: [{ day: "2026-06-11", carts: 0, ordered: 0 }] }, RANGE);

    equal(summary.stats.conversion.value, 0.5);
    equal(summary.stats.conversion.previous, 0.25);
    equal(summaryOf(NONE, RANGE).stats.conversion.value, null);
    equal(empty.stats.conversion.value, null);
  });

  test("a customer is returning with an order before the range or two in it", () => {
    const summary = summaryOf(FACTS, RANGE);

    // Ann ordered in May and Dan twice in the range. Cat is new.
    equal(summary.stats.returningShare.value, 2 / 3);

    // Ann ordered in May. Bob is new.
    equal(summary.stats.returningShare.previous, 0.5);
    equal(summaryOf(NONE, RANGE).stats.returningShare.value, null);
  });

  test("with no order before the range in the rows, a first order in it is new", () => {
    const inRange = ORDERS.filter((each) => each.day >= RANGE.fromDay);

    // Dan alone ordered twice.
    equal(summaryOf({ ...FACTS, orders: inRange }, RANGE).stats.returningShare.value, 1 / 3);
  });

  test("an order that carries its customer's first day counts an order before the rows", () => {
    const rows = ORDERS.filter((each) => each.day >= PREVIOUS.fromDay).map((each) => {
      return each.customerKey === "ann@example.com" ? { ...each, firstDay: "2026-05-20" } : each;
    });

    const summary = summaryOf({ ...FACTS, orders: rows }, RANGE);

    // Ann's order of May is not a row. Her rows say she first ordered then.
    equal(summary.stats.returningShare.value, 2 / 3);
    equal(summary.stats.returningShare.previous, 0.5);
  });
});

test("products and stock", () => {
  test("top products by revenue add the amounts of their lines", () => {
    equal(summaryOf(FACTS, RANGE).topByRevenue, [
      { productId: "p1", productTitle: "Dutch Oven", units: 3, cents: 9000 },
      { productId: "p2", productTitle: "Linen Apron", units: 3, cents: 3000 },
      { productId: "p3", productTitle: "Oak Spoon", units: 5, cents: 2500 },
    ]);
  });

  test("top products by units break a tie by revenue", () => {
    const top = summaryOf(FACTS, RANGE).topByUnits;

    equal(top.map((each) => each.productId), ["p3", "p1", "p2"]);
  });

  test("a range with no line has no top product", () => {
    equal(summaryOf(FACTS, { fromDay: "2025-01-01", toDay: "2025-01-31" }).topByRevenue, []);
  });

  test("sell-through is units sold over units sold plus units on hand", () => {
    const rows = summaryOf(FACTS, RANGE).sellThrough;

    equal(rows.map((each) => each.variantId), ["v4", "v2", "v3", "v1", "v5", "v6"]);

    // The Oak Spoon sold 5 and has no stock row.
    equal(rows[0], {
      variantId: "v4",
      productId: "p3",
      productTitle: "Oak Spoon",
      variantTitle: "",
      sku: "",
      unitsSold: 5,
      onHand: 0,
      rate: 1,
    });

    // The Linen Apron sold 3 and 9 are on hand.
    equal(rows[2].rate, 0.25);
    equal(rows[2].sku, "SKU-v3");

    // The apron's stock row names no product, so its lines do. The trivet has neither.
    equal(rows[2].productId, "p2");
    equal(rows[1].productId, "p1");
    equal(rows[4].productId, null);

    // The Dutch Oven in Moss sold 1 and 3 are on hand.
    equal(rows[3].rate, 0.25);

    // Nothing sold of the trivet, and the kettle has no sale and no stock.
    equal(rows[4].rate, 0);
    equal(rows[5].rate, null);
  });

  test("low stock lists the variants at or below their level, the fewest first", () => {
    equal(lowStockOf(STOCK).map((each) => each.variantId), ["v2", "v6", "v1"]);
    equal(lowStockOf([]), []);
  });
});

test("changes", () => {
  test("a change is the number less the number before", () => {
    equal(statOf(13500, 12000), { value: 13500, previous: 12000, change: 1500 });
    equal(statOf(2, 5), { value: 2, previous: 5, change: -3 });
  });

  test("a number that is missing on either side has no change", () => {
    equal(statOf(null, 5).change, null);
    equal(statOf(5, null).change, null);
  });

  test("a change is written as a percentage of the number before, with its sign", () => {
    const before = "the 30 days before";

    equal(relativeChange(statOf(13500, 12000), before), "+12.5% from the 30 days before");
    equal(relativeChange(statOf(9000, 12000), before), "-25.0% from the 30 days before");
    equal(relativeChange(statOf(12000, 12000), before), "0.0% from the 30 days before");
    equal(pointChange(statOf(0.5, 0.42), before), "+8.0 pts from the 30 days before");
    equal(changeTone(statOf(13500, 12000)), "good");
    equal(changeTone(statOf(9000, 12000)), "bad");
    equal(changeTone(statOf(12000, 12000)), "neutral");
  });

  test("a change that cannot be worked out is written as unknown, never as 0%", () => {
    const before = "the 30 days before";
    const unknown = "Change unknown against the 30 days before";

    // Nothing before: no percentage of zero exists.
    equal(relativeChange(statOf(13500, 0), before), unknown);
    equal(relativeChange(statOf(0, 0), before), unknown);

    // A number that is missing on either side.
    equal(relativeChange(statOf(null, 12000), before), unknown);
    equal(relativeChange(statOf(13500, null), before), unknown);
    equal(pointChange(statOf(null, 0.42), before), unknown);
    equal(pointChange(statOf(0.5, null), before), unknown);
    equal(changeTone(statOf(null, 0.42)), "neutral");
  });
});

test("summary", () => {
  test("the summary has each number of the range beside the range before", () => {
    const summary = summaryOf(FACTS, RANGE);

    equal(summary.range, RANGE);
    equal(summary.previous, PREVIOUS);
    equal(summary.stats.revenue, { value: 13500, previous: 12000, change: 1500 });
    equal(summary.stats.orders, { value: 4, previous: 2, change: 2 });
    equal(summary.stats.averageOrderValue, { value: 3375, previous: 6000, change: -2625 });
    equal(summary.stats.unitsSold, { value: 11, previous: 3, change: 8 });
    equal(summary.stats.conversion, { value: 0.5, previous: 0.25, change: 0.25 });
    equal(summary.stats.returningShare.value, 2 / 3);
    equal(summary.stats.returningShare.previous, 0.5);
  });

  test("a store with no rows has zeros and no rates", () => {
    const summary = summaryOf(NONE, RANGE);

    equal(summary.stats.revenue, { value: 0, previous: 0, change: 0 });
    equal(summary.stats.averageOrderValue, { value: null, previous: null, change: null });
    equal(summary.stats.conversion.value, null);
    equal(summary.stats.returningShare.value, null);
    equal(summary.days.length, 10);
    equal(summary.topByRevenue, []);
    equal(summary.sellThrough, []);
  });
});
