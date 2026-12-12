// Filter values shared by the browser and the server. Kept free of zod so
// client components can import them without shipping the schema library.

export const EVENT_TYPE_FILTERS = ['all', 'livehouse', 'concert', 'festival'] as const;
export const DATE_PRESETS = ['all', 'tonight', 'weekend', '30d'] as const;
export const PRICE_PRESETS = ['all', 'free', '150', '300'] as const;

export type EventTypeFilter = (typeof EVENT_TYPE_FILTERS)[number];
export type DatePreset = (typeof DATE_PRESETS)[number];
export type PricePreset = (typeof PRICE_PRESETS)[number];
