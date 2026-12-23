import { Stat } from "./models";

/* How the templates write money, counts, rates, days, months and changes. */

const whole = new Map<string, Intl.NumberFormat>();

/** An amount of whole cents in whole units of its currency, such as "$12,400". */
export function money(cents: number | null, currency: string = "USD"): string {
  if (cents === null) {
    return "n/a";
  }

  const code = currency || "USD";
  let formatter = whole.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    });
    whole.set(code, formatter);
  }

  return formatter.format(cents / 100);
}

const exact = new Map<string, Intl.NumberFormat>();

/** An amount of whole cents with its cents written, such as "$84.20". */
export function moneyWithCents(cents: number | null, currency: string = "USD"): string {
  if (cents === null) {
    return "n/a";
  }

  const code = currency || "USD";
  let formatter = exact.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: code });
    exact.set(code, formatter);
  }

  return formatter.format(cents / 100);
}

const compact = new Map<string, Intl.NumberFormat>();

/** An amount of whole units for a chart's axis, such as "$620K". */
export function compactMoney(amount: number, currency: string = "USD"): string {
  const code = currency || "USD";
  let formatter = compact.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      notation: "compact",
    });
    compact.set(code, formatter);
  }

  return formatter.format(amount);
}

const counts = new Intl.NumberFormat("en-US");

/** A count such as "1,204". */
export function count(value: number | null): string {
  return value === null ? "n/a" : counts.format(value);
}

/** A count with its noun: "1 order", "12 orders". */
export function counted(value: number, one: string, many: string): string {
  return `${count(value)} ${value === 1 ? one : many}`;
}

/** A share from 0 to 1 as a percentage with one decimal: 0.054 is "5.4%". */
export function percent(rate: number | null): string {
  return rate === null ? "n/a" : `${(rate * 100).toFixed(1)}%`;
}

const MONTH: Intl.DateTimeFormatOptions = { month: "short", year: "2-digit", timeZone: "UTC" };

/** A month such as "2026-12" as "Dec 26". */
export function monthName(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", MONTH);
}

const SHORT_DAY: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", timeZone: "UTC" };

/** A day such as "2026-12-01" with no year: "Dec 1". */
export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", SHORT_DAY);
}

const DAY: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeZone: "UTC" };

/** A day such as "2026-12-14" as "Dec 14, 2026". */
export function dayName(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", DAY);
}

function signed(text: string, value: number): string {
  return value > 0 ? `+${text}` : text;
}

/**
 * What a card writes when a change cannot be worked out: "Change unknown
 * against the 30 days before". An unknown change is never written as 0%.
 */
export function unknownChange(before: string): string {
  return `Change unknown against ${before}`;
}

/**
 * The change of a money or count Stat as a percentage of the earlier
 * number, followed by what it is compared with: "+4.2% from the 30 days
 * before". With no earlier number, or an earlier number of zero, no
 * percentage exists and the change is written as unknown.
 */
export function relativeChange(stat: Stat, before: string): string {
  if (stat.change === null || !stat.previous) {
    return unknownChange(before);
  }

  const rate = stat.change / stat.previous;

  return `${signed(percent(rate), rate)} from ${before}`;
}

/**
 * The change of a rate Stat in percentage points: "-0.8 pts from the 30
 * days before". When either rate is missing the change is written as
 * unknown.
 */
export function pointChange(stat: Stat, before: string): string {
  if (stat.change === null) {
    return unknownChange(before);
  }

  const points = stat.change * 100;

  return `${signed(points.toFixed(1), points)} pts from ${before}`;
}

/**
 * Whether a change is good news, bad news or neither, as the tone of a
 * StatCard from @elements/ui. An unknown change is neither.
 */
export function changeTone(stat: Stat): "good" | "bad" | "neutral" {
  if (stat.change === null || stat.change === 0) {
    return "neutral";
  }

  return stat.change > 0 ? "good" : "bad";
}

/** A variant's name with its product: "Dutch Oven, Moss", or the product alone with no options. */
export function variantName(productTitle: string, variantTitle: string): string {
  return variantTitle === "" ? productTitle : `${productTitle}, ${variantTitle}`;
}
