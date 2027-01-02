// Only approved menu fields and published photos are public. Orders have a separate,
// unguessable receipt for status checks. Keep it out of URLs and WhatsApp messages.
import { SETTINGS } from "../data/settings.js";
export const API =
  "https://i-love-chaap-haldwani.brainypetunia.chatgpt.site/api/";
const CACHE = "ilc-menu-2";
export async function liveMenu() {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 3800);
  let data;
  try {
    const res = await fetch(API + "menu", {
      signal: abort.signal,
      credentials: "same-origin",
    });
    if (!res.ok) throw Error();
    data = await res.json();
    if (!data.items?.length || !data.categories?.length) throw Error();
    try {
      localStorage.setItem(CACHE, JSON.stringify(data));
    } catch {}
  } catch {
    try {
      data = JSON.parse(localStorage.getItem(CACHE));
    } catch {}
  } finally {
    clearTimeout(timer);
  }
  if (!data?.items?.length || !data.categories?.length) return null;
  SETTINGS.firstOrderPercent = data.percent;
  SETTINGS.deliveryFee = data.delivery;
  return data;
}
export const photoURL = (entry) =>
  entry?.photo
    ? API + "photos/" + entry.photo
    : entry?.id.startsWith("new-")
      ? "assets/photos/cat-tandoor.webp"
      : null;

export function receipt() {
  const a = crypto.getRandomValues(new Uint8Array(16));
  a[6] = (a[6] & 15) | 64;
  a[8] = (a[8] & 63) | 128;
  return Array.from(
    a,
    (v, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0"),
  ).join("");
}

const cache = new Map();
const sending = new Map();
const post = (path, body) =>
  fetch(API + path, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify(body),
    keepalive: true,
  });
export function register(o) {
  if (!o?.token || cache.get(o.token) === "Pending") return Promise.resolve();
  if (sending.has(o.token)) return sending.get(o.token);
  const {
    id,
    token,
    outlet,
    mode,
    name,
    phone,
    address,
    note,
    percent,
    total,
    reference,
  } = o;
  const body = {
    id,
    token,
    outlet,
    mode,
    name,
    phone,
    address,
    note,
    percent,
    total,
    reference,
    source: o.by,
    lines: o.lines.map(({ key, quantity }) => ({ key, quantity })),
  };
  const task = post("orders", body)
    .then(async (res) => {
      const result = await res.json();
      if (res.ok && result.ok) {
        if (!cache.has(token)) cache.set(token, "Pending");
      } else if (res.status === 409)
        cache.set(
          token,
          "Menu changed. Confirm prices with the counter on WhatsApp.",
        );
      else throw Error();
    })
    .catch(() => {
      cache.set(token, "Awaiting connection. Check WhatsApp for confirmation.");
    })
    .finally(() => sending.delete(token));
  sending.set(token, task);
  return task;
}
export async function track(order, element) {
  if (!order?.token || !element) return;
  const { token } = order;
  element.textContent = cache.get(token) || "Checking order…";
  try {
    if (sending.has(token)) await sending.get(token);
    let res = await post("track", { token });
    if (res.status === 404 && Date.now() - order.at < 3 * 3600e3) {
      await register(order);
      res = await post("track", { token });
    }
    if (res.ok) {
      const { status, paid } = await res.json();
      cache.set(token, status + (paid ? " · Payment confirmed" : ""));
    }
  } catch {
    /* A WhatsApp order can still be received without a data connection here. */
  }
  element.textContent = cache.get(token) || "Check WhatsApp for confirmation.";
}
