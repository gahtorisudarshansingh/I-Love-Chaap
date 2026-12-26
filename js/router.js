// What is open lives in the address bar: the Back button closes one layer at a time, and any dish can be shared.
//
//   #dish/malai-chaap    one dish, full screen
//   #menu  #order  #find-us    the sheets

const SHEETS = { menu: 'menu', order: 'cart', 'find-us': 'outlets' };
const NAMES = Object.fromEntries(Object.entries(SHEETS).map(([name, sheet]) => [sheet, name]));
const listeners = new Set();
const blank = { dish: null, sheet: null };

function fromAddress() {
  const [name = '', value = ''] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  if (name === 'dish') return { ...blank, dish: value };
  return { ...blank, sheet: SHEETS[name] || null };
}

function address({ dish, sheet }) {
  if (sheet) return `#${NAMES[sheet]}`;
  if (dish) return `#dish/${dish}`;
  return location.pathname + location.search;
}

let route = history.state?.route || fromAddress();
let depth = history.state?.depth || 0;

const tell = (how, detail) => listeners.forEach((listener) => listener(route, how, detail));

export const current = () => route;

// Open something. replace: true swaps the top layer instead of adding one to go back to.
export function visit(change, { replace = false, how = 'open', detail } = {}) {
  route = { ...route, ...(replace ? {} : { from: null }), ...change };     // from: the sheet a dish was opened from
  if (!replace) depth += 1;
  history[replace ? 'replaceState' : 'pushState']({ route, depth }, '', address(route));
  tell(how, detail);
}

// Close the top layer.
export function leave() {
  if (depth > 0) history.back();
  else visit(route.sheet ? { sheet: null } : blank, { replace: true, how: 'back' });
}

// Straight to the counter pages, whatever is open.
export function leaveAll() {
  if (!route.dish && !route.sheet) return;
  visit(blank, { how: 'back' });
}

export function onRoute(listener) {
  listeners.add(listener);
}

addEventListener('popstate', (event) => {
  route = event.state?.route || fromAddress();
  depth = event.state?.depth || 0;
  tell('back');
});
