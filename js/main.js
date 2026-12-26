// The page: eight full-screen stops along the counter, and everything you can touch on them.

import { MENU, OUTLETS, itemById } from '../data/menu.js';
import { SETTINGS } from '../data/settings.js';
import { cart, rupees } from './cart.js';
import { DishView, between, neighbour, pictureOf, standInFor } from './dish.js';
import { mountNudge } from './orders.js';
import { $, $$, POSTER, copyHtml, drawCopy, freshChoice, icon, onSlowLine, setPace, standIn, useCopy } from './plate.js';
import { current, leave, leaveAll, onRoute, visit } from './router.js';
import { mountSheets, syncSheets } from './sheets.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Moving or still. The food always falls by itself; anyone who prefers a still page can stop it, and that is remembered.
const system = matchMedia('(prefers-reduced-motion: reduce)');
const calm = {
  get matches() {
    let choice = null;
    try { choice = localStorage.getItem('ilc-motion'); } catch { /* private browsing */ }
    return choice === 'off';
  },
  set(off) {
    try { localStorage.setItem('ilc-motion', off ? 'off' : 'on'); } catch { /* private browsing */ }
    document.documentElement.classList.toggle('calm', off);
  },
};
const small = matchMedia('(max-width: 540px), (max-width: 820px) and (orientation: portrait), (max-aspect-ratio: 3/4)');

// ---------------------------------------------------------------- the stops

const STATIONS = [
  { tab: 'Tandoor', cat: 'tandoor', next: 'In gravy', options: { 'malai-chaap': 'Malai', 'tandoori-chaap': 'Tandoori', 'afghani-chaap': 'Afghani', 'achari-chaap': 'Achari', 'hariyali-chaap': 'Hariyali', 'ak-47-chaap': 'AK-47' } },
  { tab: 'Gravy', cat: 'gravy', next: 'Rolls', options: { 'changezi-chaap': 'Changezi', 'veg-mutton-chaap': 'Veg Mutton', 'kali-mirch-chaap': 'Kali Mirch', 'butter-chaap': 'Butter' } },
  { tab: 'Rolls', cat: 'rolls', next: 'Momo Shomo', options: { 'malai-chaap-roll': 'Malai', 'tandoori-chaap-roll': 'Tandoori', 'masala-chaap-roll': 'Masala', 'paneer-tikka-roll': 'Paneer', 'smoky-chaap-roll': 'Smoky' } },
  { tab: 'Momo Shomo', cat: 'momos', next: 'Chinese', options: { 'tandoori-momos': 'Tandoori', 'afghani-momos': 'Afghani', 'steamed-momos': 'Steamed', 'fried-momos': 'Fried' } },
  { tab: 'Chinese', cat: 'chinese', next: 'Thalis', options: { 'chilli-chaap': 'Chilli Chaap', 'honey-chilli-paneer': 'Honey Paneer', 'veg-manchurian': 'Manchurian' } },
  { tab: 'Thali', cat: 'thali', next: 'Find us', options: { 'maharaja-thali': 'Maharaja' }, also: ['chaap-thali', 'chinese-thali'] },
];
const FIRST = 1;                                       // stations start after the opening counter
const LAST = STATIONS.length + 1;

const track = $('.track');
const tabs = $('.tabs');
const brush = $('.brush');
const live = $('.live');

function buildSections() {
  // The opening is already in index.html, so it shows before any of this has loaded. Only the numbers are added.
  const combo = itemById.get('ilc-combo-180');
  $('.counter .offer b').textContent = `${SETTINGS.firstOrderPercent}% off`;
  $('.counter .also').innerHTML = `<div><span>${combo.name}, <b>${rupees(combo.prices[0][1])}</b></span><button class="quiet" type="button" data-quick="${combo.id}">Add</button></div>`;

  const stations = STATIONS.map((station, i) => {
    const total = MENU.filter((item) => item.cat === station.cat).length;
    const names = Object.entries(station.options);
    const options = names.length > 1
      ? `<div class="options" role="group" aria-label="Choose a ${station.cat === 'gravy' ? 'gravy' : 'flavour'}">${names.map(([id, label]) => `<button type="button" data-look="${id}">${label}</button>`).join('')}</div>`
      : '';
    return `
    <section class="sec dish" data-station="${i}" aria-label="${station.tab}">
      ${POSTER}
      ${copyHtml({ options, also: station.also, after: `<button class="quiet all${station.also ? ' spare' : ''}" type="button" data-open="menu" data-cat="${station.cat}">See all ${total} in ${station.tab}</button>` })}
      <button class="next" type="button" data-step="1">${station.next}${icon('down')}</button>
    </section>`;
  }).join('');

  const goodbye = `
    <section class="sec visit" aria-label="Find us">
      <picture><img src="assets/photos/counter-night.webp" alt="The I Love Chaap counter at night, skewers of chaap hanging in the lit glass case" loading="lazy"></picture>
      <div class="copy">
        <h2 class="title">Come hungry.</h2>
        <ul class="places">${OUTLETS.filter((o) => o.main).map((o) => `
          <li><h3>${o.name}</h3><p>${o.tag}. ${o.hours}</p><a class="quiet" href="${o.map}" target="_blank" rel="noopener">Directions<span class="live"> to ${o.name}</span></a></li>`).join('')}
        </ul>
        <div class="row">
          <button class="solid" type="button" data-open="menu">Order now</button>
          <button class="quiet" type="button" data-open="outlets">All five counters and our story</button>
        </div>
        <p class="fine">Call or WhatsApp <a href="tel:+919690956715">+91 96909 56715</a>. Instagram <a href="https://www.instagram.com/ilovechaaphaldwani/" target="_blank" rel="noopener">@ilovechaaphaldwani</a><br>FSSAI 22622038000516, 22624038000872</p>
      </div>
      <button class="next" type="button" data-go="0">Back to the counter</button>
    </section>`;

  track.insertAdjacentHTML('beforeend', stations + goodbye);
  $$('.sec').forEach((section, i) => { section.style.top = `${i * 100}%`; });
  tabs.insertAdjacentHTML('beforeend', STATIONS.map((station, i) => `<button type="button" data-go="${i + FIRST}">${station.tab}</button>`).join(''));
}

buildSections();
const sections = $$('.sec');
const tabButtons = $$('button', tabs);

// ---------------------------------------------------------------- choosing a dish

const choices = STATIONS.map((station) => freshChoice(Object.keys(station.options)[0]));

function drawChoice(i) {
  const section = sections[i + FIRST];
  drawCopy(section, choices[i]);
  $$('[data-look]', section).forEach((button) => button.setAttribute('aria-pressed', button.dataset.look === choices[i].id));
  const options = $('.options', section);
  if (options && options.scrollWidth > options.clientWidth) {   // on a phone the row scrolls: keep the chosen one in view
    const chosen = $('[aria-pressed="true"]', options);
    const left = chosen.offsetLeft - options.offsetLeft - (options.clientWidth - chosen.offsetWidth) / 2;
    options.scrollTo({ left, behavior: calm.matches ? 'auto' : 'smooth' });
  }
}

function chooseLook(i, id) {
  if (choices[i].id === id) return;
  choices[i].id = id;
  choices[i].quantity = 1;
  drawChoice(i);
  if (stage) stage.scenes[i + FIRST].setLook(id);
  else showPhotograph(i);
}

// Only used where 3D is not available: the studio photograph of the chosen dish.
const photograph = (address) => `url("${new URL(address, document.baseURI)}")`;
function showPhotograph(i) {
  sections[i + FIRST].style.setProperty('--photo', photograph(pictureOf(choices[i].id)));
}

STATIONS.forEach((_, i) => drawChoice(i));

track.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const station = button.closest('[data-station]');
  if (!station) {
    if (button.dataset.quick) useCopy(button, null, null, addToOrder);
    return;
  }
  const i = Number(station.dataset.station);
  if (button.dataset.look) chooseLook(i, button.dataset.look);
  else useCopy(button, station, choices[i], addToOrder);
});

export function addToOrder(id, label, quantity, from) {
  cart.change(id, label, quantity);
  const item = itemById.get(id);
  live.textContent = `${item.name}, ${label}, added. ${cart.count} in your order, ${rupees(cart.total)}.`;
  flyHeart(from);
}

const bag = $('.bag');
function flyHeart(from) {
  if (calm.matches || !from) return;
  const a = from.getBoundingClientRect();
  const b = $('svg', bag).getBoundingClientRect();
  const host = from.closest('dialog') || document.body;  // stay above an open sheet
  host.insertAdjacentHTML('beforeend', '<svg class="flyer" viewBox="0 0 32 29"><use href="#heart"/></svg>');
  const flyer = host.lastElementChild;
  const start = [a.left + a.width / 2 - 17, a.top + a.height / 2 - 16];
  const end = [b.left + b.width / 2 - 17, b.top + b.height / 2 - 16];
  const top = Math.min(start[1], end[1]) - 90;
  const frames = Array.from({ length: 13 }, (_, k) => {
    const t = k / 12;
    const x = (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * (start[0] * 0.45 + end[0] * 0.55) + t * t * end[0];
    const y = (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * top + t * t * end[1];
    return { transform: `translate(${x}px, ${y}px) rotate(${-24 * Math.sin(t * 6)}deg) scale(${t < 0.15 ? 0.5 + t * 5 : 1.25 - 0.75 * t})`, opacity: t > 0.94 ? 0.2 : 1 };
  });
  flyer.animate(frames, { duration: 720, easing: 'cubic-bezier(.45,.05,.55,.95)' }).finished.finally(() => {
    flyer.remove();
    bag.classList.remove('bump');
    void bag.offsetWidth;
    bag.classList.add('bump');
  });
}

cart.subscribe(() => {
  const count = $('.bag-count', bag);
  count.hidden = !cart.count;
  count.textContent = cart.count;
  $('.bag-total', bag).textContent = cart.count ? rupees(cart.total) : '';
  bag.setAttribute('aria-label', cart.count ? `Your order, ${cart.count} items, ${rupees(cart.total)}` : 'Your order, empty');
  $('.offer', sections[0]).hidden = !cart.percent;
});

mountSheets({ addToOrder });
mountNudge();

// ---------------------------------------------------------------- moving between stops

let index = 0;
let position = 0;
let slide = null;
const view = new DishView($('.plates'), addToOrder);
const sliding = () => slide || view.slide;

function markTabs() {
  const here = view.open ? STATIONS.findIndex((station) => station.cat === view.item.cat) + FIRST : index;
  const appearing = brush.style.opacity !== '1';       // coming from the counter: fade in on the tab, do not sweep across
  if (appearing) brush.style.transition = 'none';
  tabButtons.forEach((button, i) => {
    const mine = i + FIRST === here;
    button.setAttribute('aria-current', mine);
    if (!mine) return;
    brush.style.width = `${button.offsetWidth}px`;
    brush.style.transform = `translateX(${button.offsetLeft}px)`;
    if (small.matches) tabs.scrollTo({ left: button.offsetLeft - (tabs.clientWidth - button.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
  });
  if (appearing) {
    void brush.offsetWidth;
    brush.style.transition = '';
  }
  brush.style.opacity = here >= FIRST && here < LAST ? 1 : 0;
  sections.forEach((section, i) => { section.inert = i !== index; });
}

function goTo(target) {
  const next = clamp(target, 0, LAST);
  if (view.open) {                                     // from a dish page straight to a stop
    index = next;
    position = next;
    track.style.transform = `translate3d(0, ${-position * 100}%, 0)`;
    leaveAll();
    expect(index);
    arrive(index);
    return;
  }
  if (next === index || slide) return;
  slide = { from: index, to: next, at: performance.now(), time: calm.matches ? 0 : Math.abs(next - index) > 1 ? 1100 : 800 };
  index = next;
  markTabs();
  expect(index);
}

// On a slow connection a picture stands in for a dish whose 3D is still loading.
function posterOf(i) {
  if (i === 0) return { bare: `assets/scenes/counter_${small.matches ? 'm' : 'd'}_empty.webp`, full: `assets/scenes/counter_${small.matches ? 'm' : 'd'}_full.webp` };
  return standInFor(choices[i - FIRST].id);
}
const waiting = new Map();
function expect(i) {
  if (i === LAST || stage?.scenes[i].ready || document.documentElement.classList.contains('flat')) return null;
  if (!waiting.has(i)) {
    const cover = standIn(sections[i], posterOf(i), () => stageHere.then((it) => it?.prepare(i)), 0);
    waiting.set(i, cover);
    cover.done.then(() => waiting.delete(i), (error) => console.warn(error));
  }
  return waiting.get(i);
}

const canStep = (direction) => (view.open ? !!neighbour(view.now.id, direction) : index + direction >= 0 && index + direction <= LAST);
function move(direction) {
  if (!view.open) { goTo(index + direction); return; }
  const next = neighbour(view.now.id, direction);
  if (next) visit({ dish: next }, { replace: true, how: 'step' });
}
const step = (() => {
  let lastStep = -1e9;
  let waiting = 0;
  return (direction) => {
    if (!canStep(direction)) return;
    const wait = 1100 - (performance.now() - lastStep);
    if (wait > 0 || sliding()) {
      clearTimeout(waiting);
      waiting = setTimeout(() => { lastStep = performance.now(); move(direction); }, Math.max(wait, 60));
      return;
    }
    lastStep = performance.now();
    move(direction);
  };
})();

const easing = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

function arrive(i) {
  const scene = stage?.scenes[i];
  if (!scene) { sections[i].classList.add('shown'); return; }
  if (stage.still) scene.finish();
  else {
    // the plates left behind are cleared, so the food falls again on every visit
    stage.scenes.forEach((other, k) => { if (k !== i && k !== 0 && other.state !== 'idle') other.rewind(); });
    scene.start();
  }
  lookAhead(i);
  // never leave someone waiting on the picture to read a price
  const wait = stage.still ? 0 : scene.ready ? 2600 : 1500;
  setTimeout(() => sections[i].classList.add('shown'), wait);
}

// ---------------------------------------------------------------- what the address says is open

const home = document.title;
onRoute((route, how, detail) => {
  const dish = itemById.has(route.dish) ? route.dish : null;
  const before = view.now?.id;
  if (dish) view.show(dish, how === 'step' && before ? between(before, dish) : 0);
  else view.close();
  document.documentElement.classList.toggle('viewing', view.open);
  track.inert = view.open;
  document.title = dish ? `${itemById.get(dish).name} | I Love Chaap, Haldwani` : home;
  if (view.open !== !!before) tag.classList.remove('on');
  if (!view.open && !route.sheet) { expect(index); arrive(index); }
  syncSheets(route, detail);
  markTabs();
});

// ---- wheel: one flick, one stop, without waiting for the wheel to go quiet
{
  const recent = [];                                   // the last eight events: size, and size per millisecond
  const mean = (key) => {
    const four = recent.slice(-4);
    return four.reduce((sum, entry) => sum + entry[key], 0) / (four.length || 1);
  };
  let armed = true;
  let lastEvent = 0;
  let lastStep = -1e9;
  addEventListener('wheel', (event) => {
    if ($('dialog[open]')) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1;
    const raw = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    const size = Math.abs(raw * scale);
    if (!size) return;
    const now = performance.now();
    const gap = now - lastEvent;
    const rate = size / clamp(gap, 8, 400);
    lastEvent = now;
    // While a dish loads, events can arrive late or added together. Just after a step those must not
    // pass for a second flick, and neither must the last few pixels of a trackpad glide.
    const settling = now - lastStep < 1300;
    const late = now - last > 100 || now - stalledAt < 250;
    const fresh = gap > 180 && !(settling && (late || size < 24));
    if (fresh) { recent.length = 0; armed = true; }
    const before = recent.at(-1);
    if (before && size < before.size * 0.97) armed = true;
    // A second flick has to rise above the event before it, not only above the average, which lags behind a peak.
    const jump = before && now - lastStep > 250 && size > 1.2 * before.size
      && size > 1.35 * mean('size') + 2 && rate > 1.35 * mean('rate');
    const impulse = armed && ((fresh && size >= 4) || jump);
    const held = recent.length >= 2 && !late && size >= 8 && size >= 0.98 * mean('size') && now - lastStep > 1100;
    recent.push({ size, rate });
    if (recent.length > 8) recent.shift();
    if (!impulse && !held) return;
    armed = false;
    lastStep = now;
    step(Math.sign(raw));
  }, { passive: false });
}

// ---- touch: one swipe, one stop
{
  let start = null;
  addEventListener('touchstart', (event) => {
    start = $('dialog[open]') || event.target.closest('.options, .tabs') ? null : [event.touches[0].clientX, event.touches[0].clientY];
  }, { passive: true });
  addEventListener('touchmove', (event) => {
    if (!start) return;
    const dx = event.touches[0].clientX - start[0];
    const dy = event.touches[0].clientY - start[1];
    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) { start = null; step(dy < 0 ? 1 : -1); }
    else if (view.open && Math.abs(dx) > 56) { start = null; step(dx < 0 ? 1 : -1); }
  }, { passive: true });
}

addEventListener('keydown', (event) => {
  if ($('dialog[open]') || event.altKey || event.ctrlKey || event.metaKey) return;
  const typing = event.target.closest('input, textarea, select');
  if (typing) return;
  if (event.key === 'Escape' && view.open) { leave(); return; }
  const forward = ['ArrowDown', 'PageDown'].includes(event.key) || (event.key === 'ArrowRight' && view.open) || (event.key === ' ' && !event.target.closest('button, a'));
  const back = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === 'ArrowLeft' && view.open);
  if (!forward && !back) return;
  event.preventDefault();
  step(forward ? 1 : -1);
});

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-go], [data-step], [data-open], [data-dish], [data-menu]');
  if (!target) return;
  if (target.dataset.go) goTo(Number(target.dataset.go));
  else if (target.dataset.dish) visit({ dish: target.dataset.dish, sheet: null });
  else if (target.dataset.menu) {                      // from a dish back to the list it came from
    if (history.state?.route?.from === 'menu') leave();
    else visit({ dish: null, sheet: 'menu' }, { replace: true, detail: { cat: target.dataset.menu } });
  }
  else if (target.dataset.step) {
    if ('watch' in target.dataset && stage && calm.matches) setMotion(true, false);
    step(Number(target.dataset.step));
  }
  else visit({ sheet: target.dataset.open }, { detail: target.dataset });
});

// ---------------------------------------------------------------- the 3D stage

let stage = null;
let arrived;                                           // called with the stage once its code is here, with null where there is no 3D
const stageHere = new Promise((done) => { arrived = done; });
const canvas = $('#stage');
const tag = Object.assign(document.createElement('div'), { className: 'tag' });
document.body.append(tag);

const SKEWERS = { malai: 'malai-chaap', tandoori: 'tandoori-chaap', afghani: 'afghani-chaap', achari: 'achari-chaap', hariyali: 'hariyali-chaap', masala: 'masala-chaap', paneer: 'paneer-tikka' };
const skewerItem = (node) => itemById.get(SKEWERS[node.name.split('_').pop()]);

function overSkewer(event) {
  if (!stage || index !== 0 || slide || view.open || $('dialog[open]') || event.target.closest('.copy, .nav, .next')) return null;
  return stage.hit(event.clientX, event.clientY);
}
let hovered = null;
addEventListener('pointermove', (event) => {
  if (!stage || event.pointerType === 'touch') return;
  if (!calm.matches) {
    stage.pointer.x = (event.clientX / innerWidth) * 2 - 1;
    stage.pointer.y = (event.clientY / innerHeight) * 2 - 1;
  }
  const hit = overSkewer(event);
  document.documentElement.style.cursor = hit ? 'pointer' : '';
  if (!hit) { hovered = null; tag.classList.remove('on'); return; }
  if (hit.node !== hovered) {
    hovered = hit.node;
    const item = skewerItem(hit.node);
    tag.innerHTML = `${item.name}<b>${rupees(item.prices[0][1])}</b>`;
    if (!calm.matches) stage.nudge(hit.node);
  }
  tag.style.transform = `translate(calc(${hit.x}px - 50%), ${hit.bottom + 8}px)`;
  tag.classList.add('on');
});
addEventListener('click', (event) => {
  const hit = overSkewer(event);
  if (!hit) return;
  const item = skewerItem(hit.node);
  stage.nudge(hit.node, 0.2);
  tag.classList.remove('on');
  if (item.id in STATIONS[0].options) {
    chooseLook(0, item.id);
    setTimeout(() => goTo(FIRST), calm.matches ? 0 : 260);
  } else {
    visit({ dish: item.id, sheet: null });
  }
});

let last = performance.now();
let stalledAt = -1e9;                                  // the last time the page was too busy to draw
let skip = false;
function tick(now) {
  requestAnimationFrame(tick);
  if (now - last > 120) stalledAt = now;
  const dt = Math.min((now - last) / 1000, 0.05);
  if (slide) {
    const t = slide.time ? clamp((now - slide.at) / slide.time, 0, 1) : 1;
    position = slide.from + (slide.to - slide.from) * easing(t);
    track.style.transform = `translate3d(0, ${-position * 100}%, 0)`;
    if (t >= 1) { slide = null; position = index; arrive(index); }
  }
  if (stage) {
    const list = view.open ? view.frame(now) : null;
    const scene = stage.scenes[index];
    const busy = view.open ? view.busy : slide || scene?.moving;
    skip = !busy && small.matches ? !skip : false;       // phones idle at half rate to save battery
    const hidden = $('dialog[open]') && !busy;
    stage.resting = small.matches && !busy;
    const drawn = calm.matches ? 0 : dt * (stage.resting ? 2 : 1);
    if (!skip && !hidden) {
      if (list) stage.draw(drawn, list);
      else if (index !== LAST || slide) {
        if (scene?.state === 'building' && scene.clock >= scene.spec.reveal) sections[index].classList.add('shown');
        stage.frame(drawn, position);
      }
    }
  } else if (view.slide) view.frame(now);
  last = now;
}

// Tell the stage which part of the opening screen the words leave free on a phone.
function measureOpening() {
  if (!stage) return;
  const copy = $('.copy', sections[0]);
  const next = $('.next', sections[0]);
  const floor = next.offsetTop || innerHeight - 16;
  stage.free = [(copy.offsetTop + copy.offsetHeight + 8) / innerHeight, floor / innerHeight];
}

// No 3D here: show the finished studio photographs instead. Ordering works exactly the same.
function showPhotographs(reason) {
  console.warn('3D is not available here, using photographs.', reason);
  stage = null;
  canvas.classList.remove('on');
  motionSwitch?.remove();
  view.stage = null;
  sections[0].style.setProperty('--photo', photograph(`assets/scenes/counter_${small.matches ? 'm' : 'd'}_full.webp`));
  STATIONS.forEach((_, i) => showPhotograph(i));
  sections.forEach((section) => section.classList.add('shown'));
  document.documentElement.classList.add('flat');
}

// The 3D comes in behind the picture of the counter: first something to look at, then the heavy part.
const HEAVY = ['js/stage.js', 'js/shaders.js', 'js/shapes.js', 'vendor/three.module.min.js', 'vendor/three.core.min.js'];
async function openStage() {
  const atMost = (time) => new Promise((done) => { setTimeout(done, time); });
  if (!view.open) {
    const counter = expect(0);
    await Promise.race([counter.seen, atMost(3500)]);
    if (performance.now() > 1500) await Promise.race([counter.whole, atMost(7000)]);      // slow line: the skewers first, the 3D after
  }
  for (const file of HEAVY) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href: file }));
  try {
    const { Stage } = await import('./stage.js');
    stage = new Stage(canvas, { phone: small.matches });
  } catch (error) {
    showPhotographs(error);
    arrived(null);
    return;
  }
  stage.still = calm.matches;
  measureOpening();
  canvas.addEventListener('webglcontextlost', () => showPhotographs('graphics memory was taken away'), { once: true });
  canvas.classList.add('on');
  if (stage.still) stage.scenes.forEach((scene) => scene.finish());
  arrived(stage);
  view.attach(stage);
  offerMotion();
  if (view.open) return;
  expect(index);
  arrive(index);
  await stage.prepare(index)?.catch(() => {});
  setPace(performance.now() > 6000);                   // a slow connection: show finished pictures sooner from here on
}

// Fetch the next two dishes while someone looks at this one. On a slow line each loads when it is needed.
async function lookAhead(from) {
  if (onSlowLine()) return;
  for (const i of [from + 1, from + 2]) await stage?.prepare(i, true).catch((error) => console.warn(error));
}

// Some computers have animation effects switched off. Respect that, but let people choose to see the food move.
let motionSwitch = null;
function drawSwitch() {
  if (!motionSwitch) return;
  const word = calm.matches ? 'Play' : 'Stop';
  motionSwitch.innerHTML = `${icon(calm.matches ? 'play' : 'pause')}<span>${word}<span class="rest"> animations</span></span>`;
  motionSwitch.setAttribute('aria-label', `${word} animations`);
}
function setMotion(on, replay = true) {
  calm.set(!on);
  stage.still = !on;
  stage.pointer.x = stage.pointer.y = 0;
  stage.scenes.forEach((scene, i) => (on && (replay || i !== index) ? scene.rewind() : scene.finish()));
  if (view.open) { view.now.scene.rewind(); if (on) view.now.scene.start(); else view.now.scene.finish(); }
  sections.forEach((section, i) => { if (i !== 0 && i !== index) section.classList.toggle('shown', !on); });
  if (on && replay) arrive(index);
  drawSwitch();
}
function offerMotion() {
  if (!system.matches && !calm.matches) return;
  motionSwitch = Object.assign(document.createElement('button'), { type: 'button', className: 'motion' });
  motionSwitch.addEventListener('click', () => setMotion(calm.matches));
  $('.links').prepend(motionSwitch);
  drawSwitch();
}

addEventListener('resize', () => {
  markTabs();
  if (!stage) return;
  stage.setPhone(small.matches);
  stage.resize();
  measureOpening();
});
document.fonts?.ready.then(() => { markTabs(); measureOpening(); });
markTabs();
if (calm.matches) sections.forEach((section) => section.classList.add('shown'));   // still mode: nothing to wait for
requestAnimationFrame(tick);
openStage();

const first = current();                               // a link can open a dish or a sheet right away
if (first.dish || first.sheet) visit({}, { replace: true });

window.__early?.click();                               // pressed before all of this had loaded
window.__menu = { goTo, step, visit, view, get idx() { return index; }, get stage() { return stage; }, cart };
