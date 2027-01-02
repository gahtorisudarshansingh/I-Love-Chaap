// The order sheet: what is in the order, who it is for, and the two ways to place it.
// Pay by UPI right here, or send it to the counter on WhatsApp.

import { OUTLETS, itemById } from '../data/menu.js';
import { SETTINGS } from '../data/settings.js';
import { cart, outletOf, rupees, whatsapp } from './cart.js';
import { describe, orders, reviewLink } from './orders.js';
import { $, $$, escape, icon } from './plate.js';
import { register, track } from './live.js';
import { visit } from './router.js';

const SUGGEST = [['rumali-roti', 'Piece'], ['butter-naan', 'Piece'], ['mint-chutney', 'Cup'], ['boondi-raita', 'Cup']];
const MODES = ['Pickup', 'Delivery', 'Dine-in'];
const preview = ['localhost', '127.0.0.1'].includes(location.hostname);   // on the owner's own computer the payment step can be looked at

let sheet;

// ---------------------------------------------------------------- the order that is being paid or sent
//
// Going to a payment app can make a phone drop this page. So the order is kept, and is still there when it opens again.

const KEEP = 'ilc-pending-v1';
const HOLD = 3 * 3600e3;                               // milliseconds: after this it is forgotten
let pending = recall();
let retryWhatsApp = null;
let placed = null;

function recall() {
  try {
    const order = JSON.parse(localStorage.getItem(KEEP));
    return order?.id && order.lines.length && Date.now() - order.at < HOLD ? order : null;
  } catch {
    return null;
  }
}

function setPending(order) {
  pending = order;
  try {
    if (order) localStorage.setItem(KEEP, JSON.stringify(order));
    else localStorage.removeItem(KEEP);
  } catch { /* private browsing: then it lives until the page closes */ }
}

const asInBasket = (order) => JSON.stringify(order.lines.map((line) => [line.key, line.quantity])) === JSON.stringify(cart.lines().map((line) => [line.key, line.quantity]));

export function openCheckout() {
  // someone who has not been to a payment app yet and has changed the basket starts again from the basket
  if (pending?.step === 'pay' && !pending.went && !asInBasket(pending)) setPending(null);
  show(pending?.step || 'basket');
}

function show(step) {
  if (pending) setPending({ ...pending, step });
  for (const part of $$('[data-part]', sheet)) part.hidden = part.dataset.part !== step;
  $('h2', sheet).textContent = step === 'pay' ? 'Pay by UPI' : 'Your order';
  if (step === 'basket') drawBasket();
  if (step === 'pay') drawPay();
  if (step === 'check') drawCheck();
  $('.cart-body', sheet).scrollTop = 0;
}

export function mountCheckout(dialog, add) {
  sheet = dialog;
  const { state } = cart;
  const field = (name, label, control, warning = '') => `<label class="field" data-field="${name}"><span>${label}</span>${control}${warning ? `<em hidden>${warning}</em>` : ''}</label>`;
  $('.cart-body', sheet).innerHTML = `
    <div data-part="basket">
      <div class="resume" hidden></div>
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
    <div data-part="check" class="told" hidden></div>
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
      setPending(cart.record({ paid: false }));
      show('pay');
      // Android asks by itself which of the payment apps on the phone to use. An iPhone does not, so there the list is on the page.
      if (android && !inside && account()) goToApp(payLink(pending));
      return;
    }
    const draft = cart.record({ paid: false, by: 'WhatsApp' });
    // A second tap for the very same basket should reopen the same WhatsApp draft.
    if (retryWhatsApp && Date.now() - retryWhatsApp.at < 15 * 60e3 &&
        describe({ ...draft, id: retryWhatsApp.id }) === describe(retryWhatsApp)) {
      draft.id = retryWhatsApp.id;
      draft.token = retryWhatsApp.token;
    }
    retryWhatsApp = draft;
    setPending(draft);
    register(pending);
    window.open(whatsapp(describe(pending)), '_blank', 'noopener');
    show('check');
  });

  sheet.addEventListener('click', (event) => {
    const button = event.target.closest('button, a[data-rate], a[data-app]');
    if (!button) return;
    const { dataset } = button;
    if (dataset.mode) cart.update({ mode: dataset.mode });
    else if (dataset.key) { const [id, label] = dataset.key.split('|'); cart.change(id, label, Number(dataset.by)); }
    else if (dataset.suggest) { const [id, label] = dataset.suggest.split('|'); add(id, label, 1, button); }
    else if ('browse' in dataset) visit({ sheet: 'menu', dish: null }, { replace: true });
    else if (dataset.to) {
      if (dataset.to === 'basket' && !pending?.went) setPending(null);     // once someone has been to a payment app the order is kept: it may be paid
      show(dataset.to);
    } else if ('app' in dataset) goToApp(null, dataset.app);
    else if ('lost' in dataset) sendProof();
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
  const paying = () => sheet.open && !document.hidden && pending?.step === 'pay' && pending.went;
  document.addEventListener('visibilitychange', () => { if (paying()) comeBack(); });
  addEventListener('focus', () => { if (paying() && !$('.pay', sheet).classList.contains('back')) stuck(true); });      // the phone's list of apps was put away without choosing one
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
  const ideas = SUGGEST.filter(([id]) => itemById.has(id)).map(([id]) => [id, itemById.get(id).prices[0][0]]).filter(([id, label]) => !cart.quantity(id, label));
  $('.with', sheet).hidden = !ideas.length;
  $('.with div', sheet).innerHTML = ideas.map(([id, label]) => `<button type="button" data-suggest="${id}|${label}">${escape(itemById.get(id).name)} ${rupees(itemById.get(id).prices[0][1])}</button>`).join('');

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

  const kept = $('.resume', sheet);
  kept.hidden = !pending?.went;
  if (pending?.went) kept.innerHTML = `<p>Already paid <b>${rupees(pending.total)}</b> for order ${pending.id}?</p><button class="outline" type="button" data-to="pay">Finish that order</button>`;

  const upi = $('.ways [value="upi"]', sheet);
  const ready = !!account();
  upi.disabled = !ready && !preview;
  upi.textContent = ready || preview ? `Pay ${rupees(cart.total)} by UPI` : 'Pay by UPI, opening soon';
  $('.filled .hint', sheet).textContent = ready || preview
    ? `${phone && !inside ? 'Your payment app opens with the amount filled in.' : 'Pay with any UPI app.'} Or send the order on WhatsApp and settle with the counter.`
    : 'Tap to share your order and contact details with the counter. Press Send in WhatsApp to confirm. The counter replies with the final total and time.';
  if (ready || preview) $('.filled .hint', sheet).textContent += ' Placing an order shares your order and contact details with the counter.';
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

const agent = navigator.userAgent;
const android = /Android/i.test(agent);
const apple = /iPhone|iPad|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const phone = android || apple;
// Browsers inside other apps do not open payment apps, and trying can lose the page.
const inside = [[/Instagram/, 'Instagram'], [/FBA[NV]|FB_IAB/, 'Facebook'], [/Snapchat/, 'Snapchat'], [/; wv\)/, 'another app']].find(([sign]) => sign.test(agent))?.[1];

// name, letters and colour of its badge, address on an iPhone, package on Android
const APPS = [
  ['Google Pay', 'G', '#1a73e8', 'tez://upi/pay', 'com.google.android.apps.nbu.paisa.user'],
  ['PhonePe', 'Pe', '#5f259f', 'phonepe://pay', 'com.phonepe.app'],
  ['Paytm', 'P', '#0a7cc4', 'paytmmp://pay', 'net.one97.paytm'],
  ['BHIM', 'B', '#d9661f', 'bhim://upi/pay', 'in.org.npci.upiapp'],
  ['CRED', 'C', '#3a3a3a', 'credpay://upi/pay', 'com.dreamplug.androidapp'],
];
const LAST_APP = 'ilc-upi-app';

// The shop's account out of settings.js: a UPI ID, or the whole text behind the shop's payment QR (upi://pay?pa=...&mc=...).
function account() {
  const given = String(SETTINGS.upiId || '').trim();
  const parts = new URLSearchParams(/^upi:/i.test(given) ? given.slice(given.indexOf('?') + 1) : { pa: given });
  const id = parts.get('pa') || '';
  if (!/^[\w.-]{2,}@[a-z][\w.-]+$/i.test(id)) return null;
  const trade = parts.get('mc') || '';                 // the kind of shop. Only business accounts have one
  return { id, name: parts.get('pn') || SETTINGS.upiName, trade: /^0*$/.test(trade) ? '' : trade };
}

function payDetails(order) {
  const { id, name, trade } = account();
  const fields = { pa: id, pn: name, ...(trade && { mc: trade, tr: order.id.replace('-', '') }), tn: `Order ${order.id}`, am: order.total.toFixed(2), cu: 'INR' };
  return Object.entries(fields).map(([key, value]) => `${key}=${encodeURIComponent(value).replace('%40', '@')}`).join('&');
}
const payLink = (order, start = 'upi://pay') => `${start}?${payDetails(order)}`;
const appLink = (order, [, , , start, parcel]) => (android ? `intent://pay?${payDetails(order)}#Intent;scheme=upi;package=${parcel};end` : payLink(order, start));

// Off to a payment app: straight to an address, or because a link to one was tapped. A web page is not told whether
// an app has opened. If this page is still in front a moment later, it says what else works.
let waiting = 0;
function goToApp(address, name) {
  if (!account()) return;
  setPending({ ...pending, went: Date.now() });
  if (name) try { localStorage.setItem(LAST_APP, name); } catch { /* private browsing */ }
  $('.pay', sheet).classList.remove('back');
  clearTimeout(waiting);
  waiting = setTimeout(() => { if (!document.hidden && document.hasFocus()) stuck(true); }, 2200);
  if (address) location.href = address;
}

function stuck(yes) {
  const note = $('.stuck', sheet);
  if (note) note.hidden = !yes;
}

// Back from the payment app: the number of the payment is all that is missing.
function comeBack() {
  clearTimeout(waiting);
  stuck(false);
  $('.pay', sheet).classList.add('back');
  $('.cart-body', sheet).scrollTo({ top: 0, behavior: 'smooth' });
}

async function drawQr(box, text) {                     // the code maker is only fetched when someone needs it
  const { default: qrcode } = await import('../vendor/qrcode.js');
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  box.innerHTML = code.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

function drawPay() {
  const order = pending;
  const shop = account();
  const link = (href) => (shop ? `href="${escape(href())}"` : 'aria-disabled="true"');
  let last = '';
  try { last = localStorage.getItem(LAST_APP) || ''; } catch { /* private browsing */ }
  const list = [...APPS].sort((a, b) => (b[0] === last) - (a[0] === last));
  const apps = list.map((app) => `<a class="app" data-app="${app[0]}" ${link(() => appLink(order, app))}><i style="background:${app[2]}">${app[1]}</i>${app[0]}${app[0] === last ? '<small>Used last time</small>' : ''}</a>`).join('');

  const choose = !phone || inside ? '' : android
    ? `<div class="apps">
        <a class="solid" data-app="" ${link(() => payLink(order))}>Choose a payment app</a>
        <p class="stuck" hidden><b>Nothing opened?</b> Tap the app you use, or scan the code below.</p>
        <div class="direct">${apps}</div>
      </div>`
    : `<div class="apps">
        <h3>Which app do you pay with?</h3>
        ${apps}
        <p class="stuck" hidden><b>Nothing opened?</b> Then that app is not on this phone. Pick another one, or copy the UPI ID below and pay from any app.</p>
      </div>`;
  const elsewhere = `
    <div class="scan">
      <div class="qr${shop ? '' : ' sample'}" role="img" aria-label="UPI QR code for ${rupees(order.total)}"></div>
      <p>${phone ? 'Scan it with another phone. Or take a screenshot and open it in the scanner of your payment app.' : 'Scan with Google Pay, PhonePe, Paytm or any UPI app. The amount is already filled in.'}</p>
    </div>
    <div class="vpa"><span>Or pay to this UPI ID</span><b>${shop ? escape(shop.id) : 'your-shop@upi'}</b><button class="outline" type="button" data-copy>Copy</button></div>`;

  $('[data-part="pay"]', sheet).className = 'pay';
  $('[data-part="pay"]', sheet).innerHTML = `
    <button class="crumb" type="button" data-to="basket">${icon('left')}<span>Change the order</span></button>
    <div class="amount"><b>${rupees(order.total)}</b><span>Order ${order.id}${order.discount ? `, ${order.percent}% first order offer taken off` : ''}${order.feeUnknown ? '. A delivery charge, if any, is extra' : ''}</span></div>
    ${shop ? '' : '<p class="notice"><b>Preview.</b> Paying here switches on once the shop\'s UPI ID is in data/settings.js. The code below is only a sample.</p>'}
    ${inside && shop ? `<p class="notice">You are inside ${inside}, and payment apps do not open from here. Copy the UPI ID and pay in your app, or open this site in ${apple ? 'Safari' : 'Chrome'}.</p>` : ''}
    ${choose}
    ${choose ? `<details class="elsewhere"><summary>Pay from another phone, or with another app</summary>${elsewhere}</details>` : elsewhere}
    <form class="form" novalidate>
      <h3>Paid? One last step</h3>
      <label class="field" data-field="reference"><span>12-digit number of the payment</span><input name="reference" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="UPI reference number"><em hidden>Please copy the 12-digit number your payment app shows for this payment.</em></label>
      <p class="hint">Open the payment in your app. Google Pay calls it UPI transaction ID, PhonePe UTR, Paytm UPI Ref No.</p>
      <button class="solid" type="submit"${shop ? '' : ' disabled'}>I have paid, place the order</button>
      <button class="quiet" type="button" data-lost${shop ? '' : ' disabled'}>I cannot find the number, send a screenshot</button>
    </form>
    <p class="hint">The counter checks the payment before cooking starts.</p>`;

  const code = () => drawQr($('.pay .qr', sheet), shop ? payLink(order) : 'Sample. Add the UPI ID of the shop in data/settings.js').catch(() => {});
  const drawer = $('.elsewhere', sheet);
  if (drawer) drawer.addEventListener('toggle', code, { once: true });
  else code();
  if (order.went) comeBack();                          // the phone dropped the page in the meantime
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
    setPending({ ...pending, paid: true, by: 'UPI', reference });
    const { id } = pending;
    const sent = await deliver(pending);
    if (pending?.id === id) place({ sent });
  });
}

// Paid, but the number is nowhere to be found: the order goes to the counter on WhatsApp and a screenshot follows.
function sendProof() {
  setPending({ ...pending, paid: true, by: 'UPI', reference: '' });
  register(pending);
  window.open(whatsapp(describe(pending)), '_blank', 'noopener');
  show('check');
}

function drawCheck() {
  $('[data-part="check"]', sheet).innerHTML = `
    <h3>Did it send?</h3>
    <p>Order ${pending.id} is ready to send. Press Send in WhatsApp so the counter can confirm it.${pending.paid ? ' Then send the screenshot of the payment in the same chat.' : ''}</p>
    <p class="order-state"></p><div><button class="solid" type="button" data-sent>Yes, it is sent</button><button class="outline" type="button" data-to="${pending.paid ? 'pay' : 'basket'}">Not yet, go back</button></div>`;
  track(pending, $('[data-part="check"] .order-state',sheet));
}

async function copy(button) {
  try {
    await navigator.clipboard.writeText(account().id);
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
  const { step, went, ...rest } = pending;
  const order = { ...rest, sent };
  placed = order;
  retryWhatsApp = null;
  setPending(null);
  register(order);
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
      <p>${order.paid ? `${rupees(order.total)} paid by UPI${order.reference ? `, reference ${order.reference}` : ''}. The counter checks the payment and calls ${order.phone} with the time.` : `Order ${order.id} is with the counter. They reply on WhatsApp with the final total and time.`}</p>
      <p>When it is in your hands, come back here and tell us. We would love a rating.</p>
      <div><button class="solid" type="button" data-to="basket">See your orders</button><button class="outline" type="button" data-close>Close</button></div>`;
  show('placed');
  const state=document.createElement('p');
  state.className='order-state';
  $('[data-part="placed"]',sheet).append(state);
  track(order,state);
}

// ---------------------------------------------------------------- orders already placed

const when = (time) => new Date(time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function drawPast() {
  const past = $('.past', sheet);
  past.hidden = orders.none;
  if (orders.none) return;
  past.innerHTML = `<h3>Your orders</h3>${orders.list.slice(0, 5).map((order) => `
    <article class="old">
      <p class="top"><b>${order.id}</b><span>${when(order.at)}</span></p>
      <p class="order-state" data-track="${order.id}"></p>
      <p>${order.lines.map((line) => `${line.quantity} x ${escape(line.name)}${line.label.length < 5 || line.label.includes('pcs') ? ` (${line.label})` : ''}`).join(', ')}</p>
      <p>${rupees(order.total)}${order.paid ? ' paid by UPI' : ''}, ${order.mode.toLowerCase()} ${order.mode === 'Delivery' ? 'from' : 'at'} ${outletOf(order.outlet).name}</p>
      <div>${order.arrived
    ? `<a class="rate" href="${reviewLink(order.outlet)}" target="_blank" rel="noopener" data-rate="${order.id}">${'<svg viewBox="0 0 20 19" aria-hidden="true"><use href="#star"/></svg>'.repeat(5)}<span>${order.rated ? 'Rated on Google, thank you' : 'Rate us on Google'}</span></a>`
    : `<button class="solid" type="button" data-arrived="${order.id}">I got my order</button>${order.paid && !order.sent ? `<a class="quiet" href="${whatsapp(describe(order))}" target="_blank" rel="noopener">Send to the counter</a>` : ''}`}
        <button class="quiet" type="button" data-again="${order.id}">Order again</button>
      </div>
    </article>`).join('')}`;
  if (sheet.open) updateTracking();
}

function updateTracking() {
  for (const node of $$('[data-track]', sheet)) {
    const order=orders.list.find(o=>o.id===node.dataset.track);
    if(order?.token && Date.now()-order.at<7*864e5) track(order,node);
    else node.hidden=true;
  }
}
function checkStatus() {
  if (!sheet?.open || document.hidden) return;
  const visible = $('[data-part]:not([hidden])', sheet);
  if (visible?.dataset.part === 'basket') updateTracking();
  if (visible?.dataset.part === 'placed') track(placed, $('.order-state', visible));
  if (visible?.dataset.part === 'check') track(pending, $('.order-state', visible));
}
setInterval(checkStatus, 20000);
document.addEventListener('visibilitychange', checkStatus);
