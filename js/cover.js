// The photograph of a dish, laid over the 3D stage: the empty plate for the moment the 3D takes to load, the
// finished dish when it takes longer, and all there is on a slow line or a slow phone.

import { itemById } from '../data/menu.js';
import { photoURL } from './live.js';
import { PHOTOS } from '../data/photos.js';
import { SHOTS, beside, crop, glareOf, small } from './frame.js';
import { LOOKS, SCENE_OF } from './looks.js';
import * as pace from './pace.js';

// ---------------------------------------------------------------- which picture

const counter = () => `counter_${small.matches ? 'm' : 'd'}`;
function fileOf(id, size = '') {
  const uploaded = photoURL(itemById.get(id));
  if (uploaded) return uploaded;
  const studio = id === 'counter' ? `${counter()}_full` : LOOKS[SCENE_OF[id]]?.[id].photo;
  return studio ? `assets/scenes/${size}${studio}.webp` : `assets/dishes/${size}${PHOTOS[id]?.same || id}.webp`;
}
export const pictureOf = (id) => fileOf(id, pace.good() ? '' : 'light/');     // a lighter copy on a slow line
export const tinyOf = (id) => fileOf(id, 'tiny/');     // a few hundred bytes, shown out of focus
export const thumbOf = (id) => photoURL(itemById.get(id)) || `assets/dishes/thumb/${id}.webp`;
const plateOf = (kind, size = '') => `assets/scenes/${size}${kind === 'counter' ? counter() : kind}_empty.webp`;

// Is the 3D of a dish worth fetching now? On a slow line only if an earlier visit has left it in the browser.
export async function worthIt(id) {
  if (itemById.get(id)?.photo) return false;
  if (pace.fit()) return true;
  const kind = id === 'counter' ? id : SCENE_OF[id];
  const surface = id === 'counter' ? 'counter_full' : LOOKS[kind][id].photo;
  return pace.wanted() && pace.stored(['vendor/three.core.min.js', `assets/scenes/${kind}.bin`, `assets/surfaces/${surface}.webp`]);
}

// Ask for the files of a dish while the 3D code is still on its way, instead of after it. They wait in the browser.
export function headStart(id) {
  const kind = id === 'counter' ? id : SCENE_OF[id];
  const look = id === 'counter' ? { photo: 'counter_full', layout: 'counter' } : LOOKS[kind][id];
  const shapes = [kind, look.shape].filter(Boolean).flatMap((name) => [`assets/scenes/${name}.json`, `assets/scenes/${name}.bin`]);
  for (const file of [...shapes, `assets/surfaces/${look.layout}.json`, 'assets/surfaces/tone.bin', 'assets/surfaces/gains.json']) fetch(file, { priority: 'low' }).catch(() => {});
  for (const file of [plateOf(kind), `assets/surfaces/${look.photo}.webp`, `assets/surfaces/${look.relief || look.layout}.relief.webp`]) fetchPicture(file, false);
}

// ---------------------------------------------------------------- the picture on the page

export const POSTER = '<div class="poster" aria-hidden="true"></div>';
const EASE = 'cubic-bezier(.22, .61, .36, 1)';
const px = (value) => `${value.toFixed(2)}px`;

function fetchPicture(file, urgent = true) {
  const image = new Image();
  image.alt = '';
  if (file.startsWith('https:')) image.crossOrigin='anonymous';
  image.fetchPriority = urgent ? 'high' : 'low';
  image.src = file;
  return { image, there: image.decode().then(() => true, () => false) };   // drawn whole, never line by line
}

export class Cover {
  // kind: the studio shot, see SHOTS. Without one it is a photograph of its own, shown whole.
  constructor(section, kind = null) {
    this.section = section;
    this.box = section.querySelector('.poster');
    this.kind = kind;
    this.free = undefined;                             // see crop()
    this.id = null;                                    // the dish whose photograph is on it, or on its way
    this.showing = null;                               // resolves when that photograph is there
    this.waiting = null;                               // a photograph that is kept at hand
    this.layers = [];                                  // what is on it, the newest last
    this.near = 1;                                     // where the camera stands: 1 before a fall, 0 when the dish is served
    this.turn = 0;                                     // goes up with every change, so what was asked for earlier can be left out
  }

  // The empty plate: out of focus at once, then as it is.
  bare() {
    this.turn += 1;
    this.id = null;
    this.focus(plateOf(this.kind), plateOf(this.kind, 'tiny/'), 'bare');
  }

  // Lay down a picture, and a version of a few hundred bytes for as long as the picture itself is not here.
  // The counter already has its own in index.html.
  focus(file, tiny, how) {
    const { turn } = this;
    const picture = typeof file === 'string' ? fetchPicture(file) : file;
    let sharp = false;
    if (!picture.here && this.kind !== 'counter') {
      const soft = fetchPicture(tiny);
      soft.there.then((there) => { if (there && !sharp && turn === this.turn) this.put(soft.image, 'soft'); });
    }
    return picture.there.then((there) => {
      if (!there || turn !== this.turn) return there;
      sharp = true;
      this.put(picture.image, how);
      return true;
    });
  }

  // Have the photograph at hand in case it is needed. urgent: someone is waiting for this dish.
  expect(id, urgent = true) {
    if (this.waiting?.id !== id) {
      const picture = { id, here: false, ...fetchPicture(pictureOf(id), urgent) };
      this.waiting = picture;
      picture.there.then((there) => {
        picture.here = there;
        if (!there && this.waiting === picture) this.waiting = null;       // the line dropped: ask again next time
      });
    }
    return this.waiting;
  }

  // The finished dish: out of focus almost at once, and sharp when the photograph is here.
  photo(id) {
    if (this.id === id) return this.showing;
    this.turn += 1;
    this.id = id;
    this.showing = this.focus(this.expect(id), tinyOf(id), 'photo').then((there) => {
      if (this.waiting?.id === id) this.waiting = null;
      if (!there && this.id === id) this.id = null;    // the line dropped: the next click asks again
    });
    return this.showing;
  }

  // Lay a picture over what is there.
  put(image, how) {
    const layer = { how, image, element: image, near: this.near, ratio: image.naturalWidth / image.naturalHeight };
    if (!this.kind) {
      layer.element = document.createElement('figure');
      layer.element.append(image);
      layer.glare = glareOf(image);
    }
    const under = [...this.layers];
    this.layers.push(layer);
    this.box.append(layer.element);
    this.place(layer);
    if (how === 'photo') {
      this.near = 0;
      if (!document.documentElement.classList.contains('calm')) this.draw(layer);
    }
    void layer.element.offsetWidth;
    layer.element.classList.add(how, 'on');
    this.section.classList.remove('soft');
    setTimeout(() => {
      under.forEach(({ element }) => element.remove());
      this.layers = this.layers.filter((one) => !under.includes(one));
    }, 600);
  }

  // The camera draws back from the plate, or a little closer to a photograph.
  draw(layer) {
    if (!layer.element.style.width) return;            // its page has just been closed
    if (this.kind && layer.near) layer.motion = layer.image.animate({ transform: [layer.start, 'none'] }, { duration: 3000, easing: EASE });
    if (!this.kind) layer.image.animate({ transform: ['none', 'scale(1.075)'] }, { duration: 6000, easing: EASE, fill: 'forwards' });
  }

  place(layer) {
    const { clientWidth: width, clientHeight: height } = this.box;
    if (!width || !height) return;
    const { style } = layer.element;
    if (!this.kind) {
      const { x, y, wide, tall, fade } = beside(layer.ratio, width, height, small.matches, layer.glare);
      Object.assign(style, { left: px(x - wide / 2), top: px(y - tall / 2), width: px(wide), height: px(tall) });
      style.setProperty('--fade', px(fade));
      return;
    }
    const at = (near) => {
      const part = crop(SHOTS[this.kind], layer.ratio, width / height, { near, narrow: small.matches, free: this.free });
      const wide = width / part.width;
      return { x: -part.left * wide, y: (-part.top * height) / part.height, wide, tall: height / part.height };
    };
    const rest = at(0);
    const start = at(1);
    Object.assign(style, { left: px(rest.x), top: px(rest.y), width: px(rest.wide), height: px(rest.tall) });
    layer.start = `translate(${px(start.x - rest.x)}, ${px(start.y - rest.y)}) scale(${start.wide / rest.wide})`;
    style.transform = layer.near && layer.how !== 'photo' ? layer.start : '';
  }

  // The window has another size.
  fit() { this.layers.forEach((layer) => this.place(layer)); }

  // Resolves when the photograph is there and has come to rest.
  async rest() {
    await this.showing;
    await this.layers.at(-1)?.motion?.finished.catch(() => {});
  }

  // Take it away: the 3D behind it shows the same.
  lift() {
    this.turn += 1;
    this.id = null;
    this.showing = null;
    this.waiting = null;
    this.near = 1;
    const layers = this.layers.splice(0);
    layers.forEach(({ element }) => element.classList.remove('on'));
    setTimeout(() => layers.forEach(({ element }) => element.remove()), 600);
    this.section.classList.remove('soft');
  }
}

// ---------------------------------------------------------------- does it fall, or is it a photograph?

const PATIENCE = 1000;                                 // milliseconds: nobody waits longer than this for a fall
const OPENING = 3000;                                  // the first page may take this long, counted from the moment its address was opened
export const WEIGHT = { code: 220, dish: 480, look: 250 };                 // about how many KB each takes to fetch

// Someone calls up a dish. If its 3D is here, or arrives within a second of the click, it falls. If not, its
// photograph is shown straight away and stays. When the 3D arrives after that it takes over without anyone
// noticing, so that the next dish can fall. On a slow line or phone the 3D is not even asked for.
//
//   ready     the 3D of this dish is here
//   load      fetches it
//   weight    how much that is
//   behind    3D is showing already: 'plate' while the plate is empty, 'dish' with another dish on it
//   patience  another limit than the usual second
//   onFall, onPhoto, onLate   what the page does in each case
//
// Returns how it went: 'wait', then 'fall' or 'photo', then 'late' when the 3D has taken over from the photograph.
export function callUp({ cover, id, ready, load, weight, behind = null, patience = Math.max(PATIENCE, OPENING - performance.now()), onFall, onPhoto, onLate }) {
  let over = false;
  let timer = 0;
  const call = { id, how: 'wait', done: null, stop() { over = true; clearTimeout(timer); } };

  const showPhoto = () => {
    clearTimeout(timer);
    call.how = 'photo';
    if (behind === 'dish') cover.near = 0;             // the camera has come to rest already
    onPhoto();
    return cover.photo(id);
  };
  const fetch3D = async () => {
    try {
      await load();
    } catch (error) {
      console.warn(`${id}: no 3D for now.`, error);
      if (!over && call.how === 'wait') await showPhoto();
      return;
    }
    if (over) return;
    if (call.how === 'wait') {
      clearTimeout(timer);
      call.how = 'fall';
      onFall();
      return;
    }
    await cover.rest();
    if (over) return;
    call.how = 'late';
    onLate();
  };

  if (ready) {
    call.how = 'fall';
    call.done = Promise.resolve();
    onFall();
  } else if (cover.id === id || !pace.fit() || !pace.inTime(weight, patience)) {
    // The photograph has the line to itself. After it has come in the line may have proved good enough for the 3D.
    call.done = showPhoto().then(async () => { if (!over && await worthIt(id)) await fetch3D(); });
  } else {
    if (!behind && !cover.layers.length) cover.bare();
    cover.expect(id);
    timer = setTimeout(showPhoto, patience);
    call.done = fetch3D();
  }
  return call;
}
