import { ForbiddenError, Request, Response, session, test, equal } from "@elements/app";
import { configure as setHooks, MetricsStoreHooks, MetricsStoreOptions } from "./configure";
import { CARTS, LINES, ORDERS, STOCK } from "./fixtures";
import { Bucket, LineFact, MetricsRange, MetricsStoreAction, OrderFact } from "./models";
import load from "./pages/overview";
import { Overview } from "./pages/overview/template";
import { storeSummary, today } from "./services";
import { OrdersChart } from "./templates/orders-chart";
import { RevenueChart } from "./templates/revenue-chart";
import { TopProducts } from "./templates/top-products";

const RES = {} as Response;

/*
 * Sets the package up as an app does and signs a user in, because the
 * package refuses a request with no user before it asks a hook. A test
 * starts with nobody signed in. signed-out.test.ts tests that refusal.
 */
function configure(opts?: MetricsStoreOptions, fns?: MetricsStoreHooks): void {
  session.login("019b0000-0000-7000-8000-0000000000a1");
  setHooks(opts, fns);
}

/* The overview page's links, as an app's wrapper template passes them. */
const LINKS = {
  product: (id: string) => `/products/${id}`,
  orderDay: (day: string) => `/orders?day=${day}`,
};

/* A request with a query and nothing else, which is all the overview's load reads. */
function request(query: Record<string, string> = {}): Request {
  return { params: {}, query } as unknown as Request;
}

/* The 30 days that end on the last day of the fixtures' range. */
const JUNE = { range: "30", end: "2026-06-20" };

/* The four data hooks over the fixtures, with every call written down. */
function fixtureHooks(calls: string[] = []): MetricsStoreHooks {
  return {
    authorize: () => true,
    orders: (fromDay, toDay) => {
      calls.push(`orders ${fromDay} ${toDay}`);

      return ORDERS.filter((each) => each.day >= fromDay && each.day <= toDay);
    },
    lines: (fromDay, toDay) => {
      calls.push(`lines ${fromDay} ${toDay}`);

      return LINES.filter((each) => each.day >= fromDay && each.day <= toDay);
    },
    carts: (fromDay, toDay) => {
      calls.push(`carts ${fromDay} ${toDay}`);

      return CARTS.filter((each) => each.day >= fromDay && each.day <= toDay);
    },
    stock: () => {
      calls.push("stock");

      return STOCK;
    },
  };
}

/** What the call throws, or null when it throws nothing. */
async function thrown(call: () => unknown): Promise<Error | null> {
  try {
    await call();
  } catch (error) {
    return error as Error;
  }

  return null;
}

/* The tests are nested in one block so they run one after another: they
   share the hooks that configure() sets. */
test("metrics-store", () => {
  test("the overview's load refuses with a ForbiddenError when the app passed no authorize hook", async () => {
    const calls: string[] = [];

    configure({}, { ...fixtureHooks(calls), authorize: undefined });

    const error = await thrown(() => load(request(), RES));

    equal(error instanceof ForbiddenError, true);
    equal(error?.message.includes("pass an authorize function"), true);
    equal(calls, []);
  });

  test("the overview's load passes MetricsStoreAction.Read and stops when the hook throws", async () => {
    const asked: MetricsStoreAction[] = [];
    const calls: string[] = [];
    const refusal = new ForbiddenError();

    configure({}, {
      ...fixtureHooks(calls),
      authorize: (action) => {
        asked.push(action);

        throw refusal;
      },
    });

    const error = await thrown(() => load(request(), RES));

    // The hook's own error is passed on unchanged.
    equal(error === refusal, true);
    equal(asked, [MetricsStoreAction.Read]);
    equal(calls, []);
  });

  test("an async authorize hook that refuses stops the load before any row is read", async () => {
    const calls: string[] = [];
    const refusal = new ForbiddenError();

    // A hook that reads the user's roles from the database answers late.
    configure({}, {
      ...fixtureHooks(calls),
      authorize: async () => {
        await Promise.resolve();

        throw refusal;
      },
    });

    const error = await thrown(() => load(request(JUNE), RES));

    equal(error === refusal, true);
    equal(calls, []);
  });

  test("a hook that returns nothing is refused before any row is read", async () => {
    const calls: string[] = [];

    // A hook written for the old rule: it checks nothing and returns nothing.
    configure({}, { ...fixtureHooks(calls), authorize: (() => {}) as unknown as () => boolean });

    const error = await thrown(() => load(request(JUNE), RES));

    equal(error instanceof ForbiddenError, true);

    // The hook was passed, so the error does not ask for one.
    equal(error?.message.includes("pass an authorize function"), false);
    equal(calls, []);
  });

  test("an async hook that returns true is allowed", async () => {
    const calls: string[] = [];

    configure({}, {
      ...fixtureHooks(calls),
      authorize: async () => {
        await Promise.resolve();

        return true;
      },
    });

    const data = await load(request(JUNE), RES);

    equal(data.stats.orders.value, 6);
    equal(calls.length, 4);
  });

  test("an async hook that returns false is refused before any row is read", async () => {
    const calls: string[] = [];

    configure({}, {
      ...fixtureHooks(calls),
      authorize: async () => {
        await Promise.resolve();

        return false;
      },
    });

    const error = await thrown(() => load(request(JUNE), RES));

    equal(error instanceof ForbiddenError, true);
    equal(calls, []);
  });

  test("the rows of async hooks are waited for", async () => {
    const hooks = fixtureHooks();

    configure({}, {
      authorize: async () => {
        await Promise.resolve();

        return true;
      },
      orders: async (fromDay, toDay) => hooks.orders!(fromDay, toDay),
      lines: async (fromDay, toDay) => hooks.lines!(fromDay, toDay),
      carts: async (fromDay, toDay) => hooks.carts!(fromDay, toDay),
      stock: async () => STOCK,
    });

    const data = await load(request(JUNE), RES);

    equal(data.stats.revenue.value, 25500);
    equal(data.stats.unitsSold.value, 14);
    equal(data.stats.conversion.value, 0.375);
    equal(data.lowStockCount, 3);
  });

  test("an async data hook that rejects fails the load with its error", async () => {
    configure({}, {
      ...fixtureHooks(),
      lines: async () => {
        await Promise.resolve();

        throw new Error("the lines could not be read");
      },
    });

    const error = await thrown(() => load(request(JUNE), RES));

    equal(error?.message, "the lines could not be read");
  });

  test("a data hook that was not passed is named", async () => {
    const all = fixtureHooks();

    configure({}, { ...all, orders: undefined });
    equal((await thrown(() => storeSummary()))?.message.includes("pass an orders function"), true);

    configure({}, { ...all, lines: undefined });
    equal((await thrown(() => storeSummary()))?.message.includes("pass a lines function"), true);

    configure({}, { ...all, carts: undefined });
    equal((await thrown(() => storeSummary()))?.message.includes("pass a carts function"), true);

    configure({}, { ...all, stock: undefined });
    equal((await thrown(() => storeSummary()))?.message.includes("pass a stock function"), true);
  });

  test("each hook is called once, for the range and the range before", () => {
    const calls: string[] = [];

    configure({}, fixtureHooks(calls));
    load(request(JUNE), RES);

    equal(calls, [
      "orders 2026-04-22 2026-06-20",
      "lines 2026-04-22 2026-06-20",
      "carts 2026-04-22 2026-06-20",
      "stock",
    ]);
  });

  test("storeSummary works out a range that ends on a day", () => {
    configure({}, fixtureHooks());

    const summary = storeSummary(MetricsRange.Days30, "2026-06-20");

    equal(summary.range, { fromDay: "2026-05-22", toDay: "2026-06-20" });
    equal(summary.previous, { fromDay: "2026-04-22", toDay: "2026-05-21" });
    equal(summary.stats.revenue, { value: 25500, previous: 5000, change: 20500 });
    equal(summary.stats.orders, { value: 6, previous: 1, change: 5 });

    // Ann ordered before the range and Dan twice in it. Bob and Cat are new.
    equal(summary.stats.returningShare, { value: 0.5, previous: 0, change: 0.5 });
  });

  test("the overview's load reads the range and the last day from the query", () => {
    configure({}, fixtureHooks());

    const data = load(request(JUNE), RES);

    equal(data.title, "Store Metrics");
    equal(data.range, MetricsRange.Days30);
    equal(data.days, { fromDay: "2026-05-22", toDay: "2026-06-20" });
    equal(data.before, "the 30 days before");
    equal(data.bucket, Bucket.Day);
    equal(data.revenue.length, 30);
    equal(data.revenue[29], { label: "Jun 20", day: "2026-06-20", cents: 7500 });
    equal(data.orders[20], { label: "Jun 11", day: "2026-06-11", orders: 2 });
    equal(data.choices.map((each) => each.href), [
      "?range=30&end=2026-06-20",
      "?range=90&end=2026-06-20",
      "?range=365&end=2026-06-20",
    ]);
    equal(data.choices.map((each) => each.active), [true, false, false]);
    equal(data.topByRevenue[0].productId, "p1");

    // The Dutch Oven and the Oak Spoon each sold 5 units, and the oven for more.
    equal(data.topByUnits.map((each) => each.productId), ["p1", "p3", "p2"]);
    equal(data.lowStock.map((each) => each.variantId), ["v2", "v6", "v1"]);

    // The kettle has no sale and no stock, so it has no sell-through.
    equal(data.sellThrough.map((each) => each.variantId), ["v4", "v2", "v1", "v3", "v5"]);
  });

  test("a range or a last day that is not one falls back to 30 days ending today", () => {
    configure({}, fixtureHooks());

    const data = load(request({ range: "7", end: "2026-02-30" }), RES);

    equal(data.range, MetricsRange.Days30);
    equal(data.days.toDay, today());
    equal(data.choices[1].href, "?range=90");
  });

  test("12 months are drawn by month, and a month opens its last 30 days", () => {
    configure({}, fixtureHooks());

    const data = load(request({ range: "365", end: "2026-06-20" }), RES);

    equal(data.range, MetricsRange.Months12);
    equal(data.bucket, Bucket.Month);
    equal(data.days, { fromDay: "2025-07-01", toDay: "2026-06-20" });
    equal(data.revenue.length, 12);
    equal(data.revenue[10], {
      label: "May 26",
      day: "2026-05-01",
      cents: 5000,
      href: "?range=30&end=2026-05-31",
    });
    equal(data.orders[11], {
      label: "Jun 26",
      day: "2026-06-01",
      orders: 6,
      href: "?range=30&end=2026-06-20",
    });
  });

  test("the overview page writes each number, its change and the tables", () => {
    configure({}, fixtureHooks());

    const page = new Overview({ data: load(request(JUNE), RES), links: LINKS }).toHtml();

    equal(page.includes(">Store Metrics</h1>"), true);
    equal(page.includes("May 22, 2026 to Jun 20, 2026, against the 30 days before."), true);
    equal(page.includes("$255"), true);
    equal(page.includes("+410.0% from the 30 days before"), true);
    equal(page.includes("$42.50"), true);
    equal(page.includes("37.5%"), true);
    equal(page.includes("15 of 40 carts became an order"), true);
    equal(page.includes("50.0%"), true);
    equal(page.includes("+50.0 pts from the 30 days before"), true);
    equal(page.includes("2 of 4 customers had ordered before"), true);
    equal(page.includes("href='?range=90&amp;end=2026-06-20'"), true);
    equal(page.includes("Click a day to open its orders."), true);
    equal(page.includes("Dutch Oven, Clay"), true);
    equal(page.includes("SKU-v2"), true);
    equal(page.includes("Sold out"), true);
    equal(page.includes("3 variants are at or below the low stock level."), true);

    // A row whose product is known links to it, and the kettle's row, which names none, is plain text.
    equal(page.includes("<a href='/products/p1'>Dutch Oven, Clay</a>"), true);
    equal(page.includes("<a href='/products/p3'>Oak Spoon</a>"), true);
    equal(page.includes("<span>Old Kettle</span>"), true);
  });

  test("every link of the overview page to another page comes from the page's links", () => {
    configure({}, fixtureHooks());

    const page = new Overview({
      data: load(request(JUNE), RES),
      links: { product: (id) => `/x-product/${id}`, orderDay: (day) => `/x-orders/${day}` },
    }).toHtml();

    const hrefs = [...page.matchAll(/href=(['"])(.*?)\1/g)].map((found) => found[2]);
    const ranges = hrefs.filter((href) => href.startsWith("?"));
    const others = hrefs.filter((href) => !href.startsWith("?"));

    // The range switch is three queries on the address the browser is at.
    equal(ranges.length, 3);

    // Every other link is to a product, at the address the app's links give.
    equal(others.length > 0, true);
    equal(others.every((href) => /^\/x-product\/p\d$/.test(href)), true);
    equal(others.includes("/x-product/p1"), true);
  });

  test("a link the app passes as null is drawn as the same text with no link", () => {
    configure({}, fixtureHooks());

    const data = load(request(JUNE), RES);
    const orderDay = (day: string) => `/x-orders/${day}`;
    const product = (id: string) => `/x-product/${id}`;

    // No product page: the names are written, and the only links are the range switch.
    const noProduct = new Overview({ data, links: { product: null, orderDay } }).toHtml();
    const hrefs = [...noProduct.matchAll(/href=(['"])(.*?)\1/g)].map((found) => found[2]);

    equal(hrefs.every((href) => href.startsWith("?")), true);
    equal(noProduct.includes("<span>Dutch Oven, Clay</span>"), true);
    equal(noProduct.includes("Click a day to open its orders."), true);

    // No list of a day's orders: the charts name no click, and the products still link.
    const noDay = new Overview({ data, links: { product, orderDay: null } }).toHtml();

    equal(noDay.includes("Click a day to open its orders."), false);
    equal(noDay.includes("Order totals less refunds."), true);
    equal(noDay.includes("cursor: pointer"), false);
    equal(noDay.includes("<a href='/x-product/p1'>Dutch Oven, Clay</a>"), true);
  });

  test("the overview page of a store with no rows says so", () => {
    configure({}, { authorize: () => true, orders: () => [], lines: () => [], carts: () => [], stock: () => [] });

    const page = new Overview({ data: load(request(), RES), links: LINKS }).toHtml();

    equal(page.includes("No orders"), true);
    equal(page.includes("No carts"), true);
    equal(page.includes("No customers"), true);
    equal(page.includes("No sales in these days."), true);
    equal(page.includes("Nothing is low."), true);

    // With nothing before to compare with, each of the six changes is unknown and none is 0%.
    equal(page.split("Change unknown against the 30 days before").length - 1, 6);
    equal(page.includes("0.0%"), false);
    equal(page.includes("0.0 pts"), false);
  });

  test("a year of ten thousand orders and twenty thousand lines adds up", () => {
    const orders: OrderFact[] = [];
    const lines: LineFact[] = [];

    for (let index = 0; index < 10000; index += 1) {
      const day = new Date(Date.UTC(2026, 0, 1 + (index % 365))).toISOString().slice(0, 10);

      orders.push({
        id: `o${index}`,
        day,
        customerKey: `c${index % 4000}@example.com`,
        totalCents: 5000,
        subtotalCents: 5000,
        shippingCents: 0,
        taxCents: 0,
        refundedCents: 0,
      });

      for (let each = 0; each < 2; each += 1) {
        lines.push({
          orderId: `o${index}`,
          day,
          variantId: `v${(index + each) % 300}`,
          productId: `p${(index + each) % 60}`,
          productTitle: `Product ${(index + each) % 60}`,
          variantTitle: "",
          quantity: 1,
          amountCents: 2500,
        });
      }
    }

    configure({}, { authorize: () => true, orders: () => orders, lines: () => lines, carts: () => [], stock: () => [] });

    const data = load(request({ range: "365", end: "2026-12-31" }), RES);

    equal(data.stats.orders.value, 10000);
    equal(data.stats.revenue.value, 50000000);
    equal(data.stats.unitsSold.value, 20000);
    equal(data.revenue.length, 12);
    equal(data.topByRevenue.length, 8);
  });
});

test("chart templates", () => {
  const points = [
    { label: "Dec 1", day: "2026-12-01", cents: 120000 },
    { label: "Dec 2", day: "2026-12-02", cents: 90000 },
  ];

  const bars = [
    { label: "Dec 1", day: "2026-12-01", orders: 12 },
    { label: "Dec 2", day: "2026-12-02", orders: 9 },
  ];

  test("a chart with a dayLink or a point with an href shows a pointer", () => {
    equal(new RevenueChart({ points }).toHtml().includes("cursor: pointer"), false);
    equal(new RevenueChart({ points, dayLink: LINKS.orderDay }).toHtml().includes("cursor: pointer"), true);
    equal(new OrdersChart({ points: bars }).toHtml().includes("cursor: pointer"), false);
    equal(new OrdersChart({ points: bars, dayLink: LINKS.orderDay }).toHtml().includes("cursor: pointer"), true);

    const linked = [{ ...bars[0], href: "/orders?day=2026-12-01" }];

    equal(new OrdersChart({ points: linked }).toHtml().includes("cursor: pointer"), true);
  });

  test("the revenue chart names its points and the orders chart its bars", () => {
    equal(new RevenueChart({ points }).toHtml().includes("Dec 1"), true);
    equal(new OrdersChart({ points: bars }).toHtml().includes("Dec 2"), true);
  });

  test("top products draws a bar for each product, or says there is none", () => {
    const long = "Enamelled Cast Iron Round Dutch Oven With a Self Basting Lid";

    const products = [
      { productId: "p1", productTitle: long, units: 4, cents: 9000 },
      { productId: "p2", productTitle: "Linen Apron", units: 3, cents: 3000 },
      { productId: "p3", productTitle: "Oak Spoon", units: 0, cents: 0 },
    ];

    const byRevenue = new TopProducts({ products, productLink: LINKS.product }).toHtml();

    // A long name is written whole, the amount is whole dollars, and the name links to the product.
    equal(byRevenue.includes(long), true);
    equal(byRevenue.includes("$90"), true);
    equal(byRevenue.includes("/products/p1"), true);

    // The longest bar is the whole width, and each other bar is its share of it.
    equal(byRevenue.includes("width: 100.00%"), true);
    equal(byRevenue.includes("width: 33.33%"), true);
    equal(byRevenue.includes("width: 0.00%"), true);

    const byUnits = new TopProducts({ products, by: "units" }).toHtml();

    equal(byUnits.includes("width: 75.00%"), true);
    equal(byUnits.includes("<a"), false);
    equal(new TopProducts({ products: [] }).toHtml().includes("No sales in these days."), true);
  });

  test("top products that all sold nothing have no bar and no division by zero", () => {
    const products = [{ productId: "p1", productTitle: "Oak Spoon", units: 0, cents: 0 }];
    const list = new TopProducts({ products }).toHtml();

    equal(list.includes("width: 0.00%"), true);
    equal(list.includes("NaN"), false);
  });
});
