// The words beside a dish: name, description, portions, how many, add. Shared by the pages along the
// counter and by the page every dish on the menu has.

import { itemById } from '../data/menu.js';
import { rupees } from './cart.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const icon = (name) => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
export const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const extras = (ids) => ids.map((id) => {
  const item = itemById.get(id);
  return `<div><span>${item.name}, <b>${rupees(item.prices[0][1])}</b></span><button class="quiet" type="button" data-quick="${id}">Add</button></div>`;
}).join('');

export function copyHtml({ crumb = '', options = '', also = [], after = '' }) {
  return `
    <div class="copy">
      ${crumb}
      <h2 class="title"></h2>
      <p class="desc"></p>
      ${options}
      <div class="price" role="group" aria-label="Portion"></div>
      <div class="row">
        <div class="step"><button type="button" data-less aria-label="Less">${icon('minus')}</button><output aria-live="polite">1</output><button type="button" data-more aria-label="More">${icon('plus')}</button></div>
        <button class="add" type="button"></button>
      </div>
      ${also.length ? `<div class="also">${extras(also)}</div>` : ''}
      ${after}
    </div>`;
}

export const freshChoice = (id) => {
  const { prices } = itemById.get(id);
  return { id, label: prices[prices.length - 1][0], quantity: 1 };
};

export function drawTitle(title, name) {
  const words = name.split(' ');
  const last = words.pop();
  const short = name.length <= 22 && words.length;
  title.innerHTML = short ? `${escape(words.join(' '))} <br>${escape(last)}` : escape(name);
  const longest = short ? Math.max(words.join(' ').length, last.length) : name.length / 2;
  title.classList.toggle('long', longest > 10 && name.length <= 22);
  title.classList.toggle('longer', name.length > 22);
}

// Long names step down in size until they take two lines, three at the smallest.
export function fitTitle(title) {
  const lines = () => Math.round(title.offsetHeight / parseFloat(getComputedStyle(title).lineHeight));
  if (lines() > 2 && !title.classList.contains('longer')) title.classList.add('long');
  if (lines() > 2) { title.classList.remove('long'); title.classList.add('longer'); }
}

export function drawCopy(section, choice) {
  const item = itemById.get(choice.id);
  if (!item.prices.some(([label]) => label === choice.label)) choice.label = item.prices[item.prices.length - 1][0];
  drawTitle($('.title', section), item.name);
  $('.desc', section).textContent = item.desc;
  $('.price', section).innerHTML = item.prices.length > 1
    ? item.prices.map(([label, price]) => `<button type="button" data-label="${label}" aria-pressed="${label === choice.label}"><small>${label}</small><b>${rupees(price)}</b></button>`).join('')
    : `<div class="only"><b>${rupees(item.prices[0][1])}</b><small>${item.prices[0][0] === 'Plate' ? 'One plate' : item.prices[0][0]}</small></div>`;
  const price = item.prices.find(([label]) => label === choice.label)[1];
  $('output', section).textContent = choice.quantity;
  $('.add', section).textContent = choice.quantity > 1 ? `Add ${choice.quantity} for ${rupees(price * choice.quantity)}` : 'Add to order';
}

// Clicks on the words of a dish. Returns true when the click was one of these.
export function useCopy(button, section, choice, addToOrder) {
  if (button.dataset.quick) {
    const item = itemById.get(button.dataset.quick);
    addToOrder(item.id, item.prices[0][0], 1, button);
  } else if (button.dataset.label) {
    choice.label = button.dataset.label;
    drawCopy(section, choice);
    $(`[data-label="${choice.label}"]`, section)?.focus({ preventScroll: true });
  } else if ('less' in button.dataset) {
    choice.quantity = Math.max(1, choice.quantity - 1);
    drawCopy(section, choice);
  } else if ('more' in button.dataset) {
    choice.quantity = Math.min(20, choice.quantity + 1);
    drawCopy(section, choice);
  } else if (button.classList.contains('add')) {
    addToOrder(choice.id, choice.label, choice.quantity, button);
    choice.quantity = 1;
    drawCopy(section, choice);
  } else return false;
  return true;
}

// While the 3D of a dish is still on its way: its empty plate at once, and the finished picture if it takes longer.
export const POSTER = '<div class="poster" aria-hidden="true"></div>';
const address = (file) => `url("${new URL(file, document.baseURI)}")`;
// Slow when the browser says so, or when it took long just to get this far.
const pace = { slow: (navigator.connection?.downlink ?? 10) < 1.5 || performance.now() > 2500 };
export const setPace = (slow) => { pace.slow = slow; };
export const onSlowLine = () => pace.slow || !!navigator.connection?.saveData;

// load starts the 3D. On a slow line it has to wait until the finished picture is on the page.
// seen: a picture is there. whole: the finished one is. done: the 3D has taken over.
export function standIn(section, { bare, full, tiny }, load, wait = 250) {
  let over = false;
  let seen;
  let complete;
  const first = new Promise((resolve) => { seen = resolve; });
  const whole = new Promise((resolve) => { complete = resolve; });
  const show = async (file, name, kind) => {           // whole, not line by line
    if (over) return;
    const picture = new Image();
    picture.fetchPriority = 'high';
    picture.src = file;
    await picture.decode().catch(() => {});
    if (kind !== 'soft') seen();
    if (kind === 'long') complete();
    if (over) return;
    section.style.setProperty(name, address(file));
    section.classList.add(kind);
  };
  // on a slow line the finished picture comes straight away, instead of an empty plate first
  const timers = pace.slow
    ? [setTimeout(show, wait, full, '--full', 'long')]
    : [setTimeout(show, wait, bare, '--bare', 'waiting'), setTimeout(show, wait + 1500, full, '--full', 'long')];
  if (pace.slow && tiny) show(tiny, '--tiny', 'soft');
  const loading = pace.slow ? Promise.race([whole, new Promise((resolve) => { setTimeout(resolve, 9000); })]).then(load) : load();
  const done = loading.then(() => {
    over = true;
    timers.forEach(clearTimeout);
    section.classList.remove('waiting', 'long', 'soft');
  });
  return { seen: first, whole, done };
}
