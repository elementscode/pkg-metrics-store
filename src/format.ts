/* How the templates write money, months and days. */

const whole = new Map<string, Intl.NumberFormat>();

/** An amount of whole cents in whole units of its currency, such as "$12,400". */
export function money(cents: number, currency: string = "USD"): string {
  const code = currency || "USD";
  let formatter = whole.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: code, maximumFractionDigits: 0 });
    whole.set(code, formatter);
  }

  return formatter.format(cents / 100);
}

const compact = new Map<string, Intl.NumberFormat>();

/** An amount of whole units for a chart's axis, such as "$620K". */
export function compactMoney(amount: number, currency: string = "USD"): string {
  const code = currency || "USD";
  let formatter = compact.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: code, notation: "compact" });
    compact.set(code, formatter);
  }

  return formatter.format(amount);
}

const MONTH: Intl.DateTimeFormatOptions = { month: "short", year: "2-digit", timeZone: "UTC" };

/** A month such as "2026-12" as "Dec 26". */
export function monthName(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", MONTH);
}

const MONTH_ONLY: Intl.DateTimeFormatOptions = { month: "long", timeZone: "UTC" };

/** A month such as "2026-08" as its name alone: "August". */
export function monthWord(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", MONTH_ONLY);
}

const MONTH_LONG: Intl.DateTimeFormatOptions = { month: "long", year: "numeric", timeZone: "UTC" };

/** A month such as "2026-08" in words: "August 2026". */
export function monthLong(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", MONTH_LONG);
}

const DAY: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeZone: "UTC" };

/** A day such as "2026-12-14" as "Dec 14, 2026". */
export function dayName(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", DAY);
}
