// The page every dish on the menu has: the dish full screen, everything about it beside it, and the next
// one a flick away. Dishes that exist as 3D models fall onto their plate here too, the others are photographs
// shown whole, with their edges fading into the page.

import { CATEGORIES, MENU, itemById } from '../data/menu.js';
import { CREDITS, PHOTOS } from '../data/photos.js';
import { Cover, POSTER, WEIGHT, callUp, pictureOf, tinyOf, worthIt } from './cover.js';
import { SCENE_OF } from './looks.js';
import { $, copyHtml, drawCopy, escape, fitTitle, freshChoice, icon, useCopy } from './plate.js';

const SLIDE = 800;
const easing = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

const GOES_WITH = {
  tandoor: ['rumali-roti', 'mint-chutney'], gravy: ['butter-naan', 'rumali-roti'], rolls: ['steamed-momos', 'mint-chutney'],
  momos: ['veg-noodles', 'veg-soup'], chinese: ['veg-fried-rice', 'hakka-noodles'], noodles: ['veg-manchurian', 'boondi-raita'],
  north: ['butter-naan', 'jeera-rice'], thali: ['butter-naan', 'steamed-momos'], breads: ['butter-chaap', 'dal-makhani'],
  combos: ['steamed-momos', 'mint-chutney'], platters: ['rumali-roti', 'mint-chutney'], sides: ['malai-chaap', 'rumali-roti'],
};

const order = new Map(MENU.map((item, i) => [item.id, i]));
export const neighbour = (id, step) => MENU[order.get(id) + step]?.id;
export const between = (from, to) => Math.sign(order.get(to) - order.get(from));

export class DishView {
  // bringStage fetches the 3D and hands it over, null where there is none.
  constructor(host, addToOrder, bringStage) {
    this.host = host;
    this.add = addToOrder;
    this.bringStage = bringStage;
    this.stage = null;
    this.now = null;                                   // the dish on the page
    this.last = null;                                  // the one sliding away
    this.slide = null;
    this.solid = new Map();                            // 3D scenes of its own, so the pages along the counter keep theirs
    this.photos = new Map();
    host.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button && this.now) useCopy(button, this.now.section, this.now.choice, this.add);
    });
  }

  get open() { return !!this.now; }
  get item() { return this.now && itemById.get(this.now.id); }

  build(id) {
    const item = itemById.get(id);
    const category = CATEGORIES.find((entry) => entry.id === item.cat);
    const next = neighbour(id, 1);
    const lent = (item.photo ? [] : PHOTOS[id]?.by || []).map((name) => CREDITS[name]);
    const section = document.createElement('section');
    section.className = 'sec dish single';
    section.setAttribute('aria-label', item.name);
    section.tabIndex = -1;
    section.innerHTML = POSTER + copyHtml({
      crumb: `<button class="crumb" type="button" data-menu="${item.cat}">${icon('left')}<span>${escape(category.title)}</span></button>`,
      also: (GOES_WITH[item.cat] || []).filter((other) => other !== id),
    })
      + (lent.length ? `<p class="credit">Representative photo by ${lent.map((one) => `<a href="${one.link}" target="_blank" rel="noopener">${escape(one.who)}</a>`).join(', ')}</p>` : '')
      + (next ? `<button class="next" type="button" data-step="1"><span>${escape(itemById.get(next).name)}</span>${icon('down')}</button>` : '');
    return section;
  }

  // What the stage draws for a dish. Nothing without a stage: then the page has the photograph itself.
  sceneFor(id) {
    if (!this.stage) return null;
    const key = itemById.get(id).photo ? null : SCENE_OF[id];
    if (key) {
      if (!this.solid.has(key)) this.solid.set(key, this.stage.another(key));
      return this.solid.get(key);
    }
    const kept = this.photos.get(id) || this.stage.photograph(pictureOf(id), tinyOf(id));
    this.photos.delete(id);
    this.photos.set(id, kept);                         // newest last
    for (const [old, scene] of this.photos) {          // a handful stays in memory, the rest is let go
      if (this.photos.size <= 6) break;
      if (scene === this.now?.scene || scene === this.last?.scene) continue;
      scene.dispose();
      this.photos.delete(old);
    }
    return kept;
  }

  // direction: 1 when the dish comes from below, -1 from above, 0 when the page just opens
  show(id, direction = 0) {
    if (this.now?.id === id) return;
    const before = this.now;
    this.settle();
    const section = this.build(id);
    const page = { id, section, choice: freshChoice(id), kind: itemById.get(id).photo ? null : SCENE_OF[id] || null, scene: this.sceneFor(id), call: null, here: false };
    drawCopy(section, page.choice);
    this.now = page;
    this.host.append(section);
    page.cover = new Cover(section, page.kind);
    document.fonts.ready.then(() => fitTitle($('.title', section)));

    // same plate, other dish: the food changes, the page stays
    const stays = !!page.kind && !!page.scene?.ready && page.scene === before?.scene && before.call.how !== 'photo';
    before?.call?.stop();
    if (page.kind) this.callUp(page, { stays });
    else if (page.scene) page.scene.bring().catch((error) => console.warn(`No picture of ${id}.`, error));
    else page.cover.photo(id);

    if (stays) {
      before.section.remove();
      this.arrive(60);
    } else if (before && direction && !this.stage?.still) {
      this.last = before;
      before.section.inert = true;
      this.slide = { at: performance.now(), direction };
      this.place(0);
    } else {
      before?.section.remove();
      this.arrive();
    }
  }

  // Let the dish fall, or show its photograph.
  callUp(page, { stays = false, patience } = {}) {
    const { id, cover, section } = page;
    const ready = !!page.scene?.has(id);
    if (page.scene?.ready && !stays && !ready) page.scene.rewind();        // an empty plate to begin with
    page.call = callUp({
      cover,
      id,
      patience,
      ready,
      behind: stays ? 'dish' : page.scene?.ready ? 'plate' : null,
      weight: page.scene?.ready ? WEIGHT.look : WEIGHT.dish + (this.stage ? 0 : WEIGHT.code),
      load: async () => {
        if (!(await this.bringStage())) throw new Error('This browser shows no 3D');
        page.scene ??= this.sceneFor(id);
        await page.scene.bring(id);
      },
      onFall: () => {
        cover.lift();
        if (stays) page.scene.change(id);
        else page.scene.restage(id);
        if (page.here) this.begin(page);
      },
      onPhoto: () => section.classList.add('shown'),
      onLate: () => {
        page.scene.restage(id);
        page.scene.finish();
        cover.lift();
      },
    });
  }

  begin({ scene }) {
    if (this.stage.still) scene.finish();
    else scene.start();
  }

  close() {
    if (!this.now) return;
    this.settle();
    this.now.call?.stop();
    this.now.section.remove();
    this.now = null;
  }

  settle() {
    this.last?.section.remove();
    this.last = null;
    this.slide = null;
    if (this.now) this.now.section.style.transform = '';
  }

  place(t) {
    const { direction } = this.slide;
    this.now.section.style.transform = `translate3d(0, ${direction * (1 - t) * 100}%, 0)`;
    this.last.section.style.transform = `translate3d(0, ${-direction * t * 100}%, 0)`;
  }

  arrive(wait = this.stage?.still || !this.now.scene ? 0 : 280) {
    const page = this.now;
    page.here = true;
    if (page.kind ? page.call.how === 'fall' : page.scene) this.begin(page);
    setTimeout(() => page.section.classList.add('shown'), wait);
    page.section.focus({ preventScroll: true });
    this.lookAhead(page);
  }

  // Have the next dish ready while someone looks at this one. On a slow line that is only its photograph.
  async lookAhead(page) {
    const next = neighbour(page.id, 1);
    await page.call?.done;
    await new Promise((done) => { setTimeout(done, page.call?.how === 'fall' ? 2600 : 900); });    // let the fall run smoothly first
    if (!next || this.now !== page) return;
    if (SCENE_OF[next] && this.stage && await worthIt(next)) this.sceneFor(next).bring(next, true).catch(() => {});
    else new Image().src = pictureOf(next);
  }

  // The dish on the page once more, now that the line is better or things may move again.
  again(patience) {
    const page = this.now;
    if (!page?.kind) { page?.scene?.start(); return; }
    page.call.stop();
    if (patience) page.cover.id = null;                // asked for on purpose: this fall may take a while to load
    this.callUp(page, { patience });
  }

  // The 3D is gone: what is on the page becomes a photograph.
  leaveStage() {
    this.stage = null;
    this.solid.clear();
    this.photos.clear();
    if (this.last) this.last.scene = null;
    if (!this.now) return;
    this.now.scene = null;
    if (this.now.kind) this.again();
    else this.now.cover.photo(this.now.id);
  }

  // Called every frame. Returns what the stage has to draw: [scene, screens below the top].
  frame(time) {
    if (!this.slide) return [[this.now.scene, 0]];
    const t = Math.min(1, (time - this.slide.at) / SLIDE);
    const eased = easing(t);
    const { direction } = this.slide;
    this.place(eased);
    const list = [[this.last.scene, -direction * eased], [this.now.scene, direction * (1 - eased)]];
    if (t >= 1) {
      this.settle();
      this.arrive();
    }
    return list;
  }

  get busy() {
    const scene = this.now?.scene;
    return !!this.slide || !!scene && (scene.moving || scene.state === 'building');
  }
}
