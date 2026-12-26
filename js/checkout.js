// The order sheet: what is in the order, who it is for, and the two ways to place it.
// Pay by UPI right here, or send it to the counter on WhatsApp.

import { OUTLETS, itemById } from '../data/menu.js';
import { SETTINGS } from '../data/settings.js';
import { cart, outletOf, rupees, whatsapp } from './cart.js';
import { describe, orders, reviewLink } from './orders.js';
import { $, $$, escape, icon } from './plate.js';
import { visit } from './router.js';

const SUGGEST = [['rumali-roti', 'Piece'], ['butter-naan', 'Piece'], ['mint-chutney', 'Cup'], ['boondi-raita', 'Cup']];
const MODES = ['Pickup', 'Delivery', 'Dine-in'];
const touch = matchMedia('(pointer: coarse)').matches;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const preview = ['localhost', '127.0.0.1'].includes(location.hostname);   // on the owner's own computer the payment step can be looked at

let sheet;
let pending = null;                                    // the order that is being paid or sent

export function openCheckout() {
  show(pending?.step || 'basket');
}

function show(step) {
  if (pending) pending.step = step;
  for (const part of $$('[data-part]', sheet)) part.hidden = part.dataset.part !== step;
  $('h2', sheet).textContent = { basket: 'Your order', pay: 'Pay by UPI', check: 'Your order', placed: 'Your order' }[step];
  if (step === 'basket') drawBasket();
  $('.cart-body', sheet).scrollTop = 0;
}

export function mountCheckout(dialog, add) {
  sheet = dialog;
  const { state } = cart;
  const field = (name, label, control, warning = '') => `<label class="field" data-field="${name}"><span>${label}</span>${control}${warning ? `<em hidden>${warning}</em>` : ''}</label>`;
  $('.cart-body', sheet).innerHTML = `
    <div data-part="basket">
      <div class="blank"><p>Nothing here yet. Start with a half plate of malai chaap, then see where the evening goes.</p><button class="solid" type="button" data-browse>Open the menu</button></div>
      <div class="filled">
        <div class="lines"></div>
        <div class="with"><h3>Goes well with it</h3><div></div></div>
        <dl class="sum"></dl>
        <form class="form" novalidate>
          <div class="segment" role="group" aria-label="How would you like it?">${MODES.map((mode) => `<button type="button" data-mode="${mode}">${mode}</button>`).join('')}</div>
          ${field('outlet', 'Counter', `<select name="outlet">${OUTLETS.filter((o) => o.order).map((o) => `<option value="${o.id}">${o.name}, ${o.tag.toLowerCase()}</option>`).join('')}</select>`)}
          ${field('name', 'Your name', `<input name="name" autocomplete="name" maxlength="60" value="${escape(state.name)}">`, 'Please add your name so the counter knows whose order it is.')}
          ${field('phone', 'Mobile number', `<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="17" value="${escape(state.phone)}">`, 'Please add a 10-digit mobile number so the counter can reach you.')}
          ${field('address', 'Delivery address and landmark', `<textarea name="address" rows="2" autocomplete="street-address" maxlength="240">${escape(state.address)}</textarea>`, 'Please add an address with a landmark.')}
          ${field('note', 'Anything else? (optional)', `<input name="note" maxlength="160" placeholder="Less spicy, extra onion" value="${escape(state.note)}">`)}
          <div class="ways">
            <button class="solid" type="submit" value="upi"></button>
            <button class="send" type="submit" value="whatsapp">Order on WhatsApp</button>
          </div>
          <p class="hint"></p>
        </form>
      </div>
      <section class="past"></section>
    </div>
    <div data-part="pay" class="pay" hidden></div>
    <div data-part="check" class="told" hidden>
      <h3>Did it send?</h3>
      <p>Your order is written out in WhatsApp. It reaches the counter once you press send there.</p>
      <div><button class="solid" type="button" data-sent>Yes, it is sent</button><button class="outline" type="button" data-to="basket">Not yet, go back</button></div>
    </div>
    <div data-part="placed" class="told" hidden></div>`;

  const form = $('.filled form', sheet);
  form.elements.outlet.value = state.outlet;
  form.addEventListener('input', (event) => {
    cart.update({ [event.target.name]: event.target.value });
    mark(event.target.name, false);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const missing = cart.missing();
    for (const name of ['name', 'phone', 'address']) mark(name, missing === name);
    if (missing === 'lines') return;
    if (missing) { form.elements[missing].focus(); return; }
    if (event.submitter?.value === 'upi') {
      pending = cart.record({ paid: false });
      drawPay();
      show('pay');
      return;
    }
    pending = cart.record({ paid: false, by: 'WhatsApp' });
    window.open(whatsapp(describe(pending)), '_blank', 'noopener');
    show('check');
  });

  sheet.addEventListener('click', (event) => {
    const button = event.target.closest('button, a[data-rate]');
    if (!button) return;
    const { dataset } = button;
    if (dataset.mode) cart.update({ mode: dataset.mode });
    else if (dataset.key) { const [id, label] = dataset.key.split('|'); cart.change(id, label, Number(dataset.by)); }
    else if (dataset.suggest) { const [id, label] = dataset.suggest.split('|'); add(id, label, 1, button); }
    else if ('browse' in dataset) visit({ sheet: 'menu', dish: null }, { replace: true });
    else if (dataset.to) { pending = null; show(dataset.to); }
    else if ('sent' in dataset) place({ sent: true });
    else if ('copy' in dataset) copy(button);
    else if (dataset.arrived) orders.update(dataset.arrived, { arrived: Date.now() });
    else if (dataset.rate) orders.update(dataset.rate, { rated: Date.now() });
    else if (dataset.again) {
      cart.fill(orders.list.find((order) => order.id === dataset.again).lines.map((line) => [line.key, line.quantity]));
      $('.cart-body', sheet).scrollTop = 0;
    }
  });
  cart.subscribe(drawBasket);
}

// ---------------------------------------------------------------- the order and who it is for

function drawBasket() {
  const { state } = cart;
  const filled = cart.count > 0;
  $('.blank', sheet).hidden = filled;
  $('.filled', sheet).hidden = !filled;
  $('.lines', sheet).innerHTML = cart.lines().map((line) => `
    <div class="line">
      <h4>${escape(line.item.name)}</h4><small>${line.label}, ${rupees(line.price)}</small>
      <div class="step"><button type="button" data-key="${line.key}" data-by="-1" aria-label="One less ${escape(line.item.name)}">${icon('minus')}</button><span>${line.quantity}</span><button type="button" data-key="${line.key}" data-by="1" aria-label="One more ${escape(line.item.name)}">${icon('plus')}</button></div>
      <strong>${rupees(line.total)}</strong>
    </div>`).join('');
  const ideas = SUGGEST.filter(([id, label]) => !cart.quantity(id, label));
  $('.with', sheet).hidden = !ideas.length;
  $('.with div', sheet).innerHTML = ideas.map(([id, label]) => `<button type="button" data-suggest="${id}|${label}">${itemById.get(id).name} ${rupees(itemById.get(id).prices[0][1])}</button>`).join('');

  const rows = [];
  if (cart.discount || cart.fee || cart.feeUnknown) rows.push(['', 'Items', rupees(cart.items)]);
  if (cart.discount) rows.push(['off', `First order, ${cart.percent}% off`, `−${rupees(cart.discount)}`]);
  if (cart.fee) rows.push(['', 'Delivery', rupees(cart.fee)]);
  if (cart.feeUnknown) rows.push(['', 'Delivery', 'The counter tells you']);
  rows.push(['due', 'To pay', rupees(cart.total)]);
  $('.sum', sheet).innerHTML = rows.map(([kind, name, value]) => `<div class="${kind}"><dt>${name}</dt><dd>${value}</dd></div>`).join('');

  $$('[data-mode]', sheet).forEach((button) => button.setAttribute('aria-pressed', button.dataset.mode === state.mode));
  $('[data-field="address"]', sheet).hidden = state.mode !== 'Delivery';
  $('[data-field="outlet"] span', sheet).textContent = state.mode === 'Delivery' ? 'Nearest counter' : 'Counter';

  const upi = $('.ways [value="upi"]', sheet);
  const ready = !!SETTINGS.upiId;
  upi.disabled = !ready && !preview;
  upi.textContent = ready || preview ? `Pay ${rupees(cart.total)} by UPI` : 'Pay by UPI, opening soon';
  $('.filled .hint', sheet).textContent = ready || preview
    ? 'Pay here and place the order on the site, or send it on WhatsApp and settle with the counter.'
    : 'This opens WhatsApp with your order written out. Press send there. The counter replies with the final total and time.';
  drawPast();
}

function mark(name, bad) {
  const field = $(`[data-field="${name}"]`, sheet);
  if (!field) return;
  field.classList.toggle('bad', bad);
  const message = $('em', field);
  if (message) message.hidden = !bad;
}

// ---------------------------------------------------------------- paying

function upiLink(order, scheme = 'upi://pay') {
  const id = encodeURIComponent(SETTINGS.upiId).replace('%40', '@');
  return `${scheme}?pa=${id}&pn=${encodeURIComponent(SETTINGS.upiName)}&am=${order.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${order.id}`)}`;
}

async function drawQr(box, text) {                     // the code maker is only fetched when someone pays
  const { default: qrcode } = await import('../vendor/qrcode.js');
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  box.innerHTML = code.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

function drawPay() {
  const order = pending;
  const ready = !!SETTINGS.upiId;
  // Android asks which app to use. iPhones do not, so there each app gets its own button.
  const apps = apple
    ? [['Google Pay', 'tez://upi/pay'], ['PhonePe', 'phonepe://pay'], ['Paytm', 'paytmmp://pay']]
    : [['Open my UPI app', 'upi://pay']];
  $('[data-part="pay"]', sheet).innerHTML = `
    <button class="crumb" type="button" data-to="basket">${icon('left')}<span>Change the order</span></button>
    <div class="amount"><b>${rupees(order.total)}</b><span>Order ${order.id}${order.discount ? `, ${order.percent}% first order offer taken off` : ''}${order.feeUnknown ? '. A delivery charge, if any, is extra' : ''}</span></div>
    ${ready ? '' : '<p class="notice"><b>Preview.</b> Paying here switches on once the shop\'s UPI ID is in data/settings.js. The code below is only a sample.</p>'}
    ${ready && touch ? `<div class="apps">${apps.map(([name, scheme]) => `<a class="solid" href="${upiLink(order, scheme)}">${name}</a>`).join('')}</div>` : ''}
    <div class="scan">
      <div class="qr${ready ? '' : ' sample'}" role="img" aria-label="UPI QR code for ${rupees(order.total)}"></div>
      <p>Scan with Google Pay, PhonePe, Paytm or any UPI app. The amount is already filled in.</p>
    </div>
    <div class="vpa"><span>Or pay to this UPI ID</span><b>${ready ? escape(SETTINGS.upiId) : 'your-shop@upi'}</b><button class="outline" type="button" data-copy>Copy</button></div>
    <form class="form" novalidate>
      <label class="field" data-field="reference"><span>UPI reference number (UTR)</span><input name="reference" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="12 digits"><em hidden>Please copy the 12-digit number your UPI app shows for this payment.</em></label>
      <button class="solid" type="submit"${ready ? '' : ' disabled'}>I have paid, place the order</button>
    </form>
    <p class="hint">You find the number in your UPI app, under the payment. The counter matches it before cooking starts.</p>`;
  drawQr($('.qr', sheet), ready ? upiLink(order) : 'Sample. Add the UPI ID of the shop in data/settings.js');
  $('[data-part="pay"] form', sheet).addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = event.target.elements.reference;
    const reference = input.value.replace(/\D/g, '');
    const good = reference.length === 12;
    mark('reference', !good);
    if (!good) { input.focus(); return; }
    const button = $('.solid[type="submit"]', event.target);
    button.disabled = true;
    button.textContent = 'Placing the order';
    Object.assign(pending, { paid: true, by: 'UPI', reference });
    place({ sent: await deliver(pending) });
  });
}

async function copy(button) {
  try {
    await navigator.clipboard.writeText(SETTINGS.upiId);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Press and hold the ID to copy';
  }
  setTimeout(() => { button.textContent = 'Copy'; }, 1800);
}

// Hand a paid order to the shop. True when it has certainly arrived there.
async function deliver(order) {
  if (!SETTINGS.ordersTo) return false;
  const text = describe(order);
  const mail = SETTINGS.ordersTo.includes('formsubmit.co');
  try {
    const response = await fetch(SETTINGS.ordersTo, mail
      ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ _subject: `Order ${order.id}, ${rupees(order.total)} paid by UPI`, _captcha: 'false', order: text }) }
      : { method: 'POST', body: JSON.stringify({ ...order, text }) });
    const answer = await response.json();
    return String(answer.success ?? answer.ok) === 'true';
  } catch {
    return false;
  }
}

function place({ sent }) {
  const order = { ...pending, sent };
  delete order.step;
  pending = null;
  orders.add(order);
  cart.clear();
  $('.filled form', sheet).elements.note.value = '';
  $('[data-part="placed"]', sheet).innerHTML = order.paid && !sent
    ? `
      <h3>One last tap</h3>
      <p>${rupees(order.total)} paid, reference ${order.reference}. Send order ${order.id} to the counter on WhatsApp so they can check the payment and start cooking.</p>
      <div><a class="send" href="${whatsapp(describe(order))}" target="_blank" rel="noopener">Send it to the counter</a><button class="outline" type="button" data-to="basket">See your orders</button></div>`
    : `
      <h3>Order placed</h3>
      <p>${order.paid ? `${rupees(order.total)} paid by UPI, reference ${order.reference}. The counter checks the payment and calls ${order.phone} with the time.` : `Order ${order.id} is with the counter. They reply on WhatsApp with the final total and time.`}</p>
      <p>When it is in your hands, come back here and tell us. We would love a rating.</p>
      <div><button class="solid" type="button" data-to="basket">See your orders</button><button class="outline" type="button" data-close>Close</button></div>`;
  show('placed');
}

// ---------------------------------------------------------------- orders already placed

const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function drawPast() {
  const past = $('.past', sheet);
  past.hidden = orders.none;
  if (orders.none) return;
  past.innerHTML = `<h3>Your orders</h3>${orders.list.slice(0, 5).map((order) => `
    <article class="old">
      <p class="top"><b>${order.id}</b><span>${when.format(order.at)}</span></p>
      <p>${order.lines.map((line) => `${line.quantity} x ${escape(line.name)}${line.label.length < 5 || line.label.includes('pcs') ? ` (${line.label})` : ''}`).join(', ')}</p>
      <p>${rupees(order.total)}${order.paid ? ' paid by UPI' : ''}, ${order.mode.toLowerCase()} ${order.mode === 'Delivery' ? 'from' : 'at'} ${outletOf(order.outlet).name}</p>
      <div>${order.arrived
    ? `<a class="rate" href="${reviewLink(order.outlet)}" target="_blank" rel="noopener" data-rate="${order.id}">${'<svg viewBox="0 0 20 19" aria-hidden="true"><use href="#star"/></svg>'.repeat(5)}<span>${order.rated ? 'Rated on Google, thank you' : 'Rate us on Google'}</span></a>`
    : `<button class="solid" type="button" data-arrived="${order.id}">I got my order</button>${order.paid && !order.sent ? `<a class="quiet" href="${whatsapp(describe(order))}" target="_blank" rel="noopener">Send to the counter</a>` : ''}`}
        <button class="quiet" type="button" data-again="${order.id}">Order again</button>
      </div>
    </article>`).join('')}`;
}
