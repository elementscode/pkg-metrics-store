import { Request, Response } from "@elements/app";
import { authorize, metricsStoreOptions } from "../../configure";
import { monthName, shortDay } from "../../format";
import { daysIn, isDay, rangeOf, sellingBy, summaryOf, uncompared } from "../../metrics";
import {
  Bucket,
  Day,
  DayRange,
  MetricsRange,
  MetricsStoreAction,
  OrdersPoint,
  ProductTotal,
  RangeTotals,
  RevenuePoint,
  SellThrough,
  StockFact,
  StoreStats,
  StoreSummary,
} from "../../models";
import { storeFacts, today } from "../../services";

/** How many products each top products chart shows. */
const TOP_PRODUCTS = 8;

/** How many rows the sell-through and the low stock tables show. */
const TABLE_ROWS = 10;

/** One choice of the range switch. */
export interface RangeChoice {
  range: MetricsRange;
  label: string;

  /** The link that opens the page on this range: a query, such as "?range=90". */
  href: string;

  /** True for the range the page shows. */
  active: boolean;
}

/** What the overview page shows, as its load function returns it. */
export interface OverviewData {
  /**
   * The page's title, which the template writes as its h1 and the app
   * writes in its <title>. An app that names the page otherwise in its menu
   * sets it on the data it passes to the template.
   */
  title: string;

  currency: string;
  range: MetricsRange;
  choices: RangeChoice[];

  /** The days the numbers count. */
  days: DayRange;

  /** The days each change is measured against. */
  previous: DayRange;

  /** How the range before is named in a change: "the 30 days before". */
  before: string;

  /** A point of the charts is a day, or a month for the 12 month range. */
  bucket: Bucket;
  stats: StoreStats;
  totals: RangeTotals;
  revenue: RevenuePoint[];
  orders: OrdersPoint[];

  /** The products with the highest revenue, at most eight. */
  topByRevenue: ProductTotal[];

  /** The products with the most units sold, at most eight. */
  topByUnits: ProductTotal[];

  /** The ten variants with the highest sell-through. */
  sellThrough: SellThrough[];

  /** The ten low variants with the fewest available. */
  lowStock: StockFact[];

  /** How many variants are at or below their low stock level. */
  lowStockCount: number;
}

/**
 * The links of the overview page, which the app's wrapper template passes
 * as `links`. product returns the address of the app's page for one
 * product, given the product's id. orderDay returns the address of the
 * app's list of the orders of one day, given the day as "2026-12-01". An
 * app with no page for a product passes null as product, and a product's
 * name is then text with no link. An app with no list of a day's orders
 * passes null as orderDay, and a click on a day of a chart then opens
 * nothing.
 */
export interface OverviewLinks {
  product: ((id: string) => string) | null;
  orderDay: ((day: string) => string) | null;
}

const LABELS: [MetricsRange, string][] = [
  [MetricsRange.Days30, "30 days"],
  [MetricsRange.Days90, "90 days"],
  [MetricsRange.Months12, "12 months"],
];

/* The range a `?range=` names. Anything else is 30 days. */
function rangeFrom(value: unknown): MetricsRange {
  switch (String(value)) {
    case "90":
      return MetricsRange.Days90;

    case "365":
      return MetricsRange.Months12;

    default:
      return MetricsRange.Days30;
  }
}

/* The links of the range switch: each a query on the address the browser
   is at. A page opened on a last day keeps that day. */
function choicesOf(active: MetricsRange, end: Day | null): RangeChoice[] {
  const suffix = end === null ? "" : `&end=${end}`;

  return LABELS.map(([range, label]) => {
    return { range, label, href: `?range=${range}${suffix}`, active: range === active };
  });
}

/*
 * The points of the two charts. A day's link comes from the page's links.
 * A month opens this page on the 30 days that end on the month's last day
 * in the range, with a query on the address the browser is at.
 */
function pointsOf(summary: StoreSummary, bucket: Bucket): { revenue: RevenuePoint[]; orders: OrdersPoint[] } {
  const revenue: RevenuePoint[] = [];
  const orders: OrdersPoint[] = [];

  if (bucket === Bucket.Month) {
    for (const each of summary.months) {
      const label = monthName(each.month);
      const href = `?range=${MetricsRange.Days30}&end=${each.toDay}`;

      revenue.push({ label, day: each.fromDay, cents: each.cents, href });
      orders.push({ label, day: each.fromDay, orders: each.orders, href });
    }

    return { revenue, orders };
  }

  for (const each of summary.days) {
    const label = shortDay(each.day);

    revenue.push({ label, day: each.day, cents: each.cents });
    orders.push({ label, day: each.day, orders: each.orders });
  }

  return { revenue, orders };
}

/**
 * Loads the overview page: revenue, orders, average order value, units
 * sold, conversion and returning customers, each against the range before,
 * with revenue and orders by day or month, the top products, sell-through
 * and low stock. Each of the app's four hooks is called once.
 *
 * `?range=30`, `?range=90` or `?range=365` picks 30 days, 90 days or 12
 * months. `?end=2026-11-30` ends the range on that day, and left out the
 * range ends today. It has a route's signature, so an app's route passes
 * its own req and res.
 *
 * @server
 */
export default function load(req: Request, res: Response): OverviewData {
  authorize(MetricsStoreAction.Read);

  const options = metricsStoreOptions();
  const range = rangeFrom(req.query?.range);
  const asked = req.query?.end;
  const end = typeof asked === "string" && isDay(asked) ? asked : null;
  const days = rangeOf(range, end ?? today());
  const facts = storeFacts(days);
  const summary = summaryOf(facts, days);

  // A store that opened part way through the range before has no number
  // to compare with, so its cards give no percentage.
  const stats = sellingBy(facts.orders, summary.previous) ? summary.stats : uncompared(summary.stats);
  const bucket = range === MetricsRange.Months12 ? Bucket.Month : Bucket.Day;
  const points = pointsOf(summary, bucket);

  return {
    title: "Store Metrics",
    currency: options.currency,
    range,
    choices: choicesOf(range, end),
    days,
    previous: summary.previous,
    before: `the ${daysIn(days)} days before`,
    bucket,
    stats,
    totals: summary.totals,
    revenue: points.revenue,
    orders: points.orders,
    topByRevenue: summary.topByRevenue.slice(0, TOP_PRODUCTS),
    topByUnits: summary.topByUnits.slice(0, TOP_PRODUCTS),
    sellThrough: summary.sellThrough.filter((each) => each.rate !== null).slice(0, TABLE_ROWS),
    lowStock: summary.lowStock.slice(0, TABLE_ROWS),
    lowStockCount: summary.lowStock.length,
  };
}
