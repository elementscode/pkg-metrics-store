/** What a person can do in the store metrics. The app's authorize hook is given one. */
export enum MetricsStoreAction {
  /** Open the overview page and read every number on it. */
  Read,
}

/** A calendar day, written "2026-12-22". */
export type Day = string;

/** A calendar month, written "2026-12". */
export type Month = string;

/**
 * One paid order, as the app's `orders` hook returns it. An order that was
 * never paid is not a row. Amounts are whole cents.
 */
export interface OrderFact {
  id: string;

  /** The day the order was paid. */
  day: Day;

  /** What identifies the customer across orders: the email of the order. */
  customerKey: string;

  /**
   * The day of the customer's first paid order, which can be before the
   * days the hook was asked for. A customer is returning in a range when
   * this day is before it. Left out, the customer's first order is the
   * earliest of the rows returned.
   */
  firstDay?: Day;

  /** What the customer paid: subtotal, shipping and tax together. */
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;

  /** What was paid back, or 0. */
  refundedCents: number;
}

/** One line of a paid order, as the app's `lines` hook returns it. */
export interface LineFact {
  orderId: string;

  /** The day the order was paid. */
  day: Day;
  variantId: string;
  productId: string;
  productTitle: string;

  /** The variant's name, such as "5.5 qt / Moss", or "" for a product with no options. */
  variantTitle: string;
  quantity: number;

  /** The line's price times its quantity, in whole cents. */
  amountCents: number;
}

/** The carts started on one day, as the app's `carts` hook returns them. */
export interface CartFact {
  day: Day;

  /** How many carts were started that day. */
  carts: number;

  /** How many of those carts became an order. */
  ordered: number;
}

/** The stock of one variant now, as the app's `stock` hook returns it. */
export interface StockFact {
  variantId: string;

  /**
   * The variant's product. With it, the variant's row on the overview
   * page links to the product, at the address the page's links give.
   */
  productId?: string;
  productTitle: string;
  variantTitle: string;
  sku: string;

  /** Units in the building. */
  onHand: number;

  /** Units a customer can buy: on hand less what open orders hold. */
  available: number;

  /** At this many available units or fewer, the variant is low. */
  lowStockAt: number;
}

/** The ranges the overview page offers. The value is the `?range=` of its link. */
export enum MetricsRange {
  /** The 30 days that end on the last day. */
  Days30 = 30,

  /** The 90 days that end on the last day. */
  Days90 = 90,

  /** The month of the last day and the 11 months before it. */
  Months12 = 365,
}

/** What one point of a chart adds up. */
export enum Bucket {
  Day = "day",
  Month = "month",
}

/** A run of days, both ends counted. */
export interface DayRange {
  fromDay: Day;
  toDay: Day;
}

/**
 * One number of the page with the same number of the previous range.
 * `value` and `previous` are null when the number cannot be worked out,
 * such as an average order value with no order. `change` is value less
 * previous, or null when either is null.
 */
export interface Stat {
  value: number | null;
  previous: number | null;
  change: number | null;
}

/** The totals of one range, before any rate is worked out. */
export interface RangeTotals {
  /** Order totals less refunds, in whole cents. */
  revenueCents: number;
  orders: number;

  /** Units on the lines of the range's orders. */
  units: number;

  /** Carts started in the range. */
  carts: number;

  /** Carts started in the range that became an order. */
  cartsOrdered: number;

  /** Customers with an order in the range. */
  customers: number;

  /** Customers with an order in the range who had ordered before it, or ordered twice in it. */
  returningCustomers: number;
}

/** One day of revenue and orders. */
export interface DayTotal {
  day: Day;

  /** Order totals less refunds, in whole cents. */
  cents: number;
  orders: number;
}

/** One month of revenue and orders. */
export interface MonthTotal {
  month: Month;

  /** The first day of the month that is in the range. */
  fromDay: Day;

  /** The last day of the month that is in the range. */
  toDay: Day;

  /** Order totals less refunds, in whole cents. */
  cents: number;
  orders: number;
}

/** What one product sold in a range. */
export interface ProductTotal {
  productId: string;
  productTitle: string;
  units: number;

  /** The amounts of its lines, in whole cents. Shipping, tax and refunds are not in it. */
  cents: number;
}

/** How top products are ordered. */
export enum TopBy {
  Revenue = "revenue",
  Units = "units",
}

/** How much of a variant's stock sold in a range. */
export interface SellThrough {
  variantId: string;

  /**
   * The variant's product, from its stock row or else from its lines. Null
   * when neither names one.
   */
  productId: string | null;
  productTitle: string;
  variantTitle: string;
  sku: string;

  /** Units sold in the range. */
  unitsSold: number;

  /** Units in the building now. */
  onHand: number;

  /** Units sold over units sold plus on hand, from 0 to 1. Null when both are zero. */
  rate: number | null;
}

/** The six headline numbers of the overview page. */
export interface StoreStats {
  /** Order totals less refunds, in whole cents. */
  revenue: Stat;
  orders: Stat;

  /** Revenue over orders, in whole cents. Null with no order. */
  averageOrderValue: Stat;
  unitsSold: Stat;

  /** Carts that became an order over carts started, from 0 to 1. Null with no cart. */
  conversion: Stat;

  /** Returning customers over customers, from 0 to 1. Null with no customer. */
  returningShare: Stat;
}

/** The rows the four hooks return, which every number is worked out from. */
export interface StoreFacts {
  orders: OrderFact[];
  lines: LineFact[];
  carts: CartFact[];
  stock: StockFact[];
}

/** Every number of the overview page for one range. */
export interface StoreSummary {
  range: DayRange;

  /** The days just before the range, as many as the range has. */
  previous: DayRange;
  totals: RangeTotals;
  previousTotals: RangeTotals;
  stats: StoreStats;

  /** Each day of the range, the oldest first. A day with no order has zeros. */
  days: DayTotal[];

  /** Each month the range touches, the oldest first. */
  months: MonthTotal[];

  /** Every product sold in the range, the highest revenue first. */
  topByRevenue: ProductTotal[];

  /** Every product sold in the range, the most units first. */
  topByUnits: ProductTotal[];

  /** Every variant with stock or a sale in the range, the highest rate first. */
  sellThrough: SellThrough[];

  /** The variants at or below their low stock level, the fewest available first. */
  lowStock: StockFact[];
}

/** One point of the revenue chart. */
export interface RevenuePoint {
  /** What the axis and the tooltip call the point, such as "Dec 1" or "Dec 26". */
  label: string;

  /** The day of the point, or the first day of its month. */
  day: Day;

  /** Revenue in whole cents. */
  cents: number;

  /**
   * Where a click on the point goes, when it is this page on other days: a
   * query such as "?range=30&end=2026-05-31". Left out, the chart's
   * `dayLink` gives the link for the point's day.
   */
  href?: string;
}

/** One bar of the orders chart. */
export interface OrdersPoint {
  /** What the axis and the tooltip call the bar. */
  label: string;

  /** The day of the bar, or the first day of its month. */
  day: Day;
  orders: number;

  /**
   * Where a click on the bar goes, when it is this page on other days: a
   * query such as "?range=30&end=2026-05-31". Left out, the chart's
   * `dayLink` gives the link for the bar's day.
   */
  href?: string;
}
