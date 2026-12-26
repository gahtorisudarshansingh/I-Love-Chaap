// Every dish that exists as a 3D model: which scene it belongs to and which files it uses.
//
//   photo    the finished studio picture                    assets/scenes/<photo>.webp
//   layout   where each side of each piece sits on a sheet  assets/surfaces/<layout>.json, .relief.webp
//   shape    pieces of its own, on top of the scene's       assets/scenes/<shape>.json, .bin
//   without  pieces of the scene it leaves out, by the start of their name
//
// The colour sheet always carries the name of the photo:    assets/surfaces/<photo>.webp

const look = (photo, layout, shape) => ({ photo, layout, shape });
const gravy = (sauce, ...rest) => ({ ...look(...rest), sauce });             // sauce: its colour while it pours

export const LOOKS = {
  tandoor: {
    'malai-chaap': { ...look('tandoor_malai', 'tandoor'), relief: 'tandoor_malai', cream: true },
    'tandoori-chaap': look('tandoor_tandoori', 'tandoor'),
    'afghani-chaap': { ...look('tandoor_afghani', 'tandoor'), relief: 'tandoor_afghani', cream: true },
    'achari-chaap': look('tandoor_achari', 'tandoor'),
    'hariyali-chaap': look('tandoor_hariyali', 'tandoor'),
    'ak-47-chaap': look('tandoor_ak47', 'tandoor'),
    'pudina-chaap': look('tandoor_pudina', 'tandoor'),
    'angara-chaap': look('tandoor_angara', 'tandoor'),
    'lemon-chaap': look('tandoor_lemon', 'tandoor_lemon', 'tandoor_lemon'),
    'paneer-stuffed-chaap': look('tandoor_stuffed', 'tandoor_stuffed', 'tandoor_stuffed'),
    'hot-crispy-chaap': look('tandoor_crispy', 'tandoor_crispy', 'tandoor_crispy'),
    'veg-tangdi': look('tandoor_tangdi', 'tandoor_leg', 'tandoor_leg'),
    'crispy-leg-piece': look('tandoor_crispyleg', 'tandoor_leg', 'tandoor_leg'),
    'smoky-leg-piece': look('tandoor_smokyleg', 'tandoor_leg', 'tandoor_leg'),
    'pineapple-tikka': look('tandoor_pineapple', 'tandoor_pineapple', 'tandoor_pineapple'),
  },
  gravy: {
    'changezi-chaap': gravy('#bb5409', 'gravy_changezi', 'gravy', 'gravy_drizzle'),
    'veg-mutton-chaap': gravy('#7e2f09', 'gravy_mutton', 'gravy', 'gravy_drizzle'),
    'kali-mirch-chaap': gravy('#ccaa78', 'gravy_kalimirch', 'gravy', 'gravy_drizzle'),
    'butter-chaap': gravy('#d7741c', 'gravy_butter', 'gravy', 'gravy_drizzle'),
    'afghani-chaap-gravy': gravy('#e2d2af', 'gravy_afghani', 'gravy'),
    'kadhai-chaap': gravy('#8f330a', 'gravy_kadhai', 'gravy_kadhai', 'gravy_kadhai'),
    'veg-keema-chaap': gravy('#642610', 'gravy_keema', 'gravy_keema', 'gravy_keema'),
  },
  rolls: {
    'malai-chaap-roll': { ...look('rolls_malai', 'rolls'), relief: 'rolls_malai' },
    'tandoori-chaap-roll': look('rolls_tandoori', 'rolls'),
    'masala-chaap-roll': look('rolls_masala', 'rolls'),
    'paneer-tikka-roll': look('rolls_paneer', 'rolls'),
    'smoky-chaap-roll': look('rolls_smoky', 'rolls'),
  },
  momos: {
    'tandoori-momos': look('momos_tandoori', 'momos'),
    'afghani-momos': look('momos_afghani', 'momos'),
    'steamed-momos': { ...look('momos_steamed', 'momos'), without: 'leaf' },
    'fried-momos': { ...look('momos_fried', 'momos'), without: 'leaf' },
  },
  chinese: {
    'chilli-chaap': look('chinese_chilli', 'chinese_chilli'),
    'honey-chilli-paneer': look('chinese_paneer', 'chinese_paneer', 'chinese_paneer'),
    'veg-manchurian': look('chinese_manchurian', 'chinese_manchurian', 'chinese_manchurian'),
  },
  thali: {
    'maharaja-thali': {
      ...look('thali_maharaja', 'thali', 'thali_pieces'),
      sauce: { gravy_paneer: '#c2570f', gravy_dal: '#4a1e0a', raita: '#ece6d6', chutney: '#5f8f24', cream_malai: '#e6dcc4' },
    },
  },
};

// dish id -> the scene it is staged in
export const SCENE_OF = Object.fromEntries(
  Object.entries(LOOKS).flatMap(([scene, dishes]) => Object.keys(dishes).map((id) => [id, scene])),
);
