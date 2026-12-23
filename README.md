# @elements/metrics-store

Store metrics for an app that sells products: revenue, orders, average order
value, units sold, cart conversion, returning customers, top products,
sell-through and low stock, with one page that shows them and three chart
templates an app can draw on a page of its own. The package has no table and
imports no other catalog package. The app passes four functions that return
rows, and every number is worked out from those rows.

## Integration

Each example below is copied from the store scaffold, which builds with
this package. Names that start with `#app/` are that scaffold's own files.

### Install

```bash Terminal
elements install @elements/metrics-store
```

The package has no migration.

### Config Keys

```jsoc config.jsoc
metricsStore: {
  currency: "USD",
},
```

`currency` is the currency every amount is written in. It is no secret and
is `"USD"` when left out, so the same block serves development and
production. The section holds no path: the app's `index.ts` routes the page,
and the app's wrapper template passes the page its links.

### Setup

```ts setup/packages.ts
import config from "#config";
import * as metricsStore from "@elements/metrics-store";
import { authorizeMetrics } from "#app/shared/store-guard";
import { cartFacts, lineFacts, orderFacts, stockFacts } from "#app/shared/wiring";

// The store's metrics have no table. Every number is worked out from the
// orders, the carts and the stock.
metricsStore.configure(config.metricsStore, {
  authorize: authorizeMetrics,
  orders: orderFacts,
  lines: lineFacts,
  carts: cartFacts,
  stock: stockFacts,
});
```

The page throws when one of the four row hooks is missing. The `authorize`
hook returns `true` to allow an action:

```ts app/shared/store-guard.ts
import * as auth from "@elements/auth";
import { MetricsStoreAction } from "@elements/metrics-store/models";
import { STAFF } from "./access";

const ANYONE = "anyone";
const SIGNED_IN = "signed in";

type Rule = string[] | typeof ANYONE | typeof SIGNED_IN;

const METRICS: Record<MetricsStoreAction, Rule> = {
  [MetricsStoreAction.Read]: STAFF,
};

/* True when the current session passes a rule. It throws when it does not. */
function passes(rule: Rule): boolean {
  if (rule === ANYONE) {
    return true;
  }

  if (rule === SIGNED_IN) {
    auth.requireUser();

    return true;
  }

  auth.requireRoles(rule);

  return true;
}

/** @server */
export function authorizeMetrics(action: MetricsStoreAction): boolean {
  return passes(METRICS[action]);
}
```

`STAFF` is `["staff"]`, exported from the app's `app/shared/access.ts`.
`auth.requireUser` and `auth.requireRoles` are functions of `@elements/auth`.
They throw `AuthError` when nobody is signed in and `ForbiddenError` when a
role is missing. `ANYONE` and `SIGNED_IN` are for the actions of the app's
other store packages, whose tables are in the same file.

### Routes

```ts index.ts
import metrics from "#app/pages/b/metrics";

app.route("/b/metrics", metrics);
```

The app routes the page at a path the app chooses. The wrapper page calls
the package's `load` and puts the package's template in the app's layout.
The wrapper template passes `<Overview>` its `links`. `links.product` is
given a product's id and returns the address of the app's page for that
product. `links.orderDay` is given a day, such as `2026-12-01`, and returns
the address of the app's list of that day's orders. A product's name opens
the first address, and a day of the revenue and orders charts opens the
second.

```ts app/pages/b/metrics/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-store/pages/overview";
import { shellFor } from "#app/shared/shell";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({
    shell: shellFor(req),
    // The heading is the page's name in the sidebar.
    data: { ...load(req, res), title: "Metrics" },
  });
}
```

```ehtml app/pages/b/metrics/template.ehtml
import "./style.css";
import favicon from "#app/shared/assets/favicons/favicon.svg";
import type { OverviewData } from "@elements/metrics-store/pages/overview";
import { Overview } from "@elements/metrics-store/pages/overview/template";
import { Shell } from "#app/shared/site";
import { SiteLayout } from "#app/shared/templates/site-layout";

<html lang="en" class="page-b-metrics" (
  shell: Shell = { sidebarOpen: true, userName: "", owner: false },
  data: OverviewData,
)>
  <head>
    <title>{data.title} | Store</title>
    <link rel="icon" type="image/svg+xml" href={favicon} />
  </head>
  <body>
    <SiteLayout {shell} active="metrics">
      <Overview
        {data}
        links={{
          product: (id) => `/b/products/${id}`,
          orderDay: (day) => `/b/orders?day=${day}`,
        }}
      />
    </SiteLayout>
  </body>
</html>
```

### Menu

The menu is the `AREAS` list of the app's
`app/shared/templates/site-layout/index.ehtml`. The metrics page's entry:

```ts app/shared/templates/site-layout/index.ehtml
{ page: "metrics", label: "Metrics", href: "/b/metrics", icon: "trending-up" },
```

### Hooks

Each of the four row hooks is a function of the store scaffold's
`app/shared/wiring.ts`, which imports each package under its name:

```ts app/shared/wiring.ts
import type { CartFact, LineFact, OrderFact, StockFact } from "@elements/metrics-store/models";
import * as storeCart from "@elements/store-cart";
import * as storeCatalog from "@elements/store-catalog";
import * as storeInventory from "@elements/store-inventory";
import * as storeOrders from "@elements/store-orders";
```

**`@elements/store-orders`, through `orders` and `lines`.** The metrics
count paid orders that were not canceled, by the day each was paid. The
lines get their product from `@elements/store-catalog`:

```ts app/shared/wiring.ts
export function orderFacts(fromDay: string, toDay: string): OrderFact[] {
  return storeOrders.orderFacts(fromDay, toDay).flatMap((order) => {
    if (!order.paidOn || order.canceled) {
      return [];
    }

    return [
      {
        id: order.id,
        day: order.paidOn,
        customerKey: order.email,
        totalCents: order.totalCents,
        subtotalCents: order.subtotalCents,
        shippingCents: order.shippingCents,
        taxCents: order.taxCents,
        refundedCents: order.refundedCents,
      },
    ];
  });
}

export function lineFacts(fromDay: string, toDay: string): LineFact[] {
  const products = new Map(storeCatalog.allVariants().map((variant) => [variant.variantId, variant.productId]));

  return storeOrders.lineFacts(fromDay, toDay).map((line) => {
    return {
      orderId: line.orderId,
      day: line.day,
      variantId: line.variantId,
      productId: products.get(line.variantId) ?? line.variantId,
      productTitle: line.title,
      variantTitle: line.variantTitle,
      quantity: line.quantity,
      amountCents: line.amountCents,
    };
  });
}
```

**`@elements/store-cart`, through `carts`.**

```ts app/shared/wiring.ts
export function cartFacts(fromDay: string, toDay: string): CartFact[] {
  return storeCart.cartFacts(fromDay, toDay);
}
```

**`@elements/store-inventory` and `@elements/store-catalog`, through
`stock`.** The inventory knows the counts and the catalog knows the names:

```ts app/shared/wiring.ts
export function stockFacts(): StockFact[] {
  const variants = new Map(storeCatalog.allVariants().map((variant) => [variant.variantId, variant]));

  return storeInventory.stockLevels().flatMap((level) => {
    const variant = variants.get(level.variantId);

    if (!variant) {
      return [];
    }

    return [
      {
        variantId: level.variantId,
        productId: variant.productId,
        productTitle: variant.productTitle,
        variantTitle: variant.variantTitle,
        sku: variant.sku,
        onHand: level.onHand,
        available: level.available,
        lowStockAt: level.lowStockAt,
      },
    ];
  });
}
```

**The `links.orderDay` link.** With the links above, a day of a chart opens
`/b/orders?day=2026-12-01`. The orders page of `@elements/store-orders`
filters by a first and a last day, so the store scaffold's wrapper of that page
sends a day on as both:

```ts app/pages/b/orders/index.ts
import { Request, Response, redirect } from "@elements/app";
import load from "@elements/store-orders/pages/orders";
import { shellFor } from "#app/shared/shell";
import html from "./template";

export default function route(req: Request, res: Response) {
  const day = typeof req.query.day === "string" ? req.query.day : "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    redirect(`/b/orders?from=${day}&to=${day}`);
  }

  return new html({
    shell: shellFor(req),
    // The heading is the page's name in the sidebar.
    data: { ...load(req, res), title: "Orders" },
  });
}
```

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

## Configuration

`configure(opts?: MetricsStoreOptions, hooks?: MetricsStoreHooks): void` is
called in the app's `setup/packages.ts`. "Integration" above shows the call.
The options come from the app's `config.jsoc`:

| Option | Type | Default | What it sets |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## Hooks

Each hook may be async, and the package waits for it. The package calls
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
| `stock` | `() => StockFact[] \| Promise<StockFact[]>` | Every variant now: `{ variantId, productId?, productTitle, variantTitle, sku, onHand, available, lowStockAt }`. With `productId`, the variant's row in the sell-through and low stock tables links to the product, at the address `links.product` returns. |

The page calls each hook once. It asks for the orders from
`"1970-01-01"` to the last day of the range, because a returning customer is
known by an earlier order. It asks for the lines and the carts from the first
day of the range before to the last day of the range. The rows can come in any
order, and each list is read once.

## Permissions

| `MetricsStoreAction` | Guards |
|---|---|
| `Read` | The overview page's `load`. |

## Exports

| Function | Returns |
|---|---|
| `configure(opts?, hooks?)` | Sets the options and the hooks. |
| `authorize(action: MetricsStoreAction)` | Throws a `ForbiddenError` unless the `authorize` hook returns `true`. |
| `storeSummary(range?: MetricsRange, end?: Day)` | `StoreSummary` for a range that ends on a day, 30 days ending today when left out. It calls each hook once. |
| `today()` | Today as a UTC day. |

A `StoreSummary` holds each number of the definitions above for the range and
for the days before it:

| Field | Value |
|---|---|
| `range`, `previous` | `DayRange`: the first and last day of the range, and of the days before it. |
| `totals`, `previousTotals` | `RangeTotals`: `{ revenueCents, orders, units, carts, cartsOrdered, customers, returningCustomers }`. |
| `stats` | `StoreStats`: `revenue`, `orders`, `averageOrderValue`, `unitsSold`, `conversion` and `returningShare`, each a `Stat` of `{ value, previous, change }`. A rate is 0 to 1. A value that cannot be worked out is null. |
| `days` | `DayTotal[]`: `{ day, cents, orders }` for every day of the range. |
| `months` | `MonthTotal[]`: `{ month, fromDay, toDay, cents, orders }` for every month the range has a day in. |
| `topByRevenue`, `topByUnits` | `ProductTotal[]`: `{ productId, productTitle, units, cents }`, the highest first. |
| `sellThrough` | `SellThrough[]`: `{ variantId, productId, productTitle, variantTitle, sku, unitsSold, onHand, rate }`, the highest rate first. |
| `lowStock` | `StockFact[]`: the low variants, the fewest available first. |

## Pages

| Folder | Tag | Data type | Links type | Route | `load` checks |
|---|---|---|---|---|---|
| `pages/overview` | `<Overview>` | `OverviewData` | `OverviewLinks` | A path the app chooses, such as `/metrics` | `MetricsStoreAction.Read` |

`<Overview>` takes two attributes, `data` and `links`, and both are required.
`OverviewLinks` is exported from `@elements/metrics-store/pages/overview`:

```ts src/pages/overview/index.ts
export interface OverviewLinks {
  product: (id: string) => string;
  orderDay: (day: string) => string;
}
```

`load` reads `?range=30`, `?range=90` or `?range=365` (30 days, 90 days or 12
months; anything else is 30 days) and `?end=2026-11-30`, the last day of the
range (today when left out or not a day). 30 and 90 days are drawn by day, and
12 months by month. A click on a month opens the page on the 30 days that end
on that month's last day. The links of the range switch and of a month are
the query alone, such as `?range=30&end=2026-05-31`, so the browser keeps the
path it is at.

The page's header is `PageHeader` from `@elements/ui` with the range switch in
its actions. The header's `<h1>` is `data.title`, which `load` returns as
"Store metrics". An app whose menu names the page otherwise sets its menu
label on the data: `{ ...load(req, res), title: "Metrics" }`. Each of the six
numbers is written with its change from the days before. A change that
cannot be worked out, because the days before have nothing to compare with
or a rate is missing, is written "Change unknown against the 30 days before"
and never as 0%.

The menu entry and the wrapper page are under "Integration".

## Templates

| Import | Tag | Attributes |
|---|---|---|
| `@elements/metrics-store/templates/revenue-chart` | `<RevenueChart>` | `points: { label: string; day: string; cents: number; href?: string }[]`, `dayLink: ((day: string) => string) \| undefined = undefined`, `currency: string = "USD"`, `label: string = "Revenue"` |
| `@elements/metrics-store/templates/orders-chart` | `<OrdersChart>` | `points: { label: string; day: string; orders: number; href?: string }[]`, `dayLink: ((day: string) => string) \| undefined = undefined`, `label: string = "Orders"` |
| `@elements/metrics-store/templates/top-products` | `<TopProducts>` | `products: { productId: string; productTitle: string; units: number; cents: number }[]`, `by: "revenue" \| "units" = "revenue"`, `productLink: ((id: string) => string) \| undefined = undefined`, `currency: string = "USD"`, `label: string = "Top products"` |

A click on a point or a bar of the first two opens the address `dayLink`
returns for the point's day, or the point's own `href` when it has one. With
neither, a click does nothing.

`<TopProducts>` is a list with one row for each product: the product's full
name, which wraps when it is long, its amount, and a bar whose length is the
product's share of the largest amount in the list. With a `productLink` the
name is a link to the address it returns for the product's id. With none the
name is plain text. It draws the products in the order given, so pass
the highest first. The row types are `RevenuePoint`, `OrdersPoint` and
`ProductTotal` in `@elements/metrics-store/models`.
