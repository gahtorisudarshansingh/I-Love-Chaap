// Orders already placed from this phone or computer, and the question that follows a delivery.

import { OUTLETS } from '../data/menu.js';

const KEY = 'ilc-orders-v1';

function read() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

class Orders {
  constructor() {
    this.list = read();
    this.listeners = new Set();
  }

  get none() { return !this.list.length; }

  // Use the shop date and a random reference shared with the counter.
  number() {
    const now = new Date(Date.now() + 19800000);
    const two = (value) => String(value).padStart(2, '0');
    return `ILC${two(now.getUTCDate())}${two(now.getUTCMonth() + 1)}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase()}`;
  }

  add(order) {
    this.list = [order, ...this.list].slice(0, 20);
    this.save();
  }

  update(id, change) {
    this.list = this.list.map((order) => (order.id === id ? { ...order, ...change } : order));
    this.save();
  }

  // Placed long enough ago that it should have arrived.
  get due() {
    const now = Date.now();
    return this.list.find((order) => !order.arrived && now - order.at > 45 * 60e3 && now - (order.asked || 0) > 30 * 60e3 && now - order.at < 3 * 864e5);
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.list)); } catch { /* private browsing */ }
    this.listeners.forEach((listener) => listener());
  }

  subscribe(listener) {
    this.listeners.add(listener);
  }
}

export const orders = new Orders();

// ₹1,23,456: three digits, then groups of two. Written out here because the browser's own way takes a slow phone a quarter of a second to start.
export const rupees = (amount) => `₹${String(amount).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,')}`;

// The order as a message for the counter.
export function describe(order) {
  const outlet = OUTLETS.find((entry) => entry.id === order.outlet) || OUTLETS[0];
  const text = [order.paid ? `Hello I Love Chaap, this is order ${order.id}, paid by UPI:` : `Hello I Love Chaap, I would like to order (${order.id}):`, ''];
  for (const line of order.lines) text.push(`${line.quantity} x ${line.name} (${line.label}) = ${rupees(line.total)}`);
  text.push('');
  if (order.discount || order.fee) text.push(`Items: ${rupees(order.items)}`);
  if (order.discount) text.push(`First order offer ${order.percent}%: -${rupees(order.discount)}`);
  if (order.fee) text.push(`Delivery: ${rupees(order.fee)}`);
  text.push(`*${order.paid ? 'Paid' : 'Total'}: ${rupees(order.total)}*${order.feeUnknown ? ' plus delivery' : ''}`);
  if (order.paid) text.push(order.reference ? `UPI reference: ${order.reference}` : 'I am sending the screenshot of the payment next.');
  text.push('', `Name: ${order.name}`, `Phone: ${order.phone}`);
  if (order.mode === 'Delivery') text.push(`Deliver to: ${order.address}`, `Nearest counter: ${outlet.name}`);
  else text.push(`${order.mode} at: ${outlet.name}`);
  if (order.note) text.push(`Note: ${order.note}`);
  text.push('', order.paid ? 'Please check the payment and tell me the time.' : 'Please confirm the final total and time.');
  return text.join('\n');
}

export const reviewLink = (outletId) => (OUTLETS.find((entry) => entry.id === outletId) || OUTLETS[0]).review;

// ---------------------------------------------------------------- "Did your order arrive?"

export function mountNudge() {
  const box = document.createElement('aside');
  box.className = 'nudge';
  box.hidden = true;
  box.setAttribute('aria-live', 'polite');
  document.body.append(box);
  let order = null;

  const ask = () => {
    if (!box.hidden) return;
    order = orders.due;
    if (!order) return;
    box.innerHTML = `<p>Did order <b>${order.id}</b> arrive?</p><div><button class="solid" type="button" data-yes>Yes, I got it</button><button class="quiet" type="button" data-no>Not yet</button></div>`;
    box.hidden = false;
  };
  box.addEventListener('click', (event) => {
    if (event.target.closest('[data-yes]')) {
      orders.update(order.id, { arrived: Date.now() });
      box.innerHTML = `<p>Good. How was it?</p><div><a class="solid" href="${reviewLink(order.outlet)}" target="_blank" rel="noopener" data-rate>Rate us on Google</a><button class="quiet" type="button" data-later>Later</button></div>`;
    } else if (event.target.closest('[data-no]')) {
      orders.update(order.id, { asked: Date.now() });
      box.hidden = true;
    } else if (event.target.closest('[data-rate]')) {
      orders.update(order.id, { rated: Date.now() });
      box.hidden = true;
    } else if (event.target.closest('[data-later]')) box.hidden = true;
  });
  setTimeout(ask, 4000);
  setInterval(ask, 60e3);
}
