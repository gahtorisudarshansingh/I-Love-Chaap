// The sheets that open over the page: the full menu, and the outlets with their story. The order has its own file.

import { photoURL } from './live.js';
import { CATEGORIES, MENU, OUTLETS, REVIEWS } from '../data/menu.js';
import { CREDITS } from '../data/photos.js';
import { cart, rupees } from './cart.js';
import { mountCheckout, openCheckout } from './checkout.js';
import { thumbOf } from './cover.js';
import * as pace from './pace.js';
import { $, $$, escape, icon } from './plate.js';
import { leave, visit } from './router.js';

const SHOTS = [['real-malai', 'Malai chaap in a foil bowl'], ['real-tandoori', 'Tandoori chaap with onion and coriander'], ['real-changezi', 'Changezi chaap with cream'], ['real-masala', 'Masala chaap with green chutney'], ['real-paneer', 'Paneer tikka'], ['real-roll', 'Malai chaap rolls in foil']];

const sheets = { menu: $('#menu'), cart: $('#cart'), outlets: $('#outlets') };
const { menu, outlets } = sheets;
let add = () => {};
let place = 0;                                         // how far down the menu someone was

// Show what the address says is open, and nothing else.
export function syncSheets({ sheet }, { cat, item } = {}) {
  for (const [name, dialog] of Object.entries(sheets)) {
    if (dialog.open && name !== sheet) {
      if (name === 'menu') {
        place = $('.menu-body', menu).scrollTop;
        if (!pace.good()) holdPictures(true);
      }
      dialog.close();
    }
  }
  const dialog = sheets[sheet];
  if (!dialog) return;
  if (sheet === 'menu') { drawMenu(); holdPictures(false); }
  const fresh = !dialog.open;
  if (fresh) dialog.showModal();
  if (sheet === 'cart' && fresh) openCheckout();
  if (sheet !== 'menu') return;
  const body = $('.menu-body', menu);
  if (cat || item) {
    search('');
    const target = item ? $(`[data-item="${item}"]`, menu) : $(`[data-group="${cat}"]`, menu);
    if (target) body.scrollTop = target.offsetTop - body.offsetTop - (item ? 90 : 0);
  } else if (fresh) body.scrollTop = place;
  body.focus({ preventScroll: true });
}

export function mountSheets({ addToOrder }) {
  add = addToOrder;
  const quiet = window.requestIdleCallback || ((run) => setTimeout(run, 3000));
  quiet(drawMenu);                                     // 144 dishes take a slow phone a moment: not while the page opens
  mountCheckout(sheets.cart, addToOrder);
  drawOutlets();
  for (const dialog of Object.values(sheets)) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog || event.target.closest('[data-close]')) leave();
    });
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); leave(); });
  }
}

// ---------------------------------------------------------------- full menu

// On a slow line the small pictures still on their way would hold up the photograph of the dish someone has tapped.
// They stop there, and come in when the menu is opened again.
function holdPictures(stop) {
  for (const image of $$('img', menu)) {
    if (stop && !(image.complete && image.naturalWidth) && image.hasAttribute('src')) {
      image.dataset.later = image.getAttribute('src');
      image.removeAttribute('src');
    } else if (!stop && image.dataset.later) {
      image.src = image.dataset.later;
      delete image.dataset.later;
    }
  }
}

let drawn = false;
function drawMenu() {
  if (drawn) return;
  drawn = true;
  $('.chips', menu).innerHTML = CATEGORIES.map((c) => `<button type="button" data-chip="${c.id}">${escape(c.short)}</button>`).join('');
  $('.menu-body', menu).innerHTML = CATEGORIES.map((category) => `
    <section class="group" data-group="${category.id}">
      <div class="group-head"><img src="${photoURL(category)||'assets/photos/cat-'+category.id+'.webp'}" alt="" width="1200" height="390" loading="lazy" decoding="async"><h3>${escape(category.title)}</h3></div>
      <div class="dishes">${MENU.filter((item) => item.cat === category.id).map(row).join('')}</div>
    </section>`).join('') + `
    <p class="empty" hidden></p>
    <p class="menu-note">Everything here is pure veg. Dishes called mutton, chicken or fish are made from soya. Many dishes contain soya, wheat and dairy. The counter confirms your final bill on WhatsApp.</p>`;

  menu.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.look) {
      visit({ dish: button.dataset.look, sheet: null, from: 'menu' });
      return;
    }
    if (button.dataset.chip) {
      search('');
      const body = $('.menu-body', menu);
      const target = $(`[data-group="${button.dataset.chip}"]`, menu);
      body.scrollTo({ top: target.offsetTop - body.offsetTop, behavior: 'smooth' });
      return;
    }
    const buy = button.closest('.buy');
    if (!buy) return;
    const { id, label } = buy.dataset;
    if (button.classList.contains('less')) cart.change(id, label, -1);
    else add(id, label, 1, button);
  });

  $('input', menu).addEventListener('input', (event) => search(event.target.value));

  const body = $('.menu-body', menu);
  body.addEventListener('scroll', () => {
    const line = body.scrollTop + body.offsetTop + 120;
    const here = $$('.group:not([hidden])', menu).filter((group) => group.offsetTop <= line).at(-1);
    markChip(here?.dataset.group);
  }, { passive: true });
  markChip(CATEGORIES[0].id);

  cart.subscribe(() => {
    for (const buy of $$('.buy', menu)) {
      const quantity = cart.quantity(buy.dataset.id, buy.dataset.label);
      buy.classList.toggle('in', quantity > 0);
      $('.plus small', buy).textContent = quantity ? `${quantity} added` : buy.dataset.label;
    }
    const bar = $('.order-bar', menu);
    bar.hidden = !cart.count;
    bar.innerHTML = `<span>${cart.count} ${cart.count === 1 ? 'item' : 'items'}, ${rupees(cart.items - cart.discount)}${cart.discount ? ` <small>after ${cart.percent}% off</small>` : ''}</span><span>View order</span>`;
  });
}

function row(item) {
  const name = escape(item.name);
  const buys = item.prices.map(([label, price]) => `
    <div class="buy" data-id="${item.id}" data-label="${label}">
      <button class="less" type="button" aria-label="Remove one ${name}, ${label}">${icon('minus')}</button>
      <button class="plus" type="button" aria-label="Add ${name}, ${label}, ${rupees(price)}"><small>${label}</small><b>${rupees(price)}</b></button>
    </div>`).join('');
  return `
    <article class="item" data-item="${item.id}" data-text="${escape(`${item.name} ${item.desc}`.toLowerCase())}">
      <button class="look" type="button" data-look="${item.id}"><img src="${thumbOf(item.id)}" alt="" width="240" height="180" loading="lazy" decoding="async"><span><b>${name}</b><span>${escape(item.desc)}</span></span></button>
      <div class="buys">${buys}</div>
    </article>`;
}

function markChip(id) {
  const chips = $('.chips', menu);
  for (const chip of $$('button', chips)) {
    const here = chip.dataset.chip === id;
    if (here && chip.getAttribute('aria-current') !== 'true') chips.scrollTo({ left: chip.offsetLeft - chips.offsetLeft - 60, behavior: 'smooth' });
    chip.setAttribute('aria-current', here);
  }
}

function search(text) {
  const field = $('input', menu);
  if (field.value !== text) field.value = text;
  const words = text.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let found = 0;
  for (const group of $$('.group', menu)) {
    let shown = 0;
    for (const item of $$('.item', group)) {
      const match = words.every((word) => item.dataset.text.includes(word));
      item.hidden = !match;
      item.style.display = match ? '' : 'none';
      shown += match;
    }
    group.hidden = !shown;
    found += shown;
  }
  if (found) markChip($('.group:not([hidden])', menu).dataset.group);
  const empty = $('.empty', menu);
  empty.hidden = found > 0;
  empty.textContent = found ? '' : `Nothing called “${text.trim()}” on the menu. Try malai, naan or momos.`;
}

// ---------------------------------------------------------------- outlets and story

function drawOutlets() {
  $('.outlets-body', outlets).innerHTML = `
    ${OUTLETS.map((o) => `
      <article class="place">
        <h3>${o.name}</h3>
        <p>${o.lines.join(', ')}</p>
        <p><b>${o.tag}</b>. ${o.hours}</p>
        <div><a href="${o.map}" target="_blank" rel="noopener">Directions</a><a href="tel:${o.phone}">Call</a>${o.zomato ? `<a href="${o.zomato}" target="_blank" rel="noopener">Zomato</a>` : ''}${o.swiggy ? `<a href="${o.swiggy}" target="_blank" rel="noopener">Swiggy</a>` : ''}<a href="${o.review}" target="_blank" rel="noopener">Rate on Google</a></div>
      </article>`).join('')}
    <div class="story">
      <h3>It started with a van</h3>
      <p>Arjun Singh Mehra opened I Love Chaap as an evening food van outside MBPG College on Nainital Road. The queue grew, and so did the menu. In 2023 a local food channel filmed the kitchen near R.K. Tent House making up to 200 kg of chaap a day.</p>
      <div class="shots">${SHOTS.map(([name, alt]) => `<img src="assets/photos/${name}.webp" alt="${alt}" loading="lazy" width="320" height="320">`).join('')}</div>
      <h3>What people say</h3>
    </div>
    <div class="quotes">${REVIEWS.map((r) => `<blockquote>“${escape(r.text)}”<cite>${escape(r.who)}</cite></blockquote>`).join('')}</div>
    <p class="hint">Hours are from Google listings. Please call before a long drive.</p>
    <details class="credits"><summary>Photo credits</summary><p>Most pictures come from the shop's own listings and reels. These stand in for dishes it has no picture of yet:</p><ul>${Object.values(CREDITS).map((c) => `<li><a href="${c.link}" target="_blank" rel="noopener">${escape(c.what)}</a> by ${escape(c.who)}, ${c.licence}</li>`).join('')}</ul></details>`;
}
