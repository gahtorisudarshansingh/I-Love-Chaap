// Where a picture sits on the screen. The 3D camera and the plain photographs both go by this, so one can take
// over from the other without anything on the page moving.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Phones and upright tablets: the dish sits below the words instead of beside them. Matches the rule in site.css.
export const small = matchMedia('(max-width: 540px), (max-width: 820px) and (orientation: portrait), (max-aspect-ratio: 3/4)');

// focus: the middle of the dish in its studio picture, as a share of the width and of the height.
// middle, tall: where the glass case is in the upright picture phones get.
export const SHOTS = {
  counter: { focus: [0.70, 0.0], hang: true, middle: 0.68, tall: 0.319 },
  tandoor: { focus: [0.67, 0.55] },
  gravy: { focus: [0.68, 0.53] },
  rolls: { focus: [0.66, 0.54] },
  momos: { focus: [0.67, 0.54] },
  chinese: { focus: [0.68, 0.55] },
  thali: { focus: [0.68, 0.54] },
};

// The part of a studio picture that fills a box, as shares of the picture.
//   ratio    width over height of the picture, view the same for the box
//   near     1 before a fall, 0 once the dish is served: in between the camera draws back a little
//   narrow   the box is the lower part of a phone screen
//   free     opening page on a phone: from where to where the words leave the screen free
export function crop({ focus, hang, middle, tall }, ratio, view, { near = 0, narrow = false, free = [0.48, 0.92] } = {}) {
  const upright = ratio < 1;
  const zoom = 1.035 + 0.13 * near * (upright ? 0.3 : 1);
  let width = (view > ratio ? 1 : view / ratio) / zoom;
  let height = (view > ratio ? ratio / view : 1) / zoom;
  if (upright) {                                       // centre the glass case in the space the words leave
    const goal = Math.max((free[0] + free[1]) / 2, free[0] + tall / height / 2);
    return { left: (1 - width) / 2, top: clamp(middle - goal * height, 0, 1 - height), width, height };
  }
  if (hang && view < 1.6) {                            // squarer screens step back: above the case there is only night
    width *= 1.6 / view;
    height *= 1.6 / view;
  }
  const wanted = narrow ? 0.5 : 0.5 + (focus[0] - 0.5) * (width < 0.97 / zoom ? 0.8 : 1);
  return {
    left: clamp(focus[0] - wanted * width - 0.045 * near, 0, 1 - width),
    top: height > 1 ? 1 - height : clamp(focus[1] * (1 - height), 0, 1 - height),
    width,
    height,
  };
}

// A photograph of any shape, always whole: beside the words on a wide screen, below them on a phone.
// Returns its middle and its size, and over what distance its edges fade into the page.
export function beside(ratio, width, height, narrow, glare = 0) {
  const [left, right, top, bottom] = narrow ? [0, 1, 0.10, 0.99] : [0.355, 1, 0.115, 1];
  const tall = Math.min(((right - left) * width) / ratio, (bottom - top) * height) * 1.06;     // a little larger than the space: only faded edge is lost
  const wide = tall * ratio;
  return {
    x: ((left + right) / 2) * width,
    y: ((top + bottom) / 2) * height,
    wide,
    tall,
    fade: (Math.min(wide, tall) / 2) * (narrow ? 0.33 : 0.36) * (1 + 0.45 * glare),            // white backgrounds fade over a longer way
  };
}

// How bright the rim of a photograph is, 0 to 1.
export function glareOf(image) {
  const side = 24;
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0, side, side);
  const { data } = pen.getImageData(0, 0, side, side);
  let sum = 0;
  let count = 0;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (Math.min(x, y, side - 1 - x, side - 1 - y) > 1) continue;
      const k = (y * side + x) * 4;
      sum += (0.3 * data[k] + 0.59 * data[k + 1] + 0.11 * data[k + 2]) / 255;
      count += 1;
    }
  }
  const t = clamp((sum / count - 0.45) / 0.5, 0, 1);
  return t * t * (3 - 2 * t);
}
