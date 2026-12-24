import { AuthError, ForbiddenError, session } from "@elements/app";
import { CartFact, Day, LineFact, MetricsStoreAction, OrderFact, StockFact } from "./models";

/**
 * Plain values from the app's config.jsoc, passed as `config.metricsStore`.
 */
export interface MetricsStoreOptions {
  /** The currency every amount is written in. */
  currency?: string;
}

/**
 * Functions the app passes to the store metrics. Each may be async, and the
 * package waits for it.
 */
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
   * counted. The page asks once, for its range and the range before it.
   * A customer who ordered before those days is known by the firstDay of
   * their rows.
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
  currency: "USD",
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
 * Throws a ForbiddenError unless the app's `authorize` hook returns true
 * for the action. The package decides: a hook that returns false or
 * nothing refuses, and so does no hook. The hook's answer is waited for,
 * so a hook that reads the user's roles from the database refuses before
 * anything is loaded. An error the hook throws is passed on unchanged.
 * With nobody signed in the package throws an AuthError, which an app's
 * guard sends to sign in, and does not call the hook. The build sends each call to authorizeAsync and
 * awaits it.
 *
 * @server
 * @redirect to=authorizeAsync
 */
export function authorize(action: MetricsStoreAction): void {
  throw new Error("@elements/metrics-store: authorize() is called through authorizeAsync().");
}

/*
 * The actions a person takes with no session. The package has none: the
 * overview page is for a signed-in person.
 */
const PUBLIC_ACTIONS: ReadonlySet<MetricsStoreAction> = new Set<MetricsStoreAction>();

/** @server */
export async function authorizeAsync(action: MetricsStoreAction): Promise<void> {
  // Nobody is signed in, so the package refuses and the hook is not asked:
  // a hook never decides for a request that has no user.
  if (!PUBLIC_ACTIONS.has(action) && !session.isLoggedIn()) {
    throw new AuthError();
  }

  if (!hooks.authorize) {
    throw new ForbiddenError(
      "@elements/metrics-store: pass an authorize function to metricsStore.configure() " +
        "to allow access.",
    );
  }

  if ((await hooks.authorize(action)) !== true) {
    throw new ForbiddenError();
  }
}

/**
 * The paid orders of a run of days, from the app's `orders` hook. The build
 * sends each call to orderRowsAsync and awaits it.
 *
 * @server
 * @redirect to=orderRowsAsync
 */
export function orderRows(fromDay: Day, toDay: Day): OrderFact[] {
  throw new Error("@elements/metrics-store: orderRows() is called through orderRowsAsync().");
}

/** @server */
export async function orderRowsAsync(fromDay: Day, toDay: Day): Promise<OrderFact[]> {
  if (!hooks.orders) {
    throw new Error(
      "@elements/metrics-store: pass an orders function to metricsStore.configure().",
    );
  }

  return await hooks.orders(fromDay, toDay);
}

/**
 * The lines of the paid orders of a run of days, from the app's `lines`
 * hook. The build sends each call to lineRowsAsync and awaits it.
 *
 * @server
 * @redirect to=lineRowsAsync
 */
export function lineRows(fromDay: Day, toDay: Day): LineFact[] {
  throw new Error("@elements/metrics-store: lineRows() is called through lineRowsAsync().");
}

/** @server */
export async function lineRowsAsync(fromDay: Day, toDay: Day): Promise<LineFact[]> {
  if (!hooks.lines) {
    throw new Error("@elements/metrics-store: pass a lines function to metricsStore.configure().");
  }

  return await hooks.lines(fromDay, toDay);
}

/**
 * The carts started on each day of a run of days, from the app's `carts`
 * hook. The build sends each call to cartRowsAsync and awaits it.
 *
 * @server
 * @redirect to=cartRowsAsync
 */
export function cartRows(fromDay: Day, toDay: Day): CartFact[] {
  throw new Error("@elements/metrics-store: cartRows() is called through cartRowsAsync().");
}

/** @server */
export async function cartRowsAsync(fromDay: Day, toDay: Day): Promise<CartFact[]> {
  if (!hooks.carts) {
    throw new Error("@elements/metrics-store: pass a carts function to metricsStore.configure().");
  }

  return await hooks.carts(fromDay, toDay);
}

/**
 * The stock of every variant now, from the app's `stock` hook. The build
 * sends each call to stockRowsAsync and awaits it.
 *
 * @server
 * @redirect to=stockRowsAsync
 */
export function stockRows(): StockFact[] {
  throw new Error("@elements/metrics-store: stockRows() is called through stockRowsAsync().");
}

/** @server */
export async function stockRowsAsync(): Promise<StockFact[]> {
  if (!hooks.stock) {
    throw new Error("@elements/metrics-store: pass a stock function to metricsStore.configure().");
  }

  return await hooks.stock();
}
