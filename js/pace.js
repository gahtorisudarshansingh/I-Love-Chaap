// Is there time for a fall? This watches how fast files come in and how well the phone draws.
// On a slow line or a slow phone every dish is a photograph, there at once, and nothing heavy is fetched.
// As soon as the line is good again the 3D comes in behind the page and the next dish falls.

const ENOUGH = 125;                                    // KB a second, one megabit. Below this 3D is not worth starting on
const LATELY = 60e3;                                   // how long a measurement counts
const STUTTER = 55;                                    // milliseconds a frame: about 18 pictures a second
const KEY = 'ilc-light';                               // remembers a phone that could not keep up
const WEEK = 7 * 864e5;

const { connection, deviceMemory, hardwareConcurrency } = navigator;

// ---------------------------------------------------------------- the line

const bursts = [];                                     // the last downloads: from, to, KB. Files that came in side by side count as one

function note(entries) {
  for (const { transferSize, encodedBodySize, responseStart, startTime, responseEnd } of entries) {
    // files out of the browser's own store say nothing, and very small ones too little
    if (!(encodedBodySize > 5000) || transferSize < encodedBodySize) continue;
    const burst = { from: responseStart || startTime, to: responseEnd, size: encodedBodySize / 1024 };
    while (bursts.at(-1)?.to > burst.from) {
      const { from, to, size } = bursts.pop();
      burst.from = Math.min(burst.from, from);
      burst.to = Math.max(burst.to, to);
      burst.size += size;
    }
    bursts.push(burst);
  }
  bursts.splice(0, bursts.length - 6);
}
note(performance.getEntriesByType('resource'));
try {
  new PerformanceObserver((list) => note(list.getEntries())).observe({ type: 'resource' });
} catch { /* an older browser: then the second that anyone waits is the only measure */ }

// KB a second when something last came in, null when that is too long ago or was too little to tell.
export function speed() {
  let size = 0;
  let time = 0;
  for (const burst of [...bursts].reverse()) {
    if (size >= 20 || burst.to < performance.now() - LATELY) break;
    size += burst.size;
    time += burst.to - burst.from;
  }
  return size < 18 ? null : (size / Math.max(time, 8)) * 1000;
}

export function good() {
  if (connection?.saveData) return false;
  const measured = speed();
  if (measured !== null) return measured >= ENOUGH;
  return !/2g|3g/.test(connection?.effectiveType || '');
}

// Would this many KB be here, and laid out, within the time someone waits? Worth a try as long as nothing is known.
export function inTime(size, time) {
  const measured = speed();
  return !slowStart && (measured === null || (size / measured) * 1000 < time * 1.2);
}

// Are these files in the browser's own store, from an earlier visit? Then they cost no time, however slow the line is.
const missed = new Map();                              // files that were not there, and when that was
export async function stored(names) {
  for (const name of names) {
    if (performance.now() - (missed.get(name) ?? -LATELY) < LATELY) return false;
    const there = await fetch(name, { cache: 'only-if-cached', mode: 'same-origin' })
      .then((answer) => { answer.body?.cancel(); return answer.ok; }, () => false);
    if (!there) { missed.set(name, performance.now()); return false; }
  }
  return true;
}

export const onChange = (listener) => connection?.addEventListener?.('change', listener);

// ---------------------------------------------------------------- the phone

let weak = !!deviceMemory && (deviceMemory <= 2 || hardwareConcurrency <= 2);
try {
  if (Date.now() - Number(localStorage.getItem(KEY) || 0) < WEEK) weak = true;
} catch { /* private browsing */ }

export const able = () => !weak;

// A phone that takes long to put the page together also takes long to lay out a dish. It shows the photograph
// first and gets the 3D ready behind it. Told by main.js, in milliseconds.
let slowStart = false;
export const opened = (time) => { slowStart = time > 400; };

// No 3D from here on. remember: this phone tried and could not keep up, so it is not asked again for a week.
export function giveUp(remember = false) {
  weak = true;
  if (!remember) return;
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private browsing */ }
}

// Called with the length of every frame of a fall, or with null when nothing falls.
// True once a second of it has gone by and most of it stuttered.
const frames = [];
export function stutters(time) {
  if (time === null) { frames.length = 0; return false; }
  frames.push(time);
  if (frames.reduce((sum, one) => sum + one, 0) < 1000) return false;
  const middle = frames.sort((a, b) => a - b)[frames.length >> 1];
  frames.length = 0;
  return middle > STUTTER;
}

// ---------------------------------------------------------------- both

let still = false;                                     // animations switched off: the photographs show the same
export const setStill = (on) => { still = on; };

// Is 3D wanted at all, and is it worth fetching right now?
export const wanted = () => !still && able() && !connection?.saveData;
export const fit = () => wanted() && good();
