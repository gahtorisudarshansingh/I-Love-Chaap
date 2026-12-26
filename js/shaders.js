// Shading for the food in the air. The lights are the ones the studio pictures were taken with,
// in the same places and strengths, and the colours go through the same film tone at the end.

export const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < 5; i++) { sum += amp * noise(p); p = p * 2.03 + 17.1; amp *= 0.5; }
    return sum;
  }
`;

// Soft shadow from the big studio light: sharper close to the plate, wider the higher a piece is.
const SHADOW = /* glsl */ `
  uniform sampler2D tShadow;
  uniform mat4 uShadowMatrix;
  uniform float uShadowOn, uShadowSpan;
  // a fine, even scatter instead of grain, so soft edges stay smooth
  float scatter(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))) * 6.2832; }
  float shadowAt(vec3 world, float turn) {
    if (uShadowOn < 0.01) return 0.0;
    vec3 at = (uShadowMatrix * vec4(world, 1.0)).xyz;
    if (at.x < 0.02 || at.x > 0.98 || at.y < 0.02 || at.y > 0.98) return 0.0;
    float mine = at.z - 0.0022;
    float gap = 0.0, found = 0.0;
    for (int i = 0; i < 12; i++) {
      float r = sqrt((float(i) + 0.5) / 12.0) * 0.070;
      float a = float(i) * 2.39996 + turn;
      float other = textureLod(tShadow, at.xy + r * vec2(cos(a), sin(a)), 0.0).r;
      if (other < mine) { gap += mine - other; found += 1.0; }
    }
    if (found < 0.5) return 0.0;
    float wide = clamp(gap / found * uShadowSpan * 0.0048, 0.0025, 0.075);
    float dark = 0.0;
    for (int i = 0; i < SHADOW_TAPS; i++) {
      float r = sqrt((float(i) + 0.5) / float(SHADOW_TAPS)) * wide;
      float a = float(i) * 2.39996 + turn;
      dark += smoothstep(-0.0012, 0.0012, mine - textureLod(tShadow, at.xy + r * vec2(cos(a), sin(a)), 0.0).r);
    }
    return dark / float(SHADOW_TAPS) * smoothstep(0.0, 4.0, found) * uShadowOn;
  }
`;

const TONE = /* glsl */ `
  uniform highp sampler3D tTone;
  vec3 film(vec3 light) {
    vec3 stops = clamp((log2(max(light, vec3(1e-6))) + 9.0) / 14.0, 0.0, 1.0);
    return texture(tTone, stops * (32.0 / 33.0) + 0.5 / 33.0).rgb;
  }
`;

const LIGHTS = /* glsl */ `
  #define LIGHTS 4
  uniform vec3 uLightAt[LIGHTS], uLightAim[LIGHTS], uLightTint[LIGHTS], uLightLong[LIGHTS];
  uniform float uLightSize[LIGHTS];
  uniform float uAmbient;
  uniform vec3 uGain;

  // surface colour and direction in, light out. wet is sauce, milk is how far light travels inside (cream, dough, paneer)
  vec3 lit(vec3 world, vec3 n, vec3 albedo, float rough, float wet, float milk, float key, float thin) {
    vec3 v = normalize(cameraPosition - world);
    vec3 total = albedo * uAmbient * (0.62 + 0.38 * n.z), gloss = vec3(0.0);
    float under = 0.50 + 0.50 * smoothstep(-0.9, 0.5, n.z);          // little light reaches the underside
    for (int i = 0; i < LIGHTS; i++) {
      vec3 span = uLightLong[i];
      vec3 to = uLightAt[i] - world;
      if (dot(span, span) > 0.0) to += span * clamp(dot(-to, span) / dot(span, span), -1.0, 1.0);   // a tube is a line, not a point
      float d2 = dot(to, to);
      vec3 l = to / sqrt(d2);
      float facing = max(dot(-l, uLightAim[i]), 0.0);
      vec3 power = uLightTint[i] * facing / d2;
      if (dot(span, span) > 0.0) power *= min(1.0, sqrt(d2) / (length(span) * 1.3));
      float seen = i == 0 ? key : 1.0;
      float soft = uLightSize[i];
      float lean = dot(n, l);
      float falling = clamp((lean + soft + milk) / (1.0 + soft + milk), 0.0, 1.0);
      falling = max(falling, thin * 0.62 * clamp(-lean, 0.0, 1.0));    // light shines through a leaf
      vec3 h = normalize(l + v);
      float nh = max(dot(n, h), 0.0), lh = max(dot(l, h), 0.05);
      float r = clamp(rough + soft * 0.35, 0.08, 1.0);
      float a2 = r * r * r * r;
      float d = nh * nh * (a2 - 1.0) + 1.0;
      float shine = a2 / (3.14159 * d * d) * 0.25 / max(lh * lh * (r + 0.5), 0.05);
      vec3 matte = albedo / 3.14159;
      vec3 bleed = matte * vec3(0.55, 0.16, 0.05) * (1.0 - falling) * smoothstep(-0.7, 0.2, lean) * 0.35;   // light carries a little through soft food
      power *= seen * mix(under, 1.0, 0.45);
      total += power * (matte * falling + bleed);
      gloss += power * (0.026 + 0.030 * wet) * shine * max(lean, 0.0);
    }
    return total * uGain + gloss * dot(uGain, vec3(0.3, 0.6, 0.1));        // the gain tints the food, never the highlights
  }

  // kitchen foil: every crumpled facet mirrors a lamp, the warm table or the dark room between them
  vec3 mirrored(vec3 world, vec3 n, float key) {
    vec3 v = normalize(cameraPosition - world);
    vec3 r = reflect(-v, n);
    vec3 total = mix(vec3(0.030, 0.029, 0.031), vec3(0.16, 0.075, 0.030), smoothstep(-0.05, -0.60, r.z) * smoothstep(-0.2, 0.7, r.x));
    for (int i = 0; i < LIGHTS; i++) {
      vec3 to = uLightAt[i] - world;
      float d2 = dot(to, to);
      vec3 l = to / sqrt(d2);
      float wide = uLightSize[i] * 1.25;
      float seen = smoothstep(cos(wide * 1.45), cos(wide * 0.55), dot(r, l)) * (i == 0 ? key : 1.0);
      total += uLightTint[i] * max(dot(-l, uLightAim[i]), 0.0) / d2 * seen * 0.55 / (3.14159 * wide * wide);
    }
    return total * uGain;
  }
`;

export const PIECE_VERTEX = /* glsl */ `
  attribute float along;                                               // drizzles only: how far along the line
  uniform mat4 uHome;
  varying vec3 vLocal, vLean, vWorld;
  varying vec4 vHome;
  varying float vAlong;
  void main() {
    vLocal = position;
    vAlong = along;
    vLean = normal;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vHome = uHome * vec4(position, 1.0);                               // where this point sits in the finished picture
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const PIECE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform mat4 modelMatrix;
  uniform sampler2D tFull, tSurface, tRelief;
  uniform vec2 uSheet;
  uniform vec4 uCell[6];
  uniform vec3 uLow, uExtent;
  uniform float uPhoto, uRough, uWet, uFoil, uLight, uRoof, uTime, uFill, uPool, uThin, uGrain, uMilk;
  uniform vec4 uPlain;
  varying vec3 vLocal, vLean, vWorld;
  varying vec4 vHome;
  varying float vAlong;
  ${NOISE}
  ${SHADOW}
  ${TONE}
  ${LIGHTS}

  // one side of the piece: its colour, and which way its surface leans
  void side(int face, vec2 q, float weight, vec3 right, vec3 up, vec3 outward, inout vec3 colour, inout vec3 lean) {
    if (weight < 0.004) return;
    vec4 cell = uCell[face];
    vec2 px = vec2(cell.x + q.x * cell.z, cell.y + (1.0 - q.y) * cell.w) / uSheet;
    colour += weight * texture(tSurface, vec2(px.x, 1.0 - px.y)).rgb;
    float a = texture(tRelief, vec2(px.x, 1.0 - px.y * 0.5)).r * 2.0 - 1.0;
    float b = texture(tRelief, vec2(px.x, 0.5 - px.y * 0.5)).r * 2.0 - 1.0;
    lean += weight * (right * a + up * b + outward * sqrt(max(0.02, 1.0 - a * a - b * b)));
  }

  void main() {
    if (vWorld.z > uRoof) discard;                                     // skewers come from inside the counter, not through it
    vec2 uv = vHome.xy / vHome.w * 0.5 + 0.5;
    if (uPool > 1.5 && vAlong > uFill) discard;                        // a drizzle is drawn from one end to the other
    if (uPool > 0.5 && uPool < 1.5 && uFill < 1.0) {                                  // gravy spreads from where it lands to the rim
      vec2 d = (vLocal.xy - uLow.xy) / uExtent.xy * 2.0 - 1.0;
      if (length(d) + (noise(vLocal.xy * (7.0 / max(uExtent.x, uExtent.y))) - 0.5) * 0.36 > uFill * 1.62) discard;
    }
    vec3 photo = texture(tFull, uv).rgb;
    vec3 result = photo;
    if (uPhoto < 1.0) {
      vec3 p = clamp((vLocal - uLow) / uExtent, 0.0, 1.0);
      vec3 n = normalize(vLean) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 w = pow(abs(n), vec3(5.0));
      w /= w.x + w.y + w.z;
      vec3 colour = vec3(0.0), lean = vec3(0.0);
      if (uPlain.a > 0.5) { colour = uPlain.rgb; lean = n; }
      else {
        if (n.x >= 0.0) side(0, vec2(p.y, p.z), w.x, vec3(0, 1, 0), vec3(0, 0, 1), vec3(1, 0, 0), colour, lean);
        else side(1, vec2(1.0 - p.y, p.z), w.x, vec3(0, -1, 0), vec3(0, 0, 1), vec3(-1, 0, 0), colour, lean);
        if (n.y >= 0.0) side(2, vec2(1.0 - p.x, p.z), w.y, vec3(-1, 0, 0), vec3(0, 0, 1), vec3(0, 1, 0), colour, lean);
        else side(3, vec2(p.x, p.z), w.y, vec3(1, 0, 0), vec3(0, 0, 1), vec3(0, -1, 0), colour, lean);
        if (n.z >= 0.0) side(4, vec2(p.x, p.y), w.z, vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1), colour, lean);
        else side(5, vec2(1.0 - p.x, p.y), w.z, vec3(-1, 0, 0), vec3(0, 1, 0), vec3(0, 0, -1), colour, lean);
      }
      vec3 world = normalize(mat3(modelMatrix) * mix(n, normalize(lean), 0.92));
      if (uGrain > 0.5) {                                              // rice: a bed of grains under the loose ones
        vec2 g = vLocal.xy * 4.6;
        float grain = noise(g * vec2(1.0, 2.6)) * 0.6 + noise(g.yx * vec2(2.4, 0.9) + 7.3) * 0.4;
        colour *= 0.58 + 0.62 * smoothstep(0.28, 0.66, grain);
      }
      float spread = max(colour.r, max(colour.g, colour.b)) - min(colour.r, min(colour.g, colour.b));
      float foil = uFoil * smoothstep(0.10, 0.03, spread) * smoothstep(0.35, 0.6, colour.g);
      float shade = shadowAt(vWorld + world * 0.16, scatter(gl_FragCoord.xy));
      float key = 1.0 - 0.92 * shade;
      vec3 light = vec3(0.0);
      if (foil < 1.0) light = lit(vWorld, world, colour, uRough, uWet * (1.0 - uThin), uMilk, key, uThin);
      if (foil > 0.0) {
        vec2 f = vLocal.xy * 0.95 + vLocal.z * vec2(0.6, 0.85);
        vec3 crease = vec3(noise(f * 1.3) + 0.5 * noise(f * 3.7 + 4.0), noise(f * 1.4 + 9.0) + 0.5 * noise(f * 3.4 + 2.0), noise(f * 1.2 + 17.0) + 0.5 * noise(f * 3.9 + 6.0)) - 0.75;
        light = mix(light, mirrored(vWorld, normalize(world + mat3(modelMatrix) * crease * 1.15), 0.35 + 0.65 * key), foil);
      }
      vec3 shown = film(light * mix(0.02, 1.0, uLight));
      result = mix(shown, photo, uPhoto);
    }
    result *= mix(vec3(0.055, 0.045, 0.05), vec3(1.0), mix(1.0, uLight, uPhoto));
    result += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 120.0;
    gl_FragColor = vec4(result, 1.0);
  }
`;

export const SET_VERTEX = /* glsl */ `
  uniform mat4 uHome;
  varying vec4 vHome;
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vHome = uHome * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Plate, table and counter: the empty studio picture, darkened by what is falling, until the finished one takes over.
export const SET_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tEmpty, tFull;
  uniform float uReveal, uLight, uPulse, uTime;
  varying vec4 vHome;
  varying vec3 vWorld;
  ${NOISE}
  ${SHADOW}
  void main() {
    vec2 uv = vHome.xy / vHome.w * 0.5 + 0.5;
    vec3 color = texture2D(tFull, uv).rgb;
    if (uReveal < 1.0) {
      vec3 bare = texture2D(tEmpty, uv).rgb;
      float shade = shadowAt(vWorld, scatter(gl_FragCoord.xy));
      bare *= mix(vec3(1.0), vec3(0.36, 0.34, 0.37), shade);
      color = mix(bare, color, uReveal);
    }
    color *= mix(vec3(0.055, 0.045, 0.05), vec3(1.0), uLight) * uPulse;
    color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 120.0;   // fine grain, hides banding in the darks
    gl_FragColor = vec4(color, 1.0);
  }
`;

// Gravy in the air: a rope of sauce that thins, wavers and catches the light.
export const STREAM_VERTEX = /* glsl */ `
  uniform float uTime, uHead, uTail, uTop, uFloor, uThick;
  uniform vec2 uAt;
  varying vec3 vWorld, vLean;
  varying float vKeep;
  void main() {
    float down = position.z;                                           // 0 at the ladle, 1 at the dish
    float z = mix(uTop, uFloor, down);
    float above = z - uFloor;
    float curl = exp(-above * 0.55) * 0.28;                            // it coils a little where it lands
    vec2 swing = vec2(sin(z * 0.16 + uTime * 7.0) * 0.10 + sin(z * 0.43 - uTime * 11.0) * 0.05);
    swing += curl * vec2(cos(uTime * 13.0 + z), sin(uTime * 13.0 + z));
    float thick = mix(1.10, 0.46, smoothstep(0.0, 0.70, down));
    thick *= 1.0 + 0.13 * sin(z * 0.9 + uTime * 16.0) + 0.09 * sin(z * 2.3 + uTime * 23.0) + 0.05 * sin(z * 5.1 + uTime * 31.0);
    thick *= sqrt(clamp((uHead - down) * 16.0, 0.0, 1.0)) * smoothstep(0.0, 0.34, down - uTail + step(uTail, 0.0));
    thick = thick * uThick + 0.55 * exp(-above * 3.2) * uThick;
    vec2 ring = vec2(position.x, position.y);
    vec3 world = vec3(uAt + ring * thick + swing * uThick, z);
    vWorld = world;
    vLean = normalize(vec3(ring, 0.12 * cos(z * 0.9 + uTime * 16.0)));
    vKeep = step(down, uHead) * step(uTail, down);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;
export const STREAM_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uSauce;
  uniform float uTime;
  varying vec3 vWorld, vLean;
  varying float vKeep;
  ${NOISE}
  ${TONE}
  ${LIGHTS}
  void main() {
    if (vKeep < 0.5) discard;
    float streak = noise(vec2(atan(vLean.y, vLean.x) * 2.2, vWorld.z * 0.35 + uTime * 9.0));
    vec3 n = normalize(vLean + vec3(streak - 0.5, 0.5 - streak, 0.0) * 0.35);
    vec3 light = lit(vWorld, n, uSauce * (0.72 + 0.5 * streak), 0.20, 1.0, 0.15, 1.0, 0.0);
    gl_FragColor = vec4(film(light), 1.0);
  }
`;

// Rice: hundreds of loose grains poured from one spot, landing on a heap that grows under them.
export const GRAIN_VERTEX = /* glsl */ `
  attribute vec3 spot;                                                 // where this grain comes to rest
  attribute vec4 lie;                                                  // how it lies there
  attribute vec4 chance;                                               // random numbers: when, where from, spin
  uniform mat4 uHome;
  uniform float uClock, uSpan;
  uniform vec3 uFoot, uGrow;
  varying vec3 vWorld, vLean;
  varying vec4 vHome;
  vec3 turned(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void main() {
    float since = uClock - chance.x * uSpan;
    float s = clamp(since / 0.34, 0.0, 1.0);
    vec3 lying = turned(position, lie);
    vec3 lean = turned(normal, lie);
    float spin = (1.0 - s) * (chance.w - 0.5) * 22.0;
    vec4 roll = vec4(normalize(vec3(chance.y - 0.5, chance.z - 0.5, 0.2)) * sin(spin), cos(spin));
    vec3 home = uFoot + (spot - uFoot) * uGrow;
    vec3 source = vec3(uFoot.xy + (chance.yz - 0.5) * vec2(5.0, 3.0), uFoot.z + 27.0);
    vec3 world = vec3(mix(source.xy, home.xy, s), mix(source.z, home.z, s * s)) + turned(lying, roll);
    vWorld = world;
    vLean = turned(lean, roll);
    vHome = uHome * vec4(spot + lying, 1.0);
    gl_Position = since < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;
export const GRAIN_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tFull;
  uniform float uPhoto, uTime;
  varying vec3 vWorld, vLean;
  varying vec4 vHome;
  ${NOISE}
  ${SHADOW}
  ${TONE}
  ${LIGHTS}
  void main() {
    vec3 n = normalize(vLean);
    float shade = shadowAt(vWorld + n * 0.16, scatter(gl_FragCoord.xy));
    vec3 result = film(lit(vWorld, n, vec3(0.78, 0.75, 0.68), 0.5, 0.2, 0.25, 1.0 - 0.92 * shade, 0.35));
    result = mix(result, texture(tFull, vHome.xy / vHome.w * 0.5 + 0.5).rgb, uPhoto);
    result += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 120.0;
    gl_FragColor = vec4(result, 1.0);
  }
`;

export const STEAM_VERTEX = /* glsl */ `
  uniform vec3 uAt; uniform vec2 uSize;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 view = viewMatrix * vec4(uAt, 1.0);
    view.xy += vec2(position.x, position.y + 0.5) * uSize;
    gl_Position = projectionMatrix * view;
  }
`;
export const STEAM_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uTime, uAmount, uSeed;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 p = vUv;
    float t = uTime * 0.16;
    p.x += (fbm(vec2(p.y * 1.7 - t * 1.6, uSeed)) - 0.5) * 0.55 * p.y;
    vec2 warp = vec2(fbm(p * vec2(2.6, 1.7) + vec2(uSeed, -t * 2.2)), fbm(p * vec2(2.2, 1.5) + vec2(uSeed + 5.2, -t * 1.8)));
    float smoke = fbm(p * vec2(3.0, 1.5) + warp * 1.5 + vec2(0.0, -t * 3.0));
    float body = smoothstep(0.42, 0.86, smoke);
    float side = exp(-pow((p.x - 0.5) / (0.15 + 0.17 * p.y), 2.0));
    float height = smoothstep(0.0, 0.16, p.y) * (1.0 - smoothstep(0.38, 0.98, p.y));
    gl_FragColor = vec4(vec3(0.90, 0.87, 0.82), body * side * height * 0.42 * uAmount);
  }
`;

export const EMBER_VERTEX = /* glsl */ `
  attribute vec4 seed;
  uniform vec3 uAt; uniform vec2 uSpread; uniform float uRise, uTime, uPixel, uDot;
  varying float vGlow;
  void main() {
    float life = fract(seed.x + uTime * (0.07 + 0.09 * seed.y));
    vec3 p = uAt + vec3((seed.z - 0.5) * 2.0 * uSpread.x, (seed.w - 0.5) * 2.0 * uSpread.y, life * uRise * (0.5 + seed.y));
    p.x += sin(uTime * (0.7 + seed.w) + seed.z * 20.0) * life * uRise * 0.10;
    vGlow = pow(sin(life * 3.14159), 0.7) * (0.6 + 0.4 * sin(uTime * 9.0 * seed.y + seed.x * 40.0));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_PointSize = uDot * uPixel * (0.8 + 1.8 * seed.w) * (1.0 - 0.5 * life);
  }
`;
export const EMBER_FRAGMENT = /* glsl */ `
  precision mediump float;
  uniform float uAmount;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(mix(vec3(1.0, 0.30, 0.05), vec3(1.0, 0.78, 0.42), a), a * vGlow * uAmount);
  }
`;

// A photographed dish: the whole photograph, its edges melting into the dark page. Around it lies a faint glow
// of its own colours, so there is no line where the picture ends.
export const PHOTO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const PHOTO_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tPhoto, tTiny;
  uniform vec4 uPlace;                                                 // middle and half size of the photograph, in pixels
  uniform vec2 uScreen;
  uniform float uLight, uTime, uFade, uZoom, uSharp;
  varying vec2 vUv;
  ${NOISE}
  float roundBox(vec2 p, vec2 half_, float r) {
    vec2 q = abs(p) - half_ + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    vec3 ink = vec3(0.0275, 0.0196, 0.0235);
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uScreen;
    vec2 p = px - uPlace.xy;
    vec2 uv = p / uZoom / uPlace.zw * 0.5 + 0.5;
    vec2 at = vec2(uv.x, 1.0 - uv.y);
    float edge = roundBox(p, uPlace.zw, min(uPlace.z, uPlace.w) * 0.34);
    float inside = smoothstep(0.0, 1.0, clamp(-edge / uFade, 0.0, 1.0));
    vec3 photo = vec3(0.0);
    if (uSharp < 1.0) {                                                // a soft version until the full picture is here
      vec2 dot_ = 1.15 / vec2(textureSize(tTiny, 0));
      for (int i = -2; i <= 2; i++) {
        for (int k = -2; k <= 2; k++) photo += texture2D(tTiny, clamp(at + vec2(i, k) * dot_ * 0.6, 0.02, 0.98)).rgb * exp(-float(i * i + k * k) * 0.45);
      }
      photo /= 6.79;
    }
    if (uSharp > 0.0) photo = mix(photo, texture2D(tPhoto, clamp(at, 0.001, 0.999)).rgb, uSharp);
    vec3 haze = textureLod(tTiny, clamp(at, 0.06, 0.94), 3.0).rgb;
    float reach = exp(-max(edge + uFade * 0.6, 0.0) / (uFade * 1.5));
    vec3 color = mix(ink + haze * haze * 0.17 * reach, photo, inside);
    float wave = clamp(uLight * 1.7 - 0.7 * length(p / uPlace.zw) * 0.7, 0.0, 1.0);       // the light opens from the middle
    color = mix(ink, color, smoothstep(0.0, 1.0, wave));
    color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 160.0 * (1.0 - inside);
    gl_FragColor = vec4(color, 1.0);
  }
`;
