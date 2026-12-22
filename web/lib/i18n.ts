export const locales = ["en", "de"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const hasLocale = (l: string): l is Locale => (locales as readonly string[]).includes(l);

export const localeNames: Record<Locale, string> = { en: "English", de: "Deutsch" };

/** Pick the right string out of an {en, de} record. */
export type L10n<T = string> = Record<Locale, T>;
