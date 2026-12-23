import { ForbiddenError } from "@elements/app";
import { CartFact, Day, LineFact, MetricsStoreAction, OrderFact, StockFact } from "./models";

/**
 * Plain values from the app's config.jsoc, passed as `config.metricsStore`.
 */
export interface MetricsStoreOptions {
  /** The path the app routes the overview page at. The range switch links to it. */
  path?: string;

  /** The currency every amount is written in. */
  currency?: string;

  /**
   * The start of the link to one product's editor, such as "/products/".
   * The product's id is added to its end. When set, a product of the top
   * products charts opens that link. Left out, a click does nothing.
   */
  productPath?: string;

  /**
   * The start of the link to the orders of one day, such as
   * "/orders?day=". The day, "2026-12-01", is added to its end. When set,
   * a day of the revenue and orders charts opens that link. Left out, a
   * click on a day does nothing.
   */
  orderDayPath?: string;
}

/** Functions the app passes to the store metrics. Each may be async, and the package waits for it. */
export interface MetricsStoreHooks {
  /**
   * Decides whether the current session may take an action. It is given
   * the action and returns true to allow it. Anything else refuses: false,
   * no return value, or no `authorize` passed. It may throw an error of
   * its own, such as an AuthError that sends a signed-out person to sign
   * in, and that error is passed on unchanged. The overview page's load
   * calls it first with `MetricsStoreAction.Read`.
   */
  authorize?: (action: MetricsStoreAction) => boolean | Promise<boolean>;

  /**
   * Returns the paid orders whose paid day is from fromDay to toDay, both
   * counted. The page asks once, from FIRST_DAY to the last day of its
   * range, because a returning customer is known by an earlier order.
   */
  orders?: (fromDay: Day, toDay: Day) => OrderFact[] | Promise<OrderFact[]>;

  /**
   * Returns the lines of the paid orders whose paid day is from fromDay to
   * toDay. The page asks once, for its range and the range before it.
   */
  lines?: (fromDay: Day, toDay: Day) => LineFact[] | Promise<LineFact[]>;

  /**
   * Returns one row for each day from fromDay to toDay: the carts started
   * that day and how many of them became an order. The page asks once, for
   * its range and the range before it.
   */
  carts?: (fromDay: Day, toDay: Day) => CartFact[] | Promise<CartFact[]>;

  /** Returns the stock of every variant now. */
  stock?: () => StockFact[] | Promise<StockFact[]>;
}

const DEFAULTS: Required<MetricsStoreOptions> = {
  path: "/metrics",
  currency: "USD",
  productPath: "",
  orderDayPath: "",
};

let options: Required<MetricsStoreOptions> = DEFAULTS;

let hooks: MetricsStoreHooks = {};

/**
 * Sets the options and hooks. Call it in the app's setup/packages.ts, which
 * the web server, the job worker and tests all run.
 *
 * @server
 */
export function configure(opts?: MetricsStoreOptions, fns?: MetricsStoreHooks): void {
  options = { ...DEFAULTS, ...opts };
  hooks = { ...fns };
}

/** @server */
export function metricsStoreOptions(): Required<MetricsStoreOptions> {
  return options;
}

/**
 * Returns the value of a hook that may be async. A hook the app passes can
 * query the database, and the build then makes it async. The build awaits
 * this call, so the functions that call hooks are written like the rest of
 * the package, without `await`.
 *
 * @redirect to=settleAsync
 */
export function settle<T>(value: T | Promise<T>): T {
  return value as T;
}

export async function settleAsync<T>(value: T | Promise<T>): Promise<T> {
  return await value;
}

/**
 * Throws a ForbiddenError unless the app's `authorize` hook returns true
 * for the action. The package decides: a hook that returns false or
 * nothing refuses, and so does no hook. The hook's answer is waited for,
 * so a hook that reads the user's roles from the database refuses before
 * anything is loaded. An error the hook throws is passed on unchanged.
 *
 * @server
 */
export function authorize(action: MetricsStoreAction): void {
  if (!hooks.authorize) {
    throw new ForbiddenError(
      "@elements/metrics-store: pass an authorize function to metricsStore.configure() to allow access.",
    );
  }

  if (settle(hooks.authorize(action)) !== true) {
    throw new ForbiddenError(
      "@elements/metrics-store: the authorize function did not return true, so access is refused.",
    );
  }
}

/**
 * The paid orders of a run of days, from the app's `orders` hook.
 *
 * @server
 */
export function orderRows(fromDay: Day, toDay: Day): OrderFact[] {
  if (!hooks.orders) {
    throw new Error("@elements/metrics-store: pass an orders function to metricsStore.configure().");
  }

  return settle(hooks.orders(fromDay, toDay));
}

/**
 * The lines of the paid orders of a run of days, from the app's `lines` hook.
 *
 * @server
 */
export function lineRows(fromDay: Day, toDay: Day): LineFact[] {
  if (!hooks.lines) {
    throw new Error("@elements/metrics-store: pass a lines function to metricsStore.configure().");
  }

  return settle(hooks.lines(fromDay, toDay));
}

/**
 * The carts started on each day of a run of days, from the app's `carts` hook.
 *
 * @server
 */
export function cartRows(fromDay: Day, toDay: Day): CartFact[] {
  if (!hooks.carts) {
    throw new Error("@elements/metrics-store: pass a carts function to metricsStore.configure().");
  }

  return settle(hooks.carts(fromDay, toDay));
}

/**
 * The stock of every variant now, from the app's `stock` hook.
 *
 * @server
 */
export function stockRows(): StockFact[] {
  if (!hooks.stock) {
    throw new Error("@elements/metrics-store: pass a stock function to metricsStore.configure().");
  }

  return settle(hooks.stock());
}
