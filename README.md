# @elements/metrics-store

Store metrics for an app that sells products: revenue, orders, average order
value, units sold, cart conversion, returning customers, top products,
sell-through and low stock, with one page that shows them and three chart
templates an app can draw on a page of its own. The package has no table and
imports no other catalog package. The app passes four functions that return
rows, and every number is worked out from those rows.

## Definitions

- **Revenue** is the totals of the paid orders of a range less their refunds.
  A total holds shipping and tax.
- **Orders** counts the paid orders of a range. An order that was paid back in
  full is still an order.
- **Average order value** is revenue over orders, rounded to a cent.
- **Units sold** is the quantities on the lines of the range's orders.
- **Conversion** is, of the carts started in a range, the share that became an
  order.
- **Returning customers** is, of the customers with an order in a range, the
  share whose order was not their first: they have an order before the range,
  or two in it. A customer is a `customerKey`.
- **Top products** adds the lines of the range by product. A product's revenue
  is the amounts of its lines, before shipping, tax and refunds.
- **Sell-through** of a variant is units sold in the range over units sold
  plus units on hand now.
- **Low stock** lists the variants whose `available` is at or below their
  `lowStockAt`.
- **Change** compares a number with the same number of the days just before
  the range, as many days as the range has.

A range is 30 days, 90 days or 12 months, and ends on a day. 12 months is the
month of the last day and the 11 months before it, from the first of the
month. A day is a UTC day, `"2026-12-22"`.

## Configure

```ts
// setup/packages.ts
import * as metricsStore from "@elements/metrics-store";

metricsStore.configure(config.metricsStore, {
  authorize: (action) => {
    switch (action) {
      case metricsStore.MetricsStoreAction.Read:
        requireStaff();

        return true;
    }

    return false;
  },
  orders: (fromDay, toDay) => paidOrders(fromDay, toDay),
  lines: (fromDay, toDay) => paidLines(fromDay, toDay),
  carts: (fromDay, toDay) => cartsByDay(fromDay, toDay),
  stock: () => stockNow(),
});
```

Options, from the app's `config.jsoc`:

| Option | Type | Default | What it sets |
|---|---|---|---|
| `path` | `string` | `"/metrics"` | Where the app routes the overview page. The range switch links to it. |
| `currency` | `string` | `"USD"` | The currency every amount is written in. |
| `productPath` | `string` | `""` | The start of the link to a product's editor, such as `"/products/"`. The product's id is added to its end. Empty, a product's name is plain text. |
| `orderDayPath` | `string` | `""` | The start of the link to one day's orders, such as `"/orders?day="`. The day is added to its end. Empty, a click on a day does nothing. |

Hooks. Each may be async, and the package waits for it. The package calls
each hook in one function, and that function is an `Async` function behind a
`@redirect` build tag: `authorize` runs `authorizeAsync`, and `orderRows`,
`lineRows`, `cartRows` and `stockRows` run `orderRowsAsync`, `lineRowsAsync`,
`cartRowsAsync` and `stockRowsAsync`. The build awaits every call, up to the
route.

| Hook | Type | What it does |
|---|---|---|
| `authorize` | `(action: MetricsStoreAction) => boolean \| Promise<boolean>` | Returns `true` to allow the action. Anything else refuses with a `ForbiddenError`: `false`, no return value, or no hook passed. An error the hook throws itself, such as an `AuthError` that sends a signed-out person to sign in, is passed on unchanged. |
| `orders` | `(fromDay: string, toDay: string) => OrderFact[] \| Promise<OrderFact[]>` | The paid orders whose paid day is in the days given: `{ id, day, customerKey, totalCents, subtotalCents, shippingCents, taxCents, refundedCents }`. |
| `lines` | `(fromDay: string, toDay: string) => LineFact[] \| Promise<LineFact[]>` | The lines of those orders: `{ orderId, day, variantId, productId, productTitle, variantTitle, quantity, amountCents }`. |
| `carts` | `(fromDay: string, toDay: string) => CartFact[] \| Promise<CartFact[]>` | One row a day: `{ day, carts, ordered }`. |
| `stock` | `() => StockFact[] \| Promise<StockFact[]>` | Every variant now: `{ variantId, productId?, productTitle, variantTitle, sku, onHand, available, lowStockAt }`. With `productId` and the `productPath` option, the variant's row in the sell-through and low stock tables links to the product. |

The page calls each hook once. It asks for the orders from `FIRST_DAY`
(`"1970-01-01"`) to the last day of the range, because a returning customer is
known by an earlier order. It asks for the lines and the carts from the first
day of the range before to the last day of the range. The rows can come in any
order, and each list is read once.

| `MetricsStoreAction` | Guards |
|---|---|
| `Read` | The overview page's `load`. |

## Functions

Server functions, which call the hooks:

| Function | Returns |
|---|---|
| `storeSummary(range?: MetricsRange, end?: Day)` | `StoreSummary`: every number below for a range that ends on a day. 30 days ending today when left out. |
| `storeFacts(range: DayRange)` | `StoreFacts`: the rows of the four hooks for a range and the range before. |
| `today()` | Today as a UTC day. |

Pure functions, which take rows:

| Function | Returns |
|---|---|
| `rangeOf(range: MetricsRange, end: Day)` | `DayRange`: the first and last day of a range. |
| `previousRangeOf(range: DayRange)` | `DayRange`: the days just before, as many as the range has. |
| `netRevenueOf(order)` | An order's total less its refunds, in cents. |
| `revenueOf(orders, range)` | Revenue of a range, in cents. |
| `orderCountOf(orders, range)` | The orders of a range. |
| `averageOrderValueOf(revenueCents, orders)` | Revenue over orders in cents, or null with no order. |
| `unitsSoldOf(lines, range)` | The units on the lines of a range. |
| `conversionOf(carts, range)` | Carts ordered over carts started, 0 to 1, or null with no cart. |
| `returningShareOf(orders, range)` | Returning customers over customers, 0 to 1, or null with no customer. Pass the orders before the range too. |
| `revenueByDayOf(orders, range)` | `DayTotal[]`: `{ day, cents, orders }` for every day of the range. |
| `revenueByMonthOf(orders, range)` | `MonthTotal[]`: `{ month, fromDay, toDay, cents, orders }` for every month the range touches. |
| `topProductsOf(lines, range, by: TopBy, limit?)` | `ProductTotal[]`: `{ productId, productTitle, units, cents }`, the highest first. |
| `sellThroughOf(lines, stock, range)` | `SellThrough[]`: `{ variantId, productId, productTitle, variantTitle, sku, unitsSold, onHand, rate }`, the highest rate first. |
| `lowStockOf(stock)` | `StockFact[]`: the low variants, the fewest available first. |
| `statOf(value, previous)` | `Stat`: `{ value, previous, change }`. |
| `statsOf(totals, previousTotals)` | `StoreStats`: the six headline numbers as `Stat`s. |
| `summaryOf(facts: StoreFacts, range: DayRange)` | `StoreSummary`: all of the above for a range and the range before, with each list read once. |
| `addDays`, `addMonths`, `dayOf`, `monthOf`, `daysIn`, `isDay` | Calendar arithmetic on `"2026-12"` and `"2026-12-22"`. |

## Templates

| Import | Tag | Attributes |
|---|---|---|
| `@elements/metrics-store/templates/revenue-chart` | `<RevenueChart>` | `points: { label: string; day: string; cents: number; href?: string }[]`, `dayPath: string = ""`, `currency: string = "USD"`, `label: string = "Revenue"` |
| `@elements/metrics-store/templates/orders-chart` | `<OrdersChart>` | `points: { label: string; day: string; orders: number; href?: string }[]`, `dayPath: string = ""`, `label: string = "Orders"` |
| `@elements/metrics-store/templates/top-products` | `<TopProducts>` | `products: { productId: string; productTitle: string; units: number; cents: number }[]`, `by: "revenue" \| "units" = "revenue"`, `productPath: string = ""`, `currency: string = "USD"`, `label: string = "Top products"` |

A click on a point or a bar of the first two opens `dayPath` with the point's
day added to its end, or the point's own `href` when it has one. With neither,
a click does nothing.

`<TopProducts>` is a list with one row for each product: the product's whole
name, which wraps when it is long, its amount, and a bar whose length is the
product's share of the largest amount in the list. With a `productPath` the
name is a link to `productPath` with the product's id added to its end. With
none the name is plain text. It draws the products in the order given, so pass
the highest first. The row types are `RevenuePoint`, `OrdersPoint` and
`ProductTotal` in `@elements/metrics-store/models`.

## Pages

| Folder | Tag | Data type | Route in an app | Menu label | Icon | `load` checks |
|---|---|---|---|---|---|---|
| `pages/overview` | `<Overview>` | `OverviewData` | `<path>` | Metrics | `trending-up` | `MetricsStoreAction.Read` |

`load` reads `?range=30`, `?range=90` or `?range=365` (30 days, 90 days or 12
months; anything else is 30 days) and `?end=2026-11-30`, the last day of the
range (today when left out or not a day). 30 and 90 days are drawn by day, and
12 months by month. A click on a month opens the page on the 30 days that end
on that month's last day.

The page's header is `PageHeader` from `@elements/ui` with the range switch in
its actions. Each of the six numbers is written beside its change from the days
before. A change that cannot be worked out, because the days before have
nothing to compare with or a rate is missing, is written "Change unknown
against the 30 days before" and never as 0%.

```ts
// app/pages/metrics/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-store/pages/overview";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({ data: load(req, res) });
}
```

```ehtml
// app/pages/metrics/template.ehtml
import type { OverviewData } from "@elements/metrics-store/pages/overview";
import { Overview } from "@elements/metrics-store/pages/overview/template";

<html lang="en" (data: OverviewData)>
  <head>
    <title>{data.title}</title>
  </head>
  <body>
    <Overview {data} />
  </body>
</html>
```
