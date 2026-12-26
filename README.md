![The store metrics page: revenue, orders, average order value, units sold, conversion and returning customers for 30 days, with charts of revenue and orders by day.](.github/metrics-store.png)

# @elements/metrics-store

Store metrics for an app that sells products: revenue, orders, average order
value, units sold, cart conversion, returning customers, top products,
sell-through and low stock, with one page that shows them and three chart
templates. The app passes four hooks that return rows, and the package
computes every number from those rows. Money is an integer number of cents,
and a day is written `"2026-12-22"`.

Install [Elements](https://elements.dev), then add this package to your app:

```bash Terminal
elements install @elements/metrics-store
```

Or tell your agent to add `@elements/metrics-store` to your app.

## Integration

### Install

```bash Terminal
elements install @elements/metrics-store
```

### Config Keys

No key must be set. The one option, `currency`, is under Configuration.

### Setup

All five hooks are required. The page refuses every request without
`authorize`, and throws an `Error` without one of the four row hooks.

```ts setup/packages.ts
import * as auth from "@elements/auth";
import * as metricsStore from "@elements/metrics-store";
import { MetricsStoreAction } from "@elements/metrics-store/models";

/** @server */
export function authorizeMetricsStore(action: MetricsStoreAction): boolean {
  switch (action) {
    case MetricsStoreAction.Read:
      auth.requireRoles(["owner"]);

      return true;

    default:
      return false;
  }
}

metricsStore.configure({}, {
  authorize: authorizeMetricsStore,
  orders: () => [],
  lines: () => [],
  carts: () => [],
  stock: () => [],
});
```

This `authorize` allows the page to a user with the `owner` role of
`@elements/auth`. With the four empty lists every number is zero or unknown.

### Routes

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
import "./style.css";
import type { OverviewData } from "@elements/metrics-store/pages/overview";
import { Overview } from "@elements/metrics-store/pages/overview/template";

<html lang="en" (
  data: OverviewData,
)>
  <head><title>{data.title}</title></head>
  <body>
    <Overview {data} links={{ product: null, orderDay: null }} />
  </body>
</html>
```

```css app/pages/metrics/store/style.css
@import "#app/shared/styles/page.css";
```

A link that is `null` is not drawn. An app with those pages passes
``product: (id: string) => `/products/${id}` ``, given the `productId` of a
row, and ``orderDay: (day: string) => `/orders?from=${day}&to=${day}` ``.

### Menu

| Path | Label | Icon |
|---|---|---|
| `/metrics/store` | Metrics | `trending-up` |

### Hooks

An app with `@elements/store-orders` passes these two functions as `orders`
and `lines`. A line of `@elements/store-orders` names its variant and no
product, so this `lines` adds the lines up by variant.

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

`carts` and `stock` return the rows of `@elements/store-cart` and
`@elements/store-inventory` in the same way.
`elements scaffold show store` describes an app with
`@elements/metrics-store`.

## Exports

`@elements/metrics-store` exports these functions and, with `./models`, each
type and enum.

| Function | Returns |
|---|---|
| `storeSummary(range?: MetricsRange, end?: Day)` | `StoreSummary` for a range that ends on a day, 30 days ending today when left out. It has the `@server` build tag and calls each row hook once. |
| `today()` | Today on the app server's clock. |
| `authorize(action)` | Throws a `ForbiddenError` unless the `authorize` hook returns `true`. |

| Field of `StoreSummary` | Value |
|---|---|
| `range`, `previous` | `DayRange`: the range, and as many days just before it. |
| `totals`, `previousTotals` | `{ revenueCents, orders, units, carts, cartsOrdered, customers, returningCustomers }`. Revenue is the totals of the paid orders less their refunds, with shipping and tax. An order that was paid back in full is still an order. |
| `stats` | `revenue`, `orders`, `averageOrderValue`, `unitsSold`, `conversion` and `returningShare`, each `{ value, previous, change }`. Conversion is the share of the carts started in the range that became an order. A returning customer has an order before the range or two in it. A rate is 0 to 1, and a value that cannot be computed is null. |
| `days`, `months` | `{ day, cents, orders }` for every day of the range, and `{ month, fromDay, toDay, cents, orders }` for every month. |
| `topByRevenue`, `topByUnits` | `ProductTotal[]`: `{ productId, productTitle, units, cents }`, the highest first. A product's revenue is the amounts of its lines, before shipping, tax and refunds. |
| `sellThrough` | `{ variantId, productId, productTitle, variantTitle, sku, unitsSold, onHand, rate }`, the highest rate first. The rate is units sold in the range over units sold plus units on hand now. |
| `lowStock` | `StockFact[]`: the variants whose `available` is at or below their `lowStockAt`. |

| Template | Import | Attributes |
|---|---|---|
| `<RevenueChart>` | `@elements/metrics-store/templates/revenue-chart` | `points: RevenuePoint[]`, `dayLink?: (day: string) => string`, `currency?`, `label?` |
| `<OrdersChart>` | `@elements/metrics-store/templates/orders-chart` | `points: OrdersPoint[]`, `dayLink?`, `label?` |
| `<TopProducts>` | `@elements/metrics-store/templates/top-products` | `products: ProductTotal[]`, `by?: "revenue" \| "units"`, `productLink?: (id: string) => string`, `currency?`, `label?` |

A `RevenuePoint` is `{ label, day, cents, href? }` and an `OrdersPoint` is
`{ label, day, orders, href? }`. A click on a point opens the point's `href`,
or the address `dayLink` returns for its day.

## Hooks

Each hook may return a promise, and the package awaits it. It calls the row
hooks on each page load and stores nothing.

| Hook | Type | Returns |
|---|---|---|
| `authorize` | `(action: MetricsStoreAction) => boolean` | Only `true` allows the action. Any other value, and no hook, throw `ForbiddenError`. An error the hook throws is thrown on unchanged. With nobody signed in the package throws `AuthError`, which an app's guard sends to sign in, and does not call the hook. |
| `orders` | `(fromDay: string, toDay: string) => OrderFact[]` | The paid orders whose paid day is in the days given: `{ id, day, customerKey, totalCents, subtotalCents, shippingCents, taxCents, refundedCents, firstDay? }`. `firstDay` is the day of the customer's first paid order. Left out, it is the earliest of the rows returned. |
| `lines` | `(fromDay: string, toDay: string) => LineFact[]` | The lines of those orders: `{ orderId, day, variantId, productId, productTitle, variantTitle, quantity, amountCents }`. |
| `carts` | `(fromDay: string, toDay: string) => CartFact[]` | One row a day: `{ day, carts, ordered }`, the carts started that day and how many became an order. |
| `stock` | `() => StockFact[]` | Every variant now: `{ variantId, productId?, productTitle, variantTitle, sku, onHand, available, lowStockAt }`. |

The page asks `orders` and `lines` for its range and for the range before
it.

## Pages

`@elements/metrics-store/pages/overview` exports `load` (default),
`OverviewData` and `OverviewLinks`, and `/template` exports `<Overview>`.
`load` checks `MetricsStoreAction.Read`. The two members of `OverviewLinks`
are under Routes.

`load` reads `?range=30`, `?range=90` or `?range=365`, and
`?end=2026-11-30`, the last day of the range. The defaults are 30 and today.

## Configuration

`configure(opts?: MetricsStoreOptions, hooks?: MetricsStoreHooks): void`

| Option | Type | Default | Meaning |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## Enums

| Enum | Members |
|---|---|
| `MetricsStoreAction` | `Read`, the one permission. |
| `MetricsRange` | `Days30 = 30`, `Days90 = 90`, `Months12 = 365`. `Months12` is the month of the last day and the 11 months before it. |
| `Bucket`, `TopBy` | `Day`, `Month`, and `Revenue`, `Units` |

## Tests

`elements test` runs the package's tests. No test reads a database.
