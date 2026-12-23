import { test, equal } from "@elements/app";
import { CARTS, FACTS, LINES, ORDERS, PREVIOUS, RANGE, STOCK } from "./fixtures";
import { changeTone, pointChange, relativeChange } from "./format";
import {
  addDays,
  addMonths,
  averageOrderValueOf,
  conversionOf,
  daysIn,
  isDay,
  lowStockOf,
  monthOf,
  netRevenueOf,
  orderCountOf,
  previousRangeOf,
  rangeOf,
  returningShareOf,
  revenueByDayOf,
  revenueByMonthOf,
  revenueOf,
  sellThroughOf,
  statOf,
  summaryOf,
  topProductsOf,
  unitsSoldOf,
} from "./metrics";
import { MetricsRange, TopBy } from "./models";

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
    equal(revenueOf(ORDERS, RANGE), 13500);
    equal(revenueOf(ORDERS, PREVIOUS), 12000);
    equal(revenueOf([], RANGE), 0);
  });

  test("an order that was paid back in full is still an order", () => {
    equal(orderCountOf(ORDERS, RANGE), 4);
    equal(orderCountOf(ORDERS, PREVIOUS), 2);
  });

  test("the average order value is revenue over orders, and null with no order", () => {
    equal(averageOrderValueOf(13500, 4), 3375);
    equal(averageOrderValueOf(1000, 3), 333);
    equal(averageOrderValueOf(0, 0), null);
  });

  test("revenue by day has every day of the range, the oldest first", () => {
    const days = revenueByDayOf(ORDERS, RANGE);

    equal(days.length, 10);
    equal(days[0], { day: "2026-06-11", cents: 4000, orders: 2 });
    equal(days[1], { day: "2026-06-12", cents: 0, orders: 0 });
    equal(days[4], { day: "2026-06-15", cents: 2000, orders: 1 });
    equal(days[9], { day: "2026-06-20", cents: 7500, orders: 1 });
  });

  test("the rows can come in any order", () => {
    const backwards = [...ORDERS].reverse();

    equal(revenueByDayOf(backwards, RANGE), revenueByDayOf(ORDERS, RANGE));
    equal(returningShareOf(backwards, RANGE), returningShareOf(ORDERS, RANGE));
  });

  test("revenue by month counts the part of a month the range holds", () => {
    const months = revenueByMonthOf(ORDERS, { fromDay: "2026-05-20", toDay: "2026-06-20" });

    equal(months, [
      { month: "2026-05", fromDay: "2026-05-20", toDay: "2026-05-31", cents: 5000, orders: 1 },
      { month: "2026-06", fromDay: "2026-06-01", toDay: "2026-06-20", cents: 25500, orders: 6 },
    ]);
  });

  test("a month with no order is still a month of the range", () => {
    const months = revenueByMonthOf([], rangeOf(MetricsRange.Months12, "2026-12-23"));

    equal(months.length, 12);
    equal(months[0].month, "2026-01");
    equal(months[11], { month: "2026-12", fromDay: "2026-12-01", toDay: "2026-12-23", cents: 0, orders: 0 });
  });
});

test("units, carts and customers", () => {
  test("units sold adds the quantities of the range's lines", () => {
    equal(unitsSoldOf(LINES, RANGE), 11);
    equal(unitsSoldOf(LINES, PREVIOUS), 3);
  });

  test("conversion is the carts that became an order over the carts started", () => {
    equal(conversionOf(CARTS, RANGE), 0.5);
    equal(conversionOf(CARTS, PREVIOUS), 0.25);
    equal(conversionOf([], RANGE), null);
    equal(conversionOf([{ day: "2026-06-11", carts: 0, ordered: 0 }], RANGE), null);
  });

  test("a customer is returning with an order before the range or two in it", () => {
    // Ann ordered in May and Dan twice in the range. Cat is new.
    equal(returningShareOf(ORDERS, RANGE), 2 / 3);

    // Ann ordered in May. Bob is new.
    equal(returningShareOf(ORDERS, PREVIOUS), 0.5);
    equal(returningShareOf([], RANGE), null);
  });

  test("with no order before the range in the rows, a first order in it is new", () => {
    const inRange = ORDERS.filter((each) => each.day >= RANGE.fromDay);

    // Dan alone ordered twice.
    equal(returningShareOf(inRange, RANGE), 1 / 3);
  });
});

test("products and stock", () => {
  test("top products by revenue add the amounts of their lines", () => {
    equal(topProductsOf(LINES, RANGE, TopBy.Revenue), [
      { productId: "p1", productTitle: "Dutch Oven", units: 3, cents: 9000 },
      { productId: "p2", productTitle: "Linen Apron", units: 3, cents: 3000 },
      { productId: "p3", productTitle: "Oak Spoon", units: 5, cents: 2500 },
    ]);
  });

  test("top products by units break a tie by revenue", () => {
    const top = topProductsOf(LINES, RANGE, TopBy.Units);

    equal(top.map((each) => each.productId), ["p3", "p1", "p2"]);
  });

  test("a limit keeps the first products", () => {
    equal(topProductsOf(LINES, RANGE, TopBy.Revenue, 1).map((each) => each.productId), ["p1"]);
    equal(topProductsOf(LINES, { fromDay: "2025-01-01", toDay: "2025-01-31" }, TopBy.Revenue, 5), []);
  });

  test("sell-through is units sold over units sold plus units on hand", () => {
    const rows = sellThroughOf(LINES, STOCK, RANGE);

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

  test("the summary agrees with each function alone", () => {
    const summary = summaryOf(FACTS, RANGE);

    equal(summary.totals.revenueCents, revenueOf(ORDERS, RANGE));
    equal(summary.previousTotals.revenueCents, revenueOf(ORDERS, PREVIOUS));
    equal(summary.days, revenueByDayOf(ORDERS, RANGE));
    equal(summary.months, revenueByMonthOf(ORDERS, RANGE));
    equal(summary.topByRevenue, topProductsOf(LINES, RANGE, TopBy.Revenue));
    equal(summary.topByUnits, topProductsOf(LINES, RANGE, TopBy.Units));
    equal(summary.sellThrough, sellThroughOf(LINES, STOCK, RANGE));
    equal(summary.lowStock, lowStockOf(STOCK));
  });

  test("a store with no rows has zeros and no rates", () => {
    const summary = summaryOf({ orders: [], lines: [], carts: [], stock: [] }, RANGE);

    equal(summary.stats.revenue, { value: 0, previous: 0, change: 0 });
    equal(summary.stats.averageOrderValue, { value: null, previous: null, change: null });
    equal(summary.stats.conversion.value, null);
    equal(summary.stats.returningShare.value, null);
    equal(summary.days.length, 10);
    equal(summary.topByRevenue, []);
    equal(summary.sellThrough, []);
  });
});
