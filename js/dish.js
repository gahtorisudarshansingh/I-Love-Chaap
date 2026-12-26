// The page every dish on the menu has: the dish full screen, everything about it beside it, and the next
// one a flick away. Dishes that exist as 3D models fall onto their plate here too, the others are photographs
// shown whole, with their edges fading into the page.

import { CATEGORIES, MENU, itemById } from '../data/menu.js';
import { CREDITS, PHOTOS } from '../data/photos.js';
import { LOOKS, SCENE_OF } from './looks.js';
import { $, POSTER, copyHtml, drawCopy, escape, fitTitle, freshChoice, icon, onSlowLine, standIn, useCopy } from './plate.js';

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

// The still picture of a dish, for the menu and for browsers without 3D.
export const pictureOf = (id) => (SCENE_OF[id] ? `assets/scenes/${LOOKS[SCENE_OF[id]][id].photo}.webp` : `assets/dishes/${PHOTOS[id]?.same || id}.webp`);
export const standInFor = (id) => {                    // pictures that stand in for a 3D dish while it loads
  const { photo } = LOOKS[SCENE_OF[id]][id];
  return { bare: `assets/scenes/${SCENE_OF[id]}_empty.webp`, full: `assets/scenes/${photo}.webp`, tiny: `assets/scenes/tiny/${photo}.webp` };
};
export const thumbOf = (id) => `assets/dishes/thumb/${id}.webp`;
const tinyOf = (id) => `assets/dishes/tiny/${PHOTOS[id]?.same || id}.webp`;

export class DishView {
  constructor(host, addToOrder) {
    this.host = host;
    this.add = addToOrder;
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
    const lent = (PHOTOS[id]?.by || []).map((name) => CREDITS[name]);
    const section = document.createElement('section');
    section.className = 'sec dish single';
    section.setAttribute('aria-label', item.name);
    section.tabIndex = -1;
    section.innerHTML = POSTER + copyHtml({
      crumb: `<button class="crumb" type="button" data-menu="${item.cat}">${icon('left')}<span>${category.title}</span></button>`,
      also: GOES_WITH[item.cat].filter((other) => other !== id),
    })
      + (lent.length ? `<p class="credit">Representative photo by ${lent.map((one) => `<a href="${one.link}" target="_blank" rel="noopener">${escape(one.who)}</a>`).join(', ')}</p>` : '')
      + (next ? `<button class="next" type="button" data-step="1"><span>${escape(itemById.get(next).name)}</span>${icon('down')}</button>` : '');
    if (!this.stage) {                                 // no 3D here, or not yet: a plain picture
      if (SCENE_OF[id]) section.style.setProperty('--photo', `url("${new URL(pictureOf(id), document.baseURI)}")`);
      else section.insertAdjacentHTML('beforeend', `<figure class="framed"><img src="${pictureOf(id)}" alt="${escape(item.name)}"></figure>`);
    }
    return section;
  }

  // Which picture the stage draws for a dish.
  sceneFor(id) {
    if (!this.stage) return null;
    const key = SCENE_OF[id];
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
    const choice = freshChoice(id);
    const section = this.build(id);
    drawCopy(section, choice);
    const scene = this.sceneFor(id);
    this.now = { id, section, choice, scene };
    this.host.append(section);
    document.fonts.ready.then(() => fitTitle($('.title', section)));
    if (before && scene && scene === before.scene) {   // same plate, other flavour: the food changes, the page stays
      before.section.remove();
      scene.setLook(id);
      this.reveal(60);
      return;
    }
    if (scene && SCENE_OF[id]) scene.restage(id);
    if (scene) {
      const load = () => this.stage.bring(scene);
      const loading = SCENE_OF[id] && !scene.ready ? standIn(section, standInFor(id), load, 120).done : load();
      loading.catch((error) => console.warn(`No picture of ${id}.`, error));
    } else if (SCENE_OF[id] && !document.documentElement.classList.contains('flat')) {
      standIn(section, standInFor(id), () => new Promise((done) => { this.now.uncover = done; }), 60);
    }
    if (before && direction && !this.stage?.still) {
      this.last = before;
      before.section.inert = true;
      this.slide = { at: performance.now(), direction };
      this.place(0);
    } else {
      before?.section.remove();
      this.arrive();
    }
  }

  // The 3D has arrived. If a dish is already on the page it takes over from the picture there.
  attach(stage) {
    this.stage = stage;
    if (!this.now) return;
    const { id, section, uncover } = this.now;
    const scene = this.sceneFor(id);
    this.now.scene = scene;
    if (SCENE_OF[id]) scene.restage(id);
    if (stage.still) scene.finish();
    else scene.start();
    if (!SCENE_OF[id]) scene.clock = Math.max(scene.clock, 1.2);        // the light is already on
    stage.bring(scene).then(() => {
      uncover?.();
      const plain = $('.framed', section);
      plain?.classList.add('gone');
      setTimeout(() => plain?.remove(), 500);
    }).catch((error) => console.warn(`No picture of ${id}.`, error));
  }

  close() {
    if (!this.now) return;
    this.settle();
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

  arrive() {
    const { scene } = this.now;
    if (scene) {
      if (this.stage.still) scene.finish();
      else scene.start();
    }
    this.reveal(this.stage?.still || !scene ? 0 : 280);
    this.now.section.focus({ preventScroll: true });
    // have the next one ready
    const next = neighbour(this.now.id, 1);
    if (this.stage && next && !onSlowLine()) setTimeout(() => { if (this.open) this.warm(next); }, 900);
  }

  warm(id) {
    if (SCENE_OF[id]) { this.stage.warm(SCENE_OF[id], id); return; }
    new Image().src = pictureOf(id);
  }

  reveal(wait) {
    const { section } = this.now;
    setTimeout(() => section.classList.add('shown'), wait);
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
