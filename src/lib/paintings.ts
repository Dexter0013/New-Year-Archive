// Procedural GLSL paintings inspired by kaigan-main/js/scenes.js (GLSL 100 compatible).
// Each scene outputs two packed textures baked once at startup:
//   mode 0 (Color map C): rgb = pigment color, a = packed presence & highlight glow
//   mode 1 (Flow map  G): rg  = encoded 2D flow tangent, b = normalized depth (0..1), a = stroke scale (0..1)

export const BAKE_VERTEX = /* glsl */ `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export const BAKE_FRAGMENT = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform int uScene;
uniform int uMode; // 0 = color/alpha/glow, 1 = flow/depth/size
uniform float uAsp;
uniform float uOver;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

struct PaintSample {
  vec3 c;
  float a;
  float g;
  vec2 f;
  float d;
  float s;
};

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = m * p + 7.3;
    a *= 0.5;
  }
  return s / 0.9375;
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float ss(float a, float b, float x) {
  return smoothstep(a, b, x);
}

// Map real camera distance (3.0..22.0) into normalized depth 0..1
float dep(float d) {
  return clamp(log(max(d, 0.5) / 3.0) / log(22.0 / 3.0), 0.0, 1.0);
}

/* -------------------------------------------------------------------------
 * 0 — Edge AI (#22d3ee cyan): Microcontroller Core
 * Concentric glowing silicon rings, radial bus traces, pulsing edge nodes.
 * ------------------------------------------------------------------------- */
PaintSample paintEdgeAI(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  vec2 ctr = vec2(0.14, 0.04);
  vec2 q = p - ctr;
  float r = length(q);
  float ang = atan(q.y, q.x);
  vec2 rad = q / max(r, 0.001);
  vec2 tang = vec2(-rad.y, rad.x);

  float n = fbm(p * 2.2 + 3.0);
  float fine = fbm(p * 8.0 - 1.5);

  // Dark slate-obsidian silicon substrate
  vec3 c = mix(vec3(0.018, 0.036, 0.062), vec3(0.035, 0.11, 0.16), ss(1.4, 0.15, r) * (0.65 + 0.35 * n));
  o.f = normalize(tang + rad * 0.18 * (n - 0.5));
  o.d = dep(14.5 + 3.0 * n);
  o.s = 0.85;

  // Etched radial bus traces
  float spokes = abs(fract(ang / TAU * 18.0 + 0.5) - 0.5);
  float traceMask = ss(0.055, 0.012, spokes) * ss(0.24, 0.34, r) * ss(1.75, 0.55, r);
  float dash = ss(0.32, 0.58, noise(vec2(r * 10.0, floor(ang / TAU * 18.0) * 3.1)));
  c = mix(c, vec3(0.07, 0.42, 0.54), traceMask * dash * 0.85);
  if (traceMask * dash > 0.25) {
    o.f = rad;
    o.d = dep(10.5);
    o.s = 0.32;
    o.g = max(o.g, traceMask * dash * 0.25);
  }

  // Concentric silicon pulse rings
  float ringBand = 0.5 + 0.5 * sin(r * 22.0 - n * 2.6);
  float ringMask = ss(0.72, 0.96, ringBand) * ss(0.18, 0.28, r) * ss(1.55, 0.45, r);
  vec3 cyanCol = mix(vec3(0.04, 0.56, 0.72), vec3(0.18, 0.90, 0.98), fine);
  // Subtle copper/amber micro-trace accents for painterly depth
  float copperSel = step(0.82, noise(vec2(floor(r * 3.5) * 4.7, ang * 2.2)));
  vec3 ringCol = mix(cyanCol, vec3(0.92, 0.58, 0.20), copperSel * 0.75);
  c = mix(c, ringCol, ringMask * 0.92);
  if (ringMask > 0.22) {
    o.f = tang;
    o.d = dep(mix(9.0, 5.2, ss(0.2, 1.3, r)));
    o.s = mix(0.26, 0.48, n);
    o.g = max(o.g, ringMask * 0.55);
  }

  // Inner processor die halo
  float coreGlow = exp(-r * r * 14.0);
  c = mix(c, vec3(0.16, 0.86, 0.96), coreGlow * 0.78);
  c = mix(c, vec3(0.95, 0.98, 1.0), exp(-r * r * 55.0) * 0.9);
  if (r < 0.28) {
    o.f = normalize(tang + rad * 0.35);
    o.d = dep(mix(5.2, 7.6, r / 0.28));
    o.s = 0.28;
    o.g = max(o.g, coreGlow * 0.9);
  }

  // Pulsing outer edge nodes
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float a = hash11(fi * 17.3 + 1.0) * TAU;
    float nr = 0.42 + hash11(fi * 9.7 + 4.0) * 0.72;
    vec2 np = ctr + vec2(cos(a) * 1.15, sin(a) * 0.88) * nr;
    float nd = length(p - np);
    float halo = exp(-nd * nd * 68.0);
    if (halo > 0.06) {
      vec3 nodeCol = i == 2 || i == 6 ? vec3(0.98, 0.72, 0.28) : vec3(0.32, 0.96, 1.0);
      c = mix(c, nodeCol, halo * 0.95);
      o.g = max(o.g, halo * 0.85);
      if (nd < 0.11) {
        o.f = normalize(vec2(-(p.y - np.y), p.x - np.x) + vec2(0.001));
        o.d = dep(4.4 + fi * 0.3);
        o.s = 0.22;
      }
    }
  }

  o.c = c;
  return o;
}

/* -------------------------------------------------------------------------
 * 1 — WebGL (#f59e0b amber): Sculpted Energy Wave
 * Sweeping amber-gold wave crest curling through indigo depth (Kaigan wave flow).
 * ------------------------------------------------------------------------- */
PaintSample paintWebGL(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  float n = fbm(p * vec2(1.8, 3.6) + 2.1);
  float n2 = fbm(p * 6.5 - 3.4);

  // Deep indigo sky/void backdrop with warm amber horizon bloom
  vec3 c = mix(vec3(0.028, 0.036, 0.095), vec3(0.09, 0.08, 0.18), ss(-0.5, 0.9, p.y + n * 0.3));
  vec2 sun = vec2(0.55, 0.28);
  float sd = length(p - sun);
  c += vec3(0.65, 0.34, 0.08) * exp(-sd * sd * 3.4) * 0.65;
  o.f = normalize(vec2(1.0, (n - 0.5) * 0.55));
  o.d = dep(18.5 + 2.5 * n);
  o.s = 0.92;

  // Background horizon ribbon
  float bgWave = -0.36 + 0.16 * sin(p.x * 2.4 + 0.8) + 0.06 * (n - 0.5);
  float eBg = bgWave - p.y;
  if (eBg > 0.0) {
    float band = 0.5 + 0.5 * sin(eBg * 24.0 + n * 5.0);
    c = mix(vec3(0.05, 0.08, 0.22), vec3(0.28, 0.22, 0.42), band * 0.7);
    c = mix(c, vec3(0.96, 0.68, 0.24), ss(0.10, 0.0, eBg) * 0.72);
    o.f = normalize(vec2(1.0, 0.38 * cos(p.x * 2.4 + 0.8)));
    o.d = dep(12.5);
    o.s = 0.56;
  }

  // Primary curling wave ribbon (Kaigan polar spiral construction)
  vec2 ctr = vec2(0.08, 0.02);
  vec2 w = p - ctr;
  float r = length(w);
  float th = atan(w.y, -w.x);
  float u = (th + 1.15) / 3.65;
  if (u > 0.0 && u < 1.0) {
    float thick = mix(0.88, 0.04, pow(u, 1.32));
    float ri = 0.44 - 0.08 * u;
    float cl = fbm(vec2(th * 6.5, r * 4.8));
    float claw = abs(fract(th * 5.0 + cl * 0.8) - 0.5) * 2.0;
    float foamIn = ss(0.32, 0.95, u);
    float inner = ri - foamIn * 0.14 * pow(claw, 2.0) * (0.6 + cl);
    float outer = ri + thick * 0.95 + foamIn * 0.08 * claw * cl;
    float x = (r - inner) / max(outer - inner, 0.001);

    if (x > 0.0 && x < 1.0) {
      float stripe = 0.5 + 0.5 * sin(x * mix(26.0, 8.0, u) + cl * 2.4 + th * 1.1);
      vec3 body = mix(vec3(0.06, 0.11, 0.30), vec3(0.88, 0.42, 0.07), ss(0.18, 0.78, stripe));
      body = mix(body, vec3(0.98, 0.74, 0.22), ss(0.68, 0.98, stripe) * (0.6 + 0.4 * x));
      body *= mix(0.68, 1.18, x);

      float foam = max(ss(0.78, 0.94, x + (cl - 0.5) * 0.45) * ss(0.15, 0.45, u), foamIn * ss(0.55, 0.22, x + (cl - 0.5) * 0.55));
      foam = max(foam, ss(0.74, 0.92, u));
      if (foam > 0.45) {
        body = mix(vec3(1.0, 0.93, 0.76), vec3(0.98, 0.68, 0.20), ss(0.45, 0.8, n2));
        o.g = max(o.g, 0.55);
      }

      vec2 tg = normalize(vec2(w.y, -w.x));
      o.f = foam > 0.45 ? rot2((cl - 0.5) * 2.1 - 0.4) * tg : tg;
      o.d = dep(mix(9.2, 4.0, ss(0.0, 0.95, u)));
      o.s = foam > 0.45 ? 0.28 : 0.52;
      c = body;
    }
  }

  // Luminous amber spray droplets around crest
  float sp = noise(p * 26.0 + 4.0);
  if (sp > 0.78 && length((p - vec2(0.38, 0.26)) * vec2(0.85, 1.0)) < 0.56 && o.d > 0.6) {
    c = mix(vec3(1.0, 0.90, 0.62), vec3(0.98, 0.62, 0.14), n2);
    o.d = dep(4.6 + 4.0 * hash12(p * 12.0));
    o.s = 0.22;
    o.f = normalize(vec2(1.0, -0.55));
    o.g = 0.75;
  }

  // Foreground crest wave sweeping from right
  float fdx = (p.x - 0.92) * 1.7;
  float fBell = exp(-fdx * fdx);
  float fg = -0.66 + 0.30 * fBell + 0.08 * sin(p.x * 3.8);
  float eFg = fg - p.y;
  if (eFg > 0.0) {
    float q = 0.5 + 0.5 * sin(eFg * 26.0 + n * 4.5);
    c = mix(vec3(0.04, 0.06, 0.18), vec3(0.68, 0.32, 0.08), ss(0.25, 0.85, q));
    c = mix(c, vec3(1.0, 0.84, 0.46), ss(0.11, 0.01, eFg));
    o.f = normalize(vec2(1.0, -1.0 * (p.x - 0.92) * fBell + 0.2 * cos(p.x * 3.8)));
    o.d = dep(4.1);
    o.s = ss(0.12, 0.02, eFg) > 0.5 ? 0.30 : 0.58;
  }

  o.c = c;
  return o;
}

/* -------------------------------------------------------------------------
 * 2 — AI/ML (#a855f7 violet): Neural Vortex
 * Stream-function potential field (psi) curving around luminous attention nodes.
 * ------------------------------------------------------------------------- */
vec4 nodeInfo(int i) {
  if (i == 0) return vec4(-1.12, 0.52, 0.14, 1.0);
  if (i == 1) return vec4(-0.62, 0.18, 0.11, 2.0);
  if (i == 2) return vec4(-0.28, 0.68, 0.13, 3.0);
  if (i == 3) return vec4(0.22, 0.42, 0.16, 4.0);
  if (i == 4) return vec4(0.76, 0.62, 0.12, 5.0);
  if (i == 5) return vec4(1.08, 0.14, 0.11, 6.0);
  return vec4(-0.84, -0.22, 0.10, 7.0);
}

float neuralPsi(vec2 p) {
  float s = p.y * 0.95 + 0.12 * sin(p.x * 2.1 + 0.5) + 0.06 * sin(p.x * 4.5 + p.y * 2.8);
  vec2 a = p - vec2(-0.08, 0.30);
  vec2 b = p - vec2(0.55, 0.18);
  s += 0.68 * exp(-dot(a, a) * 6.5) - 0.52 * exp(-dot(b, b) * 9.5);
  for (int i = 0; i < 7; i++) {
    vec4 nd = nodeInfo(i);
    vec2 q = p - nd.xy;
    s += nd.z * 3.1 * exp(-dot(q, q) / (nd.z * nd.z * 2.6));
  }
  return s;
}

PaintSample paintAIML(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  float E = 0.008;
  float s = neuralPsi(p);
  vec2 grad = vec2(neuralPsi(p + vec2(E, 0.0)) - s, neuralPsi(p + vec2(0.0, E)) - s) / E;
  vec2 f = normalize(vec2(grad.y, -grad.x) + vec2(0.0001));

  float n = fbm(p * 3.0 + f * 0.35);
  float band = 0.5 + 0.5 * sin(s * 42.0 + n * 4.8);
  float k = noise(vec2(s * 26.0, dot(p, f) * 2.0));

  vec3 c = mix(vec3(0.035, 0.024, 0.11), vec3(0.28, 0.11, 0.54), band);
  c = mix(c, vec3(0.68, 0.34, 0.96), ss(0.66, 0.95, k) * 0.85);
  c = mix(c, vec3(0.22, 0.58, 0.92), ss(0.76, 0.98, band) * 0.42);
  o.d = dep(14.5 + 3.0 * n);
  o.s = 0.68;

  // Attention node halos & concentric neural rings
  for (int i = 0; i < 7; i++) {
    vec4 nd = nodeInfo(i);
    float r = length(p - nd.xy);
    float z = nd.z * 0.72;
    float ring = 0.5 + 0.5 * sin(r / z * 5.2 + nd.w);
    float gl = exp(-r * r / (z * z * 3.2));
    vec3 ringCol = mix(vec3(0.68, 0.36, 0.98), vec3(0.98, 0.84, 0.44), ring * 0.65);
    c = mix(c, ringCol, ss(0.08, 0.44, gl) * mix(0.45, 1.0, ring));
    if (r < z * 0.42) {
      c = vec3(1.0, 0.94, 0.84);
      o.g = 1.0;
      o.s = 0.28;
    } else {
      o.g = max(o.g, gl * 0.55);
    }
    o.d = mix(o.d, dep(8.5), ss(0.1, 0.6, gl));
  }

  // Rolling deep-indigo lower ridges grounding the composition
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float h = -0.34 - fi * 0.16 + 0.11 * sin(p.x * (2.2 + fi * 0.8) + 2.0 + fi * 1.9);
    float e = h - p.y;
    if (e > 0.0) {
      float q = 0.5 + 0.5 * sin(e * 40.0 + fbm(p * 4.0) * 5.0);
      c = mix(vec3(0.028, 0.022, 0.085), vec3(0.20, 0.09, 0.38), q);
      c = mix(c, vec3(0.76, 0.52, 0.98), ss(0.032, 0.0, e) * 0.65);
      f = normalize(vec2(1.0, 0.25 * cos(p.x * (2.2 + fi * 0.8) + 2.0 + fi * 1.9)));
      o.d = dep(9.5 - fi * 2.2);
      o.s = 0.54;
      o.g = 0.0;
    }
  }

  o.c = c;
  o.f = f;
  return o;
}

/* -------------------------------------------------------------------------
 * 3 — Systems (#10b981 emerald): Monolith Mist
 * Layered vertical architectural bus columns emerging from emerald-slate fog.
 * ------------------------------------------------------------------------- */
PaintSample paintSystems(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  float mist = fbm(vec2(p.x * 1.3 + 1.5, p.y * 2.8 + 4.0));
  float mist2 = fbm(vec2(p.x * 3.5, p.y * 1.2 + 2.0));

  // Cool slate-emerald fog background with horizontal strokes
  vec3 c = mix(vec3(0.022, 0.052, 0.056), vec3(0.09, 0.22, 0.19), ss(-0.85, 0.85, -p.y + mist * 0.45));
  c = mix(c, vec3(0.20, 0.52, 0.42), ss(0.45, 0.85, mist) * 0.38);
  o.f = normalize(vec2(1.0, 0.06 * (mist - 0.5)));
  o.d = dep(19.0);
  o.s = 0.92;

  // Back-to-front vertical bus columns / monolith towers
  for (int i = 0; i < 15; i++) {
    float fi = float(i);
    float near = pow(fi / 14.0, 1.35);
    float cx = (hash11(fi * 31.7 + 2.0) - 0.5) * 3.0;
    float halfW = mix(0.045, 0.135, near) * (0.72 + 0.58 * hash11(fi * 19.3 + 5.0));
    float topY = mix(0.18, 0.95, hash11(fi * 13.1 + 9.0)) - (1.0 - near) * 0.25;
    float dx = p.x - cx;

    if (abs(dx) < halfW && p.y < topY) {
      float sideShade = ss(-halfW, halfW, dx);
      float busLines = step(0.62, noise(vec2(p.y * 42.0, fi * 7.0 + floor(dx / halfW * 3.0))));
      float edgeGlow = ss(halfW * 0.65, halfW, abs(dx));

      vec3 farCol = vec3(0.08, 0.24, 0.20);
      vec3 nearCol = vec3(0.025, 0.075, 0.068);
      vec3 body = mix(farCol, nearCol, near) * mix(0.75, 1.25, sideShade);

      // Emerald & amber signal registers inside each monolith
      vec3 sigCol = mod(fi, 4.0) < 0.5 ? vec3(0.95, 0.72, 0.26) : vec3(0.12, 0.86, 0.58);
      body = mix(body, sigCol, busLines * mix(0.28, 0.72, near));
      body = mix(body, vec3(0.22, 0.94, 0.68), edgeGlow * (0.28 + 0.35 * near));

      // Ground fog fade
      float fogFade = ss(-0.98, 0.18, p.y) * (1.0 - 0.45 * (1.0 - near));
      c = mix(c, body, clamp(0.45 + 0.55 * fogFade, 0.0, 1.0));

      o.f = normalize(vec2(0.03 * sign(dx + 0.001), 1.0));
      o.d = dep(mix(14.5, 3.8, near));
      o.s = mix(0.46, 0.28, busLines * near);
      o.g = max(o.g, busLines * mix(0.15, 0.75, near));
    }
  }

  // Sweeping foreground mist ribbon
  float lowFog = ss(-0.25, -0.95, p.y + (mist2 - 0.5) * 0.32);
  c = mix(c, vec3(0.10, 0.36, 0.29), lowFog * 0.42);
  if (lowFog > 0.55) {
    o.f = vec2(1.0, 0.03);
    o.d = dep(4.2);
    o.s = 0.78;
  }

  o.c = c;
  return o;
}

/* -------------------------------------------------------------------------
 * 4 — Web (#38bdf8 sky): Horizon Currents
 * Atmospheric sky-to-water reflections inspired by Kaigan's Impression Sunrise.
 * ------------------------------------------------------------------------- */
PaintSample paintWeb(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  float hz = 0.08;
  vec2 sun = vec2(0.22, 0.40);
  float n = fbm(p * vec2(2.2, 4.0) + 1.2);
  float m = fbm(p * 6.5 - 2.0);

  if (p.y > hz) {
    float t = (p.y - hz) / 1.1;
    vec3 c = mix(vec3(0.14, 0.38, 0.62), vec3(0.05, 0.14, 0.32), ss(0.0, 0.52, t + (n - 0.5) * 0.35));
    c = mix(c, vec3(0.028, 0.06, 0.16), ss(0.42, 0.96, t + (n - 0.5) * 0.35));

    float sd = length(p - sun);
    // Warm dawn aura blended softly into sky blue
    c = mix(c, vec3(0.36, 0.78, 0.98), exp(-sd * sd * 3.8) * 0.72);
    c = mix(c, vec3(0.98, 0.76, 0.52), exp(-sd * sd * 8.5) * 0.78);
    c = mix(c, vec3(0.56, 0.80, 0.96), ss(0.56, 0.80, n) * 0.42);

    o.f = normalize(vec2(1.0, (n - 0.5) * 0.48 + 0.08));
    o.d = dep(19.0 + 2.5 * n);
    o.s = 0.86;

    // Distant soft skyline silhouette along horizon
    float far = hz + 0.09 * fbm(vec2(p.x * 5.0, 2.0)) + 0.045 * step(0.62, noise(vec2(p.x * 22.0, 1.0)));
    if (p.y < far) {
      c = mix(vec3(0.08, 0.18, 0.34), vec3(0.18, 0.42, 0.62), m);
      o.d = dep(15.5);
      o.s = 0.34;
      o.f = vec2(0.08, 1.0);
    }

    // Luminous sun disc
    if (sd < 0.115) {
      c = mix(vec3(0.88, 0.96, 1.0), vec3(1.0, 0.80, 0.48), m * 0.65);
      o.g = 0.92;
      o.d = dep(17.5);
      o.s = 0.36;
      o.f = rot2(1.57) * normalize(p - sun + vec2(0.001));
    }
    o.c = c;
  } else {
    float dd = 1.25 / (hz - p.y + 0.045);
    float d = clamp(dd, 3.0, 21.0);
    float lg = log(max(dd, 1.0)) * 12.0;
    float w = noise(vec2(p.x * dd * 0.72, lg));
    float w2 = noise(vec2(p.x * dd * 1.6 + 4.0, lg * 2.0));

    vec3 c = mix(vec3(0.032, 0.11, 0.24), vec3(0.14, 0.48, 0.74), w);
    c = mix(c, vec3(0.28, 0.72, 0.96), ss(0.55, 0.86, w2) * 0.68);
    c = mix(c, vec3(0.62, 0.86, 0.98), ss(-0.28, 0.08, p.y) * 0.32);

    // Broken shimmering reflection path beneath the sun
    float pDist = (p.x - sun.x + (w2 - 0.5) * 0.12) / (0.055 + 0.17 * (hz - p.y));
    float path = exp(-pDist * pDist);
    if (path * ss(0.36, 0.74, w2 * 0.72 + w * 0.36) > 0.32) {
      c = mix(vec3(0.45, 0.86, 1.0), vec3(1.0, 0.86, 0.58), w2);
      o.g = 0.65;
    }

    o.c = c;
    o.f = normalize(vec2(1.0, (w - 0.5) * 0.22));
    o.d = dep(d);
    o.s = mix(0.84, 0.28, ss(5.0, 18.0, d));
  }

  return o;
}

/* -------------------------------------------------------------------------
 * 5 — New Year Finale (#fbbf24 champagne gold): Starbursts & Reflections
 * Three blooming golden/rose/sky firework bursts radiating painted spark strokes
 * above a shimmering midnight water horizon.
 * ------------------------------------------------------------------------- */
PaintSample paintNewYear(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  float hz = -0.34;
  float n = fbm(p * 2.1 + 4.3);
  float fine = fbm(p * 7.5 - 1.2);

  // Deep midnight-velvet sky with subtle indigo-gold warmth
  vec3 c = mix(vec3(0.024, 0.022, 0.068), vec3(0.055, 0.036, 0.11), ss(hz, 0.95, p.y + n * 0.2));
  c += vec3(0.28, 0.16, 0.06) * exp(-((p.y - hz) * (p.y - hz)) * 8.0) * (0.6 + 0.4 * n);
  o.f = normalize(vec2(1.0, (n - 0.5) * 0.32));
  o.d = dep(18.5 + 2.5 * n);
  o.s = 0.88;

  // Ambient floating lantern sparks / distant stars
  float starField = noise(p * 28.0 + 3.0);
  if (p.y > hz && starField > 0.83) {
    float tw = ss(0.83, 0.95, starField);
    c = mix(c, vec3(1.0, 0.90, 0.66), tw * 0.9);
    o.g = max(o.g, tw * 0.85);
    o.d = dep(16.0);
    o.s = 0.18;
  }

  // Three blooming firework bursts with outward radial flow tangents
  for (int i = 0; i < 3; i++) {
    vec2 ctr = i == 0 ? vec2(0.02, 0.28) : (i == 1 ? vec2(-0.88, 0.16) : vec2(0.86, 0.22));
    float maxR = i == 0 ? 0.78 : (i == 1 ? 0.56 : 0.60);
    vec3 burstCol = i == 0
      ? vec3(1.0, 0.78, 0.26)  // champagne gold
      : (i == 1 ? vec3(0.98, 0.48, 0.54) : vec3(0.42, 0.82, 1.0)); // rose gold / ice sky

    vec2 q = p - ctr;
    float r = length(q);
    float ang = atan(q.y, q.x);
    vec2 rad = q / max(r, 0.001);

    float rn = r / maxR;
    if (rn < 1.15) {
      float rayCount = i == 0 ? 28.0 : 20.0;
      float rayWave = 0.5 + 0.5 * cos(ang * rayCount + float(i) * 1.7 + n * 1.4);
      float streak = ss(0.52, 0.96, rayWave) * ss(0.04, 0.18, rn) * ss(1.12, 0.25, rn);
      float dash = ss(0.28, 0.72, noise(vec2(rn * 9.0, floor(ang / TAU * rayCount + 0.5) * 2.3)));

      // Soft golden halo bloom around burst core
      float bloom = exp(-rn * rn * 3.8);
      c += burstCol * bloom * (i == 0 ? 0.55 : 0.38);

      // Painted spark trails radiating outward
      float spark = streak * (0.45 + 0.55 * dash);
      if (spark > 0.14) {
        vec3 tipCol = mix(burstCol, vec3(1.0, 0.96, 0.84), ss(0.0, 0.45, 1.0 - rn) * 0.7 + fine * 0.25);
        c = mix(c, tipCol, clamp(spark * 1.25, 0.0, 1.0));
        o.f = normalize(rad + vec2(0.0, -0.18 * rn)); // gentle gravity droop on spark tips
        o.d = dep(mix(6.8, 4.2, rn) + float(i) * 0.6);
        o.s = mix(0.22, 0.42, 1.0 - rn);
        o.g = max(o.g, spark * 0.95);
      }

      // Bright white-gold core
      float core = exp(-rn * rn * 38.0);
      if (core > 0.1) {
        c = mix(c, vec3(1.0, 0.97, 0.88), core);
        o.g = max(o.g, core);
        o.d = dep(5.0 + float(i) * 0.5);
        o.s = 0.20;
      }
    }
  }

  // Shimmering midnight water reflecting the golden bursts below hz
  if (p.y <= hz) {
    float depthT = clamp((hz - p.y) / 0.85, 0.0, 1.0);
    float rip = noise(vec2(p.x * 12.0, log(max(hz - p.y + 0.06, 0.05)) * 11.0));
    float rip2 = noise(vec2(p.x * 22.0 + 3.0, (hz - p.y) * 28.0));
    vec3 water = mix(vec3(0.032, 0.030, 0.088), vec3(0.015, 0.018, 0.052), depthT);
    float goldRefl = exp(-(p.x * p.x) * 3.8) * ss(0.38, 0.78, rip * 0.7 + rip2 * 0.4);
    float roseRefl = exp(-((p.x + 0.88) * (p.x + 0.88)) * 5.2) * ss(0.45, 0.82, rip2);
    float skyRefl = exp(-((p.x - 0.86) * (p.x - 0.86)) * 5.2) * ss(0.45, 0.82, rip);

    water = mix(water, vec3(1.0, 0.78, 0.30), goldRefl * (0.85 - 0.35 * depthT));
    water = mix(water, vec3(0.98, 0.48, 0.56), roseRefl * 0.65);
    water = mix(water, vec3(0.42, 0.82, 1.0), skyRefl * 0.65);

    c = water;
    o.f = normalize(vec2(1.0, (rip - 0.5) * 0.16));
    o.d = dep(mix(12.0, 3.6, depthT));
    o.s = mix(0.36, 0.74, depthT);
    o.g = max(o.g, (goldRefl + roseRefl + skyRefl) * 0.45);
  }

  o.c = c;
  return o;
}

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(max(uAsp, 0.01), 1.0) * uOver;
  // Keep full composition framed consistently on narrow/portrait viewports (Kaigan trick)
  p *= max(1.0, 0.92 / max(uAsp, 0.25));
  PaintSample o;

  if (uScene == 0) {
    o = paintEdgeAI(p);
  } else if (uScene == 1) {
    o = paintWebGL(p);
  } else if (uScene == 2) {
    o = paintAIML(p);
  } else if (uScene == 3) {
    o = paintSystems(p);
  } else if (uScene == 4) {
    o = paintWeb(p);
  } else {
    o = paintNewYear(p);
  }

  if (uMode == 0) {
    float packedA = clamp(o.a, 0.0, 1.0) * 0.5 + (o.a > 0.02 ? clamp(o.g, 0.0, 1.0) * 0.5 : 0.0);
    gl_FragColor = vec4(clamp(o.c, 0.0, 1.0), packedA);
  } else {
    vec2 f = normalize(o.f + vec2(0.00001));
    gl_FragColor = vec4(f * 0.5 + 0.5, clamp(o.d, 0.0, 1.0), clamp(o.s, 0.0, 1.0));
  }
}
`;
