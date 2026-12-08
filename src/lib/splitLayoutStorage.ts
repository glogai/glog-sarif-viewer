// How the list and detail split is saved between visits: the list's width is kept, a collapse is
// not, so every visit starts with the list open at the width it last had.

export const LIST_PANEL = 'findings-pane';
export const DETAIL_PANEL = 'detail-pane';

/** The list's width as a percentage of the page: its default and the range a drag allows. */
export const LIST_SIZE = { initial: 32, min: 22, max: 45 };

export const SPLIT_STORAGE_KEY = 'glog-sarif-split';
// Where versions before 1.0 kept it (react-resizable-panels 2 wrote the whole layout).
const LEGACY_KEY = 'react-resizable-panels:glog-sarif-split';

const inRange = (size: unknown): size is number =>
  typeof size === 'number' && Number.isFinite(size) && size >= LIST_SIZE.min && size <= LIST_SIZE.max;

/** The list width from the legacy layout: its open width, or the width it had before a collapse. */
const fromLegacy = (saved: string | null): number | null => {
  if (!saved) return null;
  try {
    for (const entry of Object.values(JSON.parse(saved) as Record<string, { expandToSizes?: Record<string, number>; layout?: number[] }>)) {
      const size = entry.layout?.[0] || entry.expandToSizes?.[LIST_PANEL];
      if (inRange(size)) return size;
    }
  } catch { /* unreadable: use the default */ }
  return null;
};

/** The width to open the list at, from what was saved (the current key first, then the legacy one). */
export const parseListSize = (saved: string | null, legacy: string | null = null): number => {
  const size = saved === null ? null : Number(saved);
  if (inRange(size)) return size;
  return fromLegacy(legacy) ?? LIST_SIZE.initial;
};

export const readListSize = (): number => {
  try {
    return parseListSize(localStorage.getItem(SPLIT_STORAGE_KEY), localStorage.getItem(LEGACY_KEY));
  } catch {
    return LIST_SIZE.initial; // storage blocked
  }
};

/** Keeps the width of an open list; a collapsed one (size 0) leaves the saved width as it is. */
export const saveListSize = (size: number) => {
  if (!inRange(size)) return;
  try { localStorage.setItem(SPLIT_STORAGE_KEY, String(Math.round(size * 100) / 100)); } catch { /* storage blocked: the width is not kept */ }
};
