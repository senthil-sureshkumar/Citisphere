/** Calendar dates are stored at UTC midnight, so they are read in UTC to avoid a one-day shift. */
export function shortDate(value?: string | null, empty = '—') {
  return value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : empty;
}

/** "1 person", "2 people": keeps counts grammatical everywhere. */
export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** One date format for timestamps and dates across the product: "30 Nov 2026" (viewer's local time). */
export function formatDate(value?: string | number | Date | null, empty = '—') {
  if (value === null || value === undefined || value === '') return empty;
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The same date style with the time, for "when did this happen": "30 Nov 2026, 4:05 pm". */
export function formatDateTime(value?: string | number | Date | null, empty = '—') {
  if (value === null || value === undefined || value === '') return empty;
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// Same rule as the APIs: blank, or 6+ digits using only digits, spaces and + - ( ) .
export const PHONE_PATTERN = '\\s*|\\s*(?=(\\D*\\d){6})[0-9+\\(\\) .\\-]+\\s*';
export const PHONE_HINT = 'Enter a phone number with at least 6 digits.';
