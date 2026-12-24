# @elements/metrics-store

Store metrics for an app that sells products: revenue, orders, average order
value, units sold, cart conversion, returning customers, top products,
sell-through and low stock, with one page that shows them and three chart
templates. The package has no table and imports no other catalog package. The
app passes four hooks that return rows, and the package computes every number
from those rows. Money is an integer number of cents, and a day is a calendar day
written `"2026-12-22"`.

## Integration

### Install

```bash Terminal
elements install @elements/metrics-store
```

### Config Keys

No key must be set. The one option, `currency`, has a working default, listed
under "Configuration".

### Setup

```ts setup/packages.ts
import { session } from "@elements/app";
import * as metricsStore from "@elements/metrics-store";

metricsStore.configure({}, {
  authorize: () => session.isLoggedIn(),
  orders: () => [],
  lines: () => [],
  carts: () => [],
  stock: () => [],
});
```

The page refuses every request without `authorize`, and throws an `Error`
that names the hook without one of the four row hooks. With the four empty
lists every number is zero or unknown. The package stores nothing: it calls
the hooks on each page load and computes every number from their rows.

### Routes

This one page works by itself: the overview page.

```ts index.ts
import metricsStorePage from "#app/pages/metrics/store";

app.route("/metrics/store", metricsStorePage);
```

```ts app/pages/metrics/store/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-store/pages/overview";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({
    data: load(req, res),
  });
}
```

```ehtml app/pages/metrics/store/template.ehtml
import "#app/shared/styles/page.css";
import type { OverviewData } from "@elements/metrics-store/pages/overview";
import { Overview } from "@elements/metrics-store/pages/overview/template";

<html lang="en" (
  data: OverviewData,
)>
  <head>
    <title>{data.title}</title>
  </head>
  <body>
    <Overview {data} links={{ product: null, orderDay: null }} />
  </body>
</html>
```

`product` is the app's page for one product. With `null` a product's name is
text with no link. `orderDay` is the app's list of the orders of one day.
With `null` a click on a day of a chart opens nothing. An app that has both
pages passes two functions in place of the two `null`: `product` is given the
product's id (a UUID with `@elements/store-catalog`) and `orderDay` the day
as `"2026-12-01"`, as in
``product: (id: string) => `/products/${id}` `` and
``orderDay: (day: string) => `/orders?from=${day}&to=${day}` ``.

### Menu

- Path: `/metrics/store`
- Label: "Metrics"
- Icon: `trending-up`

### Hooks

`orders`, `lines`, `carts` and `stock` are the four hooks the package cannot
work without. An app with no package that stores orders, carts or stock
returns `[]` from the hook, as in "Setup". An app with
`@elements/store-orders` passes the two functions below as `orders` and
`lines`.

```ts app/shared/metrics/store.ts
import type { LineFact, OrderFact } from "@elements/metrics-store/models";
import * as storeOrders from "@elements/store-orders";

/** @server */
export function orders(fromDay: string, toDay: string): OrderFact[] {
  return storeOrders.orderFacts(fromDay, toDay).flatMap((order) => {
    if (!order.paidOn || order.canceled) {
      return [];
    }

    return [{ ...order, day: order.paidOn, customerKey: order.email }];
  });
}

/** @server */
export function lines(fromDay: string, toDay: string): LineFact[] {
  return storeOrders.lineFacts(fromDay, toDay).map((line) => {
    return { ...line, productId: line.variantId, productTitle: line.title };
  });
}
```

A line of `@elements/store-orders` names its variant and no product, so this
`lines` adds the lines up by variant. The scaffold's function reads each
variant's product from `@elements/store-catalog`, and its `carts` and `stock`
return the rows of `@elements/store-cart` and `@elements/store-inventory`.

`elements scaffold show store` describes the store scaffold, which uses this
package in `setup/packages.ts`, `app/shared/wiring.ts` and
`app/pages/b/metrics/template.ehtml`.

## Exports

Each function is exported from `@elements/metrics-store`, and each type and
enum also from `@elements/metrics-store/models`.

| Function | Returns |
|---|---|
| `storeSummary(range?: MetricsRange, end?: Day)` | `StoreSummary` for a range that ends on a day, 30 days ending today when left out. It has the `@server` build tag and calls each row hook once. |
| `today()` | Today on the app server's clock, as its local day. |
| `authorize(action)` | Throws a `ForbiddenError` unless the `authorize` hook returns `true`. |

| Field of `StoreSummary` | Value |
|---|---|
| `range`, `previous` | `DayRange`: the first and last day of the range, and of the days just before it, as many days as the range has. |
| `totals`, `previousTotals` | `RangeTotals`: `{ revenueCents, orders, units, carts, cartsOrdered, customers, returningCustomers }`. Revenue is the totals of the paid orders less their refunds, and a total holds shipping and tax. An order that was paid back in full is still an order. |
| `stats` | `StoreStats`: `revenue`, `orders`, `averageOrderValue`, `unitsSold`, `conversion` and `returningShare`, each a `Stat` of `{ value, previous, change }`. Average order value is revenue over orders. Conversion is, of the carts started in the range, the share that became an order. The returning share is, of the customers with an order in the range, the share with an order before the range or two in it. A rate is 0 to 1, and a value that cannot be computed is null. |
| `days` | `DayTotal[]`: `{ day, cents, orders }` for every day of the range. |
| `months` | `MonthTotal[]`: `{ month, fromDay, toDay, cents, orders }` for every month the range has a day in. |
| `topByRevenue`, `topByUnits` | `ProductTotal[]`: `{ productId, productTitle, units, cents }`, the highest first. A product's revenue is the amounts of its lines, before shipping, tax and refunds. |
| `sellThrough` | `SellThrough[]`: `{ variantId, productId, productTitle, variantTitle, sku, unitsSold, onHand, rate }`, the highest rate first. The rate is units sold in the range over units sold plus units on hand now. |
| `lowStock` | `StockFact[]`: the variants whose `available` is at or below their `lowStockAt`, the fewest available first. |

| Template | Import | Attributes |
|---|---|---|
| `<RevenueChart>` | `@elements/metrics-store/templates/revenue-chart` | `points: RevenuePoint[]`, `dayLink?: (day: string) => string`, `currency = "USD"`, `label = "Revenue"` |
| `<OrdersChart>` | `@elements/metrics-store/templates/orders-chart` | `points: OrdersPoint[]`, `dayLink?: (day: string) => string`, `label = "Orders"` |
| `<TopProducts>` | `@elements/metrics-store/templates/top-products` | `products: ProductTotal[]`, `by: "revenue" \| "units" = "revenue"`, `productLink?: (id: string) => string`, `currency = "USD"`, `label = "Top products"` |

A `RevenuePoint` is `{ label, day, cents, href? }` and an `OrdersPoint` is
`{ label, day, orders, href? }`: `label` is the text under the point. A
click on a point of a chart opens the address `dayLink` returns for the
point's day, or the point's own `href` when it has one. With a `productLink`
a product's name in `<TopProducts>` is a link to the address it returns.

## Hooks

The package waits for each hook, so a hook can be `async`. The page calls
each hook once, and the rows can come in any order.

| Hook | Type | Returns |
|---|---|---|
| `authorize` | `(action: MetricsStoreAction) => boolean \| Promise<boolean>` | `true` to allow the action. Any other value refuses with a `ForbiddenError`, and so does no hook. An error the hook throws, such as an `AuthError`, is thrown on unchanged. |
| `orders` | `(fromDay: string, toDay: string) => OrderFact[] \| Promise<OrderFact[]>` | The paid orders whose paid day is in the days given: `{ id, day, customerKey, totalCents, subtotalCents, shippingCents, taxCents, refundedCents }`. The page asks for its range and the range before it. A row may carry `firstDay`, the day of the customer's first paid order, which can be before those days. A customer is returning in a range when that day is before it. Left out, the customer's first order is the earliest of the rows returned. |
| `lines` | `(fromDay: string, toDay: string) => LineFact[] \| Promise<LineFact[]>` | The lines of those orders: `{ orderId, day, variantId, productId, productTitle, variantTitle, quantity, amountCents }`. The page asks for its range and the range before it. |
| `carts` | `(fromDay: string, toDay: string) => CartFact[] \| Promise<CartFact[]>` | One row a day: `{ day, carts, ordered }`, the carts started that day and how many became an order. |
| `stock` | `() => StockFact[] \| Promise<StockFact[]>` | Every variant now: `{ variantId, productId?, productTitle, variantTitle, sku, onHand, available, lowStockAt }`. A row with a `productId` links to the product in the sell-through and low stock tables. |

## Pages

| Folder | Tag | Data type | Links type | `load` checks |
|---|---|---|---|---|
| `pages/overview` | `<Overview>` | `OverviewData` | `OverviewLinks` | `MetricsStoreAction.Read` |

```ts
interface OverviewLinks {
  product: ((id: string) => string) | null;
  orderDay: ((day: string) => string) | null;
}
```

`load` reads `?range=30`, `?range=90` or `?range=365` (anything else is 30
days) and `?end=2026-11-30`, the last day of the range (today when left
out). 30 and 90 days are drawn by day, and 12 months by month. A click on a
month opens the page on the 30 days that end on that month's last day.

The page's `<h1>` is `data.title`, which `load` sets to `"Store Metrics"`.
Each of the six numbers is written with its change from the days before. A
change that cannot be computed is written "Change unknown against the 30
days before".

## Configuration

`configure(opts?: MetricsStoreOptions, hooks?: MetricsStoreHooks): void`

| Option | Type | Default | Meaning |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## Permissions

| `MetricsStoreAction` | Functions that pass it |
|---|---|
| `Read` | The overview page's `load`. |

## Enums

| Enum | Members |
|---|---|
| `MetricsStoreAction` | `Read` |
| `MetricsRange` | `Days30 = 30`, `Days90 = 90`, `Months12 = 365`. The value is the `?range=` of the page. `Months12` is the month of the last day and the 11 months before it. |
| `Bucket` | `Day = "day"`, `Month = "month"`: what one point of a chart adds up. |
| `TopBy` | `Revenue = "revenue"`, `Units = "units"` |

## Tests

`src/test.ts` checks the `authorize` hook, the overview page and the three
templates. `src/metrics.test.ts` checks each number over rows written in
`src/fixtures.ts`. No test reads a database.
