/** Sections of the start page in their default order. Add new ones here and in app/[lang]/page.tsx. */
export const HOME_ORDER = ["pinned", "collections", "continue", "popular", "flows", "families", "info"] as const;
export type SectionId = (typeof HOME_ORDER)[number];
