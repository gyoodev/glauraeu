/**
 * Maps the short category ids used by the animated category bar / URL query
 * (`/salons?category=hair`) to the full Bulgarian service category names that
 * are stored on salon services and used by the catalog filter sidebar.
 */
export const CATEGORY_QUERY_TO_SERVICE_CATEGORY: Record<string, string> = {
  hair: 'Фризьорски услуги',
  nails: 'Маникюр и Педикюр',
  spa: 'Масажи и СПА',
  face: 'Козметични процедури',
  barber: 'Бръснарски услуги',
};

export const SERVICE_CATEGORY_TO_QUERY: Record<string, string> = Object.fromEntries(
  Object.entries(CATEGORY_QUERY_TO_SERVICE_CATEGORY).map(([id, name]) => [name, id])
);

/** Categories that are handled specially and do not map to a service category. */
export const SPECIAL_CATEGORY_QUERIES = ['all', 'promo'] as const;

export type SpecialCategoryQuery = (typeof SPECIAL_CATEGORY_QUERIES)[number];

export function resolveServiceCategory(query: string | null | undefined): string | undefined {
  if (!query) return undefined;
  return CATEGORY_QUERY_TO_SERVICE_CATEGORY[query];
}
