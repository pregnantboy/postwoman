import { api, kept } from './api.js';

// Moving between the bar's tabs without a flash of the loading layout: a page starts from the last answer it got
// (`kept`, api.ts) and refreshes behind it, and pointing at a tab, or focusing it, gets its code, art and data early.
// Nothing here runs on page load, so the home page's budgets (D-075, IE-55) don't change.

/** How long a click waits for a tab that is already on its way, before the page shows its own loading state. */
const WAIT_MS = 400;

/** The campaign list as the tab opens it: no search or filter, newest first. */
export const CAMPAIGNS = '/api/campaigns?sort=created_desc&page=1';

/** GET `path` and keep the answer for the page's next visit. */
export async function load<T>(path: string): Promise<T> {
  const answer = await api<T>('GET', path);
  kept.set(path, answer);
  return answer;
}

const pictures = new Map<string, HTMLImageElement>(); // held, so the browser keeps them ready to draw
function picture(url: string): Promise<unknown> {
  let img = pictures.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    pictures.set(url, img);
  }
  return img.decode().catch(() => pictures.delete(url));
}

const TABS = {
  '/campaigns': { data: CAMPAIGNS, art: () => import('./campaigns/art.js') },
  '/lists': { data: '/api/lists', art: () => import('./lists/ListsPage.js') },
  '/settings/api-keys': { data: '/api/api-keys', art: () => import('./settings/ApiKeysPage.js') },
};
export type Tab = keyof typeof TABS;

/** The tab's pictures, and the postie's move to them from the tab we're on. */
async function drawings(tab: Tab) {
  const [{ art }, here, { ready }] = await Promise.all([TABS[tab].art(), TABS[location.pathname as Tab]?.art(), import('./postie/move.js')]);
  await Promise.all(Object.values(art).map(picture));
  await ready({ ...here?.art, ...art });
}

const coming = new Map<Tab, Promise<unknown>>();

/** Get a tab ready. A failure is left to the page, which asks again and shows its own error. */
export function warm(tab: Tab): void {
  if (coming.has(tab)) return;
  const { data } = TABS[tab];
  const all = Promise.allSettled([drawings(tab), kept.has(data) ? null : load(data)]);
  coming.set(tab, all);
  void all.then(() => coming.delete(tab));
}

/** The tab's route loader: the old page stays while a tab on its way arrives. It never fetches by itself. */
export const arrived = (tab: Tab) => async () => {
  const all = coming.get(tab);
  if (all) await Promise.race([all, new Promise((done) => setTimeout(done, WAIT_MS))]);
  return null;
};
