// Platform-level defaults defined in §43 of the Eventra spec.
// These are *defaults*, not hard assumptions: every event still
// stores its own timezone, and every order stores its own currency.

// Default currency for Eventra pricing (Nigerian Naira).
// Stored on Order/Payment explicitly so other currencies can be
// added later without a schema change.
export const DEFAULT_CURRENCY = 'NGN' as const;

// IANA timezone identifier for the platform's scheduling default.
// Used for reminders and "today" / "this weekend" filters.
export const DEFAULT_TIMEZONE = 'Africa/Lagos' as const;

// Convenience type aliases so consumers can narrow safely without
// re-typing the literal strings.
export type DefaultCurrency = typeof DEFAULT_CURRENCY;
export type DefaultTimezone = typeof DEFAULT_TIMEZONE;
