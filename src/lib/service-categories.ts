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

/**
 * Salons are free to type any service category, so real data can contain
 * categories such as "Дамски фризьорски услуги" or "Боядисване" instead of the
 * canonical "Фризьорски услуги". These keyword aliases make the coarse
 * category pills match those real-world categories too.
 */
export const SERVICE_CATEGORY_ALIASES: Record<string, string[]> = {
  'Фризьорски услуги': [
    'фризьор',
    'коса',
    'подстриг',
    'прическа',
    'боядис',
    'кичури',
    'балеаж',
    'омбре',
    'тониране',
    'кератин',
    'дарсонвал',
    'фрикция',
  ],
  'Бръснарски услуги': ['бръснар', 'брада', 'мъжк', 'подстригване'],
  'Маникюр и Педикюр': ['маникюр', 'педикюр', 'нокт', 'гелак'],
  'Козметични процедури': [
    'козмет',
    'лице',
    'кожа',
    'пилинг',
    'хиалурон',
    'ботокс',
    'микродерма',
  ],
  'Масажи и СПА': ['масаж', 'спа', 'релакс', 'wellness'],
  'Мигли и вежди': ['мигл', 'вежд', 'лаш'],
  'Грим': ['грим', 'makeup'],
  'Епилация и депилация': ['епилац', 'депилац', 'кола'],
  'Грижа за тялото': ['тяло', 'body'],
};

/** Case-insensitive check that a service belongs to the given category. */
export function serviceMatchesCategory(
  service: { category?: string | null; name?: string | null },
  category: string
): boolean {
  if (service.category === category) return true;

  const aliases = SERVICE_CATEGORY_ALIASES[category];
  if (!aliases) return false;

  const categoryValue = (service.category ?? '').toLocaleLowerCase('bg');
  if (aliases.some((alias) => categoryValue.includes(alias))) return true;

  // Only fall back to the service name when the salon left the category empty
  // or generic; otherwise e.g. "Боядисване на вежди" would incorrectly match
  // the hair category because of the "боядис" keyword.
  const isGeneric = !categoryValue || categoryValue === 'други' || categoryValue === 'other';
  if (!isGeneric) return false;

  const nameValue = (service.name ?? '').toLocaleLowerCase('bg');
  return aliases.some((alias) => nameValue.includes(alias));
}
