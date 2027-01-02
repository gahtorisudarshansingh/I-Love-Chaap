// The order being put together: what is in it, what it costs, and the messages it turns into.

import { itemById, OUTLETS, WHATSAPP } from '../data/menu.js';
import { receipt } from './live.js';
import { SETTINGS } from '../data/settings.js';
import { orders, rupees } from './orders.js';

const KEY = 'ilc-order-v1';
const blank = () => ({ lines: {}, mode: 'Pickup', outlet: 'kusumkhera', name: '', phone: '', address: '', note: '' });

function read() {
  try {
    return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return blank();
  }
}

export { rupees };
export const outletOf = (id) => OUTLETS.find((outlet) => outlet.id === id) || OUTLETS[0];
export const whatsapp = (text) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

class Cart {
  constructor() {
    this.state = read();
    this.listeners = new Set();
    for (const key of Object.keys(this.state.lines)) if (!this.price(key)) delete this.state.lines[key];
    orders.subscribe(() => this.tell());
  }

  price(key) {
    const [id, label] = key.split('|');
    const row = itemById.get(id)?.prices.find(([name]) => name === label);
    return row ? row[1] : 0;
  }

  quantity(id, label) {
    return this.state.lines[`${id}|${label}`] || 0;
  }

  change(id, label, by) {
    const key = `${id}|${label}`;
    const next = Math.min(50, Math.max(0, (this.state.lines[key] || 0) + by));
    if (next) this.state.lines[key] = next;
    else delete this.state.lines[key];
    this.save();
    return next;
  }

  lines() {
    return Object.entries(this.state.lines).map(([key, quantity]) => {
      const [id, label] = key.split('|');
      const item = itemById.get(id);
      const price = this.price(key);
      return { key, id, label, item, quantity, price, total: price * quantity };
    });
  }

  get count() {
    return Object.values(this.state.lines).reduce((sum, n) => sum + n, 0);
  }

  // ---- money: items, less the first-order offer, plus delivery when the shop has set a fee
  get items() {
    return this.lines().reduce((sum, line) => sum + line.total, 0);
  }

  get percent() {
    return orders.none ? SETTINGS.firstOrderPercent : 0;
  }

  get discount() {
    return Math.round((this.items * this.percent) / 100);
  }

  get fee() {
    return this.state.mode === 'Delivery' ? SETTINGS.deliveryFee || 0 : 0;
  }

  get feeUnknown() {
    return this.state.mode === 'Delivery' && SETTINGS.deliveryFee === null;
  }

  get total() {
    return this.items - this.discount + (this.count ? this.fee : 0);
  }

  update(details) {
    Object.assign(this.state, details);
    this.save('mode' in details);
  }

  clear() {
    this.state.lines = {};
    this.state.note = '';
    this.save();
  }

  fill(lines) {
    this.state.lines = {};
    for (const [key, quantity] of lines) if (this.price(key)) this.state.lines[key] = quantity;
    this.save();
  }

  save(announce = true) {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch { /* private browsing: the order simply lives until the page closes */ }
    if (announce) this.tell();
  }

  tell() {
    this.listeners.forEach((listener) => listener());
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener();
  }

  // Returns the name of the first field that still needs filling in, or null.
  missing() {
    if (!this.count) return 'lines';
    if (!this.state.name.trim()) return 'name';
    if (!/^[6-9]\d{9}$/.test(this.phone)) return 'phone';
    if (this.state.mode === 'Delivery' && this.state.address.trim().length < 6) return 'address';
    return null;
  }

  // Ten digits, however it was typed: +91 98765 43210, 098765-43210
  get phone() {
    return this.state.phone.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  }

  // Everything about this order, as it is kept and sent.
  record(extra) {
    const { mode, outlet, name, address, note } = this.state;
    return {
      id: orders.number(), token: receipt(),
      at: Date.now(),
      lines: this.lines().map((line) => ({ key: line.key, name: line.item.name, label: line.label, quantity: line.quantity, total: line.total })),
      items: this.items, percent: this.percent, discount: this.discount, fee: this.fee, total: this.total, feeUnknown: this.feeUnknown,
      mode, outlet, name: name.trim(), phone: this.phone, address: mode === 'Delivery' ? address.trim() : '', note: note.trim(),
      ...extra,
    };
  }
}

export const cart = new Cart();
