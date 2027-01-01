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
  float d = b - a;
  if (abs(d) < 0.00001) return step(a, x);
  float t = clamp((x - a) / d, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// Map real camera distance (3.0..22.0) into normalized depth 0..1
float dep(float d) {
  return clamp(log(max(d, 0.5) / 3.0) / log(22.0 / 3.0), 0.0, 1.0);
}

/* -------------------------------------------------------------------------
 * 0 — Edge AI (#22d3ee cyan): Luminous City & Swirling Sky
 * Kaigan-inspired painterly cityscape combining the swirling streamfunction
 * sky of swirl with bold nocturnal skyline silhouettes and water reflections.
 * ------------------------------------------------------------------------- */
float cityPsi(vec2 p) {
  float s = p.y * 1.05 + 0.09 * sin(p.x * 2.2 + 0.5) + 0.05 * sin(p.x * 4.5 + p.y * 2.8);
  vec2 a = p - vec2(-0.14, 0.54);
  vec2 b = p - vec2(0.62, 0.42);
  s += 0.58 * exp(-dot(a, a) * 6.5) - 0.42 * exp(-dot(b, b) * 9.5);
  vec2 orb = p - vec2(0.22, 0.48);
  s += 0.72 * exp(-dot(orb, orb) * 9.0);
  return s;
}

PaintSample paintEdgeAI(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  float hz = -0.10;
  vec2 orb = vec2(0.22, 0.48);
  vec3 accent = vec3(0.133, 0.827, 0.933);   // #22d3ee
  vec3 cyanIce = vec3(0.68, 0.96, 1.0);
  vec3 amber = vec3(1.0, 0.76, 0.34);
  vec3 violet = vec3(0.56, 0.30, 0.84);

  float n = fbm(p * vec2(2.0, 3.6) + 1.2);
  float m = fbm(p * 6.2 - 0.8);

  if (p.y > hz) {
    // 1. Swirling Kaigan streamfunction sky (deep midnight -> teal -> #22d3ee ribbons)
    float E = 0.008;
    float s = cityPsi(p);
    vec2 g = vec2(cityPsi(p + vec2(E, 0.0)) - s, cityPsi(p + vec2(0.0, E)) - s) / E;
    vec2 f = normalize(vec2(g.y, -g.x) + vec2(0.0001));

    float sn = fbm(p * 2.8 + f * 0.35);
    float band = 0.5 + 0.5 * sin(s * 38.0 + sn * 4.5);
    float streak = noise(vec2(s * 24.0, dot(p, f) * 1.8));
    float t = clamp((p.y - hz) / 1.10, 0.0, 1.0);

    vec3 c = mix(vec3(0.035, 0.24, 0.36), vec3(0.022, 0.062, 0.165), ss(0.0, 0.82, t + (n - 0.5) * 0.25));
    c = mix(c, mix(vec3(0.07, 0.44, 0.58), accent, 0.54), band * ss(0.05, 0.95, 1.0 - t * 0.35) * 0.74);
    c = mix(c, cyanIce, ss(0.72, 0.96, streak) * 0.58 * ss(0.0, 0.38, band));
    c = mix(c, violet * 0.75, ss(0.58, 0.92, m) * ss(0.28, 0.88, t) * 0.32);

    // Luminous cyan-white mist blooming upward from the skyline base
    float hzMist = exp(-((p.y - hz) * (p.y - hz)) * 20.0);
    c = mix(c, mix(accent * 0.92, cyanIce, 0.38), hzMist * 0.58);

    // Radiant swirling celestial orb above the city (Kaigan focal point)
    float od = length(p - orb);
    float ring = 0.5 + 0.5 * sin(od * 40.0);
    float orbGlow = exp(-od * od * 9.5);
    c = mix(c, mix(accent, cyanIce, ring), ss(0.48, 0.08, od) * mix(0.45, 0.95, ring));
    o.g = max(o.g, orbGlow * 0.62);
    if (od < 0.118) {
      c = mix(vec3(0.72, 0.98, 1.0), vec3(1.0, 0.96, 0.82), ss(0.118, 0.025, od) * 0.55);
      o.g = 0.98;
      f = normalize(vec2(-(p.y - orb.y), p.x - orb.x) + vec2(0.0001));
    }

    // Floating warm sky sparks / stars following the swirl
    float star = step(0.955, hash12(floor(p * 26.0))) * ss(hz + 0.18, 0.68, p.y) * step(0.18, od);
    c = mix(c, amber, star * 0.85);
    o.g = max(o.g, star * 0.72);

    o.c = c;
    o.f = f;
    o.d = dep(19.0 + 2.5 * sn);
    o.s = od < 0.13 ? 0.36 : 0.78;

    // 2. Far misty city layer — soft atmospheric ridges & spires
    float farIdx = floor((p.x + 2.4) * 4.2);
    float farH = hz + 0.09 + 0.24 * hash12(vec2(farIdx, 3.7)) + 0.10 * step(0.72, hash12(vec2(farIdx, 8.1)));
    if (p.y < farH) {
      float ft = ss(hz, farH, p.y);
      vec3 farCol = mix(vec3(0.055, 0.23, 0.34), vec3(0.08, 0.34, 0.46), ft * 0.7 + m * 0.3);
      o.c = farCol;
      o.f = vec2(0.06, 1.0);
      o.d = dep(16.2);
      o.s = 0.42;
      o.g = 0.0;
    }

    // 3. Bold foreground city skyline (13 crisp towers + heroic central spire)
    for (int i = 0; i < 13; i++) {
      float fi = float(i);
      float a = hash12(vec2(fi, 11.4));
      float b = hash12(vec2(fi, 23.9));
      float tx = -1.32 + fi * 0.22 + (a - 0.5) * 0.07;
      float tw = 0.055 + 0.048 * b;
      float th = 0.13 + 0.25 * a;

      bool isSpire = (i == 5);
      if (isSpire) {
        tx = -0.14;
        tw = 0.062;
        th = 0.54;
      }

      float dx = p.x - tx;
      float ty = p.y - hz;
      float roof = isSpire ? (th - abs(dx) * 4.2) : th;
      if (isSpire && abs(dx) < 0.011 && ty < th + 0.18 && ty > 0.0) {
        o.c = accent * 0.95;
        o.g = 0.84;
        o.d = dep(11.4);
        o.s = 0.14;
        o.f = vec2(0.0, 1.0);
      } else if (abs(dx) < tw && ty > 0.0 && ty < roof) {
        float sideShade = ss(-tw, tw, dx);
        vec3 bCol = mix(vec3(0.018, 0.052, 0.105), vec3(0.055, 0.185, 0.275), sideShade * 0.85);
        float faceSign = orb.x > tx ? 1.0 : -1.0;
        float rim = ss(tw - 0.018, tw, dx * faceSign);
        bCol = mix(bCol, accent * 1.15, rim * 0.72);
        bCol = mix(bCol, mix(vec3(0.08, 0.34, 0.44), accent * 0.65, 0.3), ss(0.09, 0.0, ty) * 0.52);

        o.c = bCol;
        o.f = vec2(0.04, 1.0);
        o.d = dep(isSpire ? 11.2 : mix(13.8, 11.6, b));
        o.s = 0.24;
        o.g = rim * 0.38;

        // Bold, painterly lit window dabs
        vec2 wc = vec2(dx * 36.0, ty * 26.0);
        vec2 wi = floor(wc);
        vec2 wf = fract(wc);
        float wSeed = hash12(wi + fi * 7.3);
        if (wSeed > 0.74 && ty > 0.04 && ty < th - 0.045 && abs(dx) < tw - 0.010 && wf.x > 0.22 && wf.x < 0.78 && wf.y > 0.28 && wf.y < 0.72) {
          bool isWarm = wSeed > 0.89;
          o.c = isWarm ? amber : cyanIce;
          o.g = isWarm ? 0.92 : 0.78;
          o.s = 0.15;
        }
      }
    }
  } else {
    // 4. Shimmering perspective water reflecting the swirling sky orb & city lights
    float dd = 1.25 / (hz - p.y + 0.05);
    float d = clamp(dd, 2.8, 24.0);
    float lg = log(max(dd, 1.0)) * 12.5;
    float w = noise(vec2(p.x * dd * 0.72, lg));
    float w2 = noise(vec2(p.x * dd * 1.65 + 3.7, lg * 2.0));

    vec3 c = mix(vec3(0.018, 0.062, 0.135), vec3(0.065, 0.255, 0.365), w);
    c = mix(c, accent * 0.78, ss(0.54, 0.88, w2) * 0.68);
    c = mix(c, violet * 0.48, ss(0.62, 0.92, noise(vec2(p.x * dd * 0.52, lg * 0.65) + 7.1)) * 0.45);
    c = mix(c, mix(vec3(0.16, 0.58, 0.68), cyanIce, 0.35), ss(-0.34, hz, p.y) * 0.52);

    float gVal = 0.0;
    float strokeS = mix(0.88, 0.28, ss(5.0, 18.0, d));

    float pathOff = (p.x - orb.x + (w2 - 0.5) * 0.11) / (0.06 + 0.18 * (hz - p.y));
    float orbPath = exp(-(pathOff * pathOff));
    if (orbPath * ss(0.36, 0.74, w2 * 0.72 + w * 0.38) > 0.32) {
      c = mix(accent, cyanIce, w2);
      gVal = 0.76;
      strokeS = mix(0.68, 0.28, ss(5.0, 18.0, d));
    }

    float cityCol = hash12(vec2(floor((p.x + 1.5) * 5.2), 19.3));
    float reflMask = ss(0.58, 0.84, w2) * ss(0.55, 0.0, hz - p.y);
    if (cityCol > 0.68 && reflMask > 0.35) {
      vec3 rc = cityCol > 0.84 ? amber : accent * 1.1;
      c = mix(c, rc, reflMask * 0.78);
      gVal = max(gVal, reflMask * 0.62);
    }

    o.c = c;
    o.f = normalize(vec2(1.0, (w - 0.5) * 0.26));
    o.d = dep(d);
    o.s = strokeS;
    o.g = gVal;
  }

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
  float th = r > 0.0001 ? atan(w.y, -w.x) : 0.0;
  float u = (th + 1.15) / 3.65;
  if (u > 0.0 && u < 1.0) {
    float thick = mix(0.88, 0.04, pow(max(u, 0.0001), 1.32));
    float ri = 0.44 - 0.08 * u;
    float cl = fbm(vec2(th * 6.5, r * 4.8));
    float claw = abs(fract(th * 5.0 + cl * 0.8) - 0.5) * 2.0;
    float foamIn = ss(0.32, 0.95, u);
    float inner = ri - foamIn * 0.14 * (claw * claw) * (0.6 + cl);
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

  // Hero computer in the middle framed by the curling amber wave
  vec2 cc = p - vec2(0.0, 0.04);
  // Warm amber backlight halo anchoring the monitor into the wave
  float backHalo = exp(-dot(cc * vec2(0.95, 1.25), cc * vec2(0.95, 1.25)) * 4.6);
  c += vec3(0.96, 0.62, 0.12) * backHalo * 0.28;

  // Rounded monitor bezel SDF
  vec2 mbD = abs(cc - vec2(0.0, 0.05)) - vec2(0.39, 0.26);
  float bezel = length(max(mbD, 0.0)) + min(max(mbD.x, mbD.y), 0.0) - 0.042;
  // Tapered stand neck & rounded base foot
  vec2 stP = cc - vec2(0.0, -0.30);
  float standNeck = max(abs(stP.x) - mix(0.052, 0.085, ss(0.06, -0.07, stP.y)), abs(stP.y) - 0.075);
  vec2 footD = abs(cc - vec2(0.0, -0.375)) - vec2(0.18, 0.022);
  float standFoot = length(max(footD, 0.0)) + min(max(footD.x, footD.y), 0.0) - 0.016;
  // Angled glowing keyboard deck sitting below the monitor
  float kbY = cc.y + 0.485;
  float kbHalfW = mix(0.28, 0.40, ss(0.055, -0.055, kbY));
  float kbMask = max(abs(cc.x) - kbHalfW, abs(kbY) - 0.055);

  // Draw stand & keyboard base
  if (standNeck < 0.0 || standFoot < 0.0) {
    float edge = ss(-0.02, 0.0, min(standNeck, standFoot));
    c = mix(vec3(0.05, 0.065, 0.15), vec3(0.98, 0.72, 0.24), edge * 0.75);
    o.f = standFoot < standNeck ? vec2(1.0, 0.0) : vec2(0.04, 1.0);
    o.d = dep(3.95);
    o.s = 0.22;
    o.g = max(o.g, edge * 0.35);
  }
  if (kbMask < 0.0) {
    vec3 kbCol = mix(vec3(0.032, 0.045, 0.115), vec3(0.10, 0.12, 0.24), ss(-0.055, 0.055, kbY));
    float keyGrid = step(0.26, fract(cc.x * 16.0)) * step(0.34, fract(kbY * 28.0));
    float rimKb = ss(0.018, 0.0, -kbMask);
    kbCol = mix(kbCol, vec3(0.98, 0.68, 0.18), keyGrid * 0.48 * ss(0.38, 0.05, abs(cc.x)));
    kbCol = mix(kbCol, vec3(1.0, 0.80, 0.32), rimKb * 0.72);
    c = kbCol;
    o.f = vec2(1.0, 0.0);
    o.d = dep(3.65);
    o.s = 0.20;
    o.g = max(o.g, keyGrid * 0.32 + rimKb * 0.45);
  }

  // Draw monitor housing & glowing WebGL canvas screen
  if (bezel < 0.0) {
    vec2 scP = cc - vec2(0.0, 0.05);
    vec2 scD = abs(scP) - vec2(0.335, 0.208);
    float screen = length(max(scD, 0.0)) + min(max(scD.x, scD.y), 0.0) - 0.022;
    if (screen < 0.0) {
      // Luminous deep-indigo to warm-amber screen backdrop
      float sn = fbm(scP * 4.5 + 1.1);
      vec3 scr = mix(vec3(0.035, 0.055, 0.175), vec3(0.14, 0.12, 0.30), ss(-0.22, 0.22, scP.y));
      float scrGlow = exp(-dot(scP, scP) * 14.0);
      scr = mix(scr, vec3(0.96, 0.56, 0.12), scrGlow * 0.82);

      // Bold painterly glowing WebGL ring/sphere vortex inside the screen
      float sr = length(scP);
      float sRing = exp(-((sr - 0.115) * (sr - 0.115)) * 1200.0);
      float sRing2 = exp(-((sr - 0.072) * (sr - 0.072)) * 1900.0);
      float core = exp(-sr * sr * 95.0);
      scr = mix(scr, vec3(1.0, 0.86, 0.44), clamp(sRing + sRing2 * 0.75, 0.0, 1.0) * 0.95);
      scr = mix(scr, vec3(1.0, 0.98, 0.86), core * 0.92);

      // Bold abstract UI/code dabs framing the left edge of the screen
      float row = floor((scP.y + 0.18) * 18.0);
      float rowOn = step(0.45, fract((scP.y + 0.18) * 18.0));
      float barW = 0.045 + 0.075 * hash12(vec2(row, 6.4));
      if (scP.x > -0.295 && scP.x < -0.295 + barW && abs(scP.y) < 0.145) {
        scr = mix(scr, vec3(1.0, 0.78, 0.34), rowOn * 0.85);
      }

      // Soft diagonal glass sheen across screen
      scr += vec3(1.0, 0.92, 0.74) * ss(0.18, 0.0, abs(scP.x * 0.7 + scP.y - 0.09)) * 0.10 * sn;

      c = scr;
      o.f = sr < 0.16 ? normalize(vec2(-scP.y, scP.x) + vec2(0.001)) : vec2(1.0, 0.0);
      o.d = dep(3.82);
      o.s = sr < 0.15 ? 0.18 : 0.28;
      o.g = max(o.g, clamp(scrGlow * 0.55 + sRing * 0.95 + core * 0.92, 0.0, 1.0));
    } else {
      // Dark metallic bezel catching bold amber-gold rim light
      float rim = ss(-0.032, 0.0, bezel);
      float topSheen = ss(-0.1, 0.3, scP.y);
      c = mix(vec3(0.032, 0.042, 0.115), vec3(0.11, 0.12, 0.22), topSheen * 0.7);
      c = mix(c, vec3(1.0, 0.72, 0.22), rim * 0.85);
      o.f = abs(scP.x) / 0.39 > abs(scP.y) / 0.26 ? vec2(0.04, 1.0) : vec2(1.0, 0.04);
      o.d = dep(3.75);
      o.s = 0.22;
      o.g = max(o.g, rim * 0.52);
    }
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

  // Hero painterly robot rising in front of the violet neural vortex
  vec2 rc = p - vec2(0.0, -0.08);
  vec3 violetAcc = vec3(0.66, 0.33, 0.97); // #a855f7
  vec3 goldHi = vec3(1.0, 0.88, 0.52);

  // Soft violet aura behind robot head/core
  float rHalo = exp(-dot(rc - vec2(0.0, 0.14), rc - vec2(0.0, 0.14)) * 5.2);
  c += violetAcc * rHalo * 0.28;

  // Rounded helmet, visor ears, antenna, neck, shoulders & torso SDF
  vec2 hdD = abs(rc - vec2(0.0, 0.22)) - vec2(0.18, 0.125);
  float rHead = length(max(hdD, 0.0)) + min(max(hdD.x, hdD.y), 0.0) - 0.085;
  float rEarL = length((rc - vec2(-0.275, 0.22)) * vec2(1.4, 0.9)) - 0.068;
  float rEarR = length((rc - vec2(0.275, 0.22)) * vec2(1.4, 0.9)) - 0.068;
  vec2 antD = abs(rc - vec2(0.0, 0.48)) - vec2(0.014, 0.065);
  float rAnt = length(max(antD, 0.0)) + min(max(antD.x, antD.y), 0.0);
  float rAntTip = length(rc - vec2(0.0, 0.575)) - 0.042;
  vec2 nkD = abs(rc - vec2(0.0, -0.015)) - vec2(0.065, 0.06);
  float rNeck = length(max(nkD, 0.0)) + min(max(nkD.x, nkD.y), 0.0);
  vec2 trD = abs(rc - vec2(0.0, -0.26)) - vec2(0.24, 0.18);
  float rTorso = length(max(trD, 0.0)) + min(max(trD.x, trD.y), 0.0) - 0.068;
  float rShL = length(rc - vec2(-0.295, -0.145)) - 0.105;
  float rShR = length(rc - vec2(0.295, -0.145)) - 0.105;

  float rBody = min(min(min(rHead, rNeck), rTorso), min(min(rEarL, rEarR), min(rShL, rShR)));

  if (rAnt < 0.0) {
    c = mix(vec3(0.09, 0.06, 0.22), violetAcc * 1.1, ss(-0.014, 0.0, rAnt));
    f = vec2(0.0, 1.0);
    o.d = dep(3.95);
    o.s = 0.18;
  }
  if (rAntTip < 0.0) {
    c = mix(violetAcc * 1.1, goldHi, ss(0.042, 0.010, rAntTip));
    f = normalize(vec2(-rc.y + 0.575, rc.x) + vec2(0.001));
    o.d = dep(3.75);
    o.s = 0.20;
    o.g = 0.96;
  }

  if (rBody < 0.0) {
    float rim = ss(-0.042, 0.0, rBody);
    float topLit = ss(-0.36, 0.42, rc.y);
    float sideLit = ss(-0.34, 0.34, rc.x);
    vec3 rCol = mix(vec3(0.048, 0.036, 0.135), vec3(0.20, 0.12, 0.42), topLit * 0.62 + sideLit * 0.25);
    // Crisp violet-lavender outer rim glow catching the vortex
    rCol = mix(rCol, mix(violetAcc * 1.15, vec3(0.88, 0.72, 1.0), 0.35), rim * 0.85);
    // Subtle cyan sky reflection on the right cheek/shoulder
    rCol += vec3(0.24, 0.64, 0.96) * ss(0.05, 0.36, rc.x) * rim * 0.38;

    float gOut = rim * 0.48;
    float sOut = 0.26;
    vec2 fOut = normalize(vec2(rc.y - 0.10, -rc.x) + vec2(0.001));

    // Visor glass & twin glowing eyes on the head
    vec2 vsD = abs(rc - vec2(0.0, 0.215)) - vec2(0.148, 0.056);
    float visor = length(max(vsD, 0.0)) + min(max(vsD.x, vsD.y), 0.0) - 0.038;
    if (visor < 0.0) {
      rCol = mix(vec3(0.018, 0.014, 0.055), vec3(0.08, 0.04, 0.18), ss(-0.06, 0.06, rc.y - 0.215));
      float eL = length(rc - vec2(-0.082, 0.22));
      float eR = length(rc - vec2(0.082, 0.22));
      float eyes = exp(-eL * eL * 820.0) + exp(-eR * eR * 820.0);
      vec3 eyeCol = mix(vec3(0.76, 0.46, 1.0), goldHi, clamp(eyes * 0.78, 0.0, 1.0));
      rCol = mix(rCol, eyeCol, clamp(eyes, 0.0, 1.0));
      rCol = mix(rCol, vec3(1.0, 0.98, 0.90), exp(-eL * eL * 2400.0) + exp(-eR * eR * 2400.0));
      gOut = max(gOut, clamp(eyes, 0.0, 1.0));
      sOut = 0.18;
      fOut = vec2(1.0, 0.0);
    }

    // Glowing AI core ring & center spark on the chest
    float coreR = length(rc - vec2(0.0, -0.21));
    float cRing = exp(-((coreR - 0.072) * (coreR - 0.072)) * 1600.0);
    float cDot = exp(-coreR * coreR * 650.0);
    if (coreR < 0.13) {
      rCol = mix(rCol, violetAcc * 1.15, clamp(cRing, 0.0, 1.0) * 0.95);
      rCol = mix(rCol, goldHi, clamp(cDot, 0.0, 1.0) * 0.95);
      gOut = max(gOut, clamp(cRing * 0.92 + cDot * 0.95, 0.0, 1.0));
      sOut = 0.20;
      fOut = normalize(vec2(-(rc.y + 0.21), rc.x) + vec2(0.001));
    }

    c = rCol;
    f = fOut;
    o.d = dep(3.75);
    o.s = sOut;
    o.g = max(o.g, gOut);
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
    float near = pow(max(fi / 14.0, 0.0001), 1.35);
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

  // Hero floating folder in the middle over the horizon & water
  vec2 fc = p - vec2(0.0, -0.02);
  vec3 skyAcc = vec3(0.22, 0.74, 0.97); // #38bdf8
  // Soft atmospheric glow anchoring the folder into the horizon
  float fHalo = exp(-dot(fc * vec2(0.95, 1.25), fc * vec2(0.95, 1.25)) * 4.8);
  o.c += skyAcc * fHalo * 0.24;

  // Backplate + top-left rounded tab
  vec2 bkD = abs(fc - vec2(0.0, 0.02)) - vec2(0.35, 0.225);
  float backBody = length(max(bkD, 0.0)) + min(max(bkD.x, bkD.y), 0.0) - 0.04;
  vec2 tbD = abs(fc - vec2(-0.18, 0.265)) - vec2(0.145, 0.055);
  float backTab = length(max(tbD, 0.0)) + min(max(tbD.x, tbD.y), 0.0) - 0.032;
  float folderBack = min(backBody, backTab);

  // Two peeking document sheets nestled inside the folder
  vec2 sh1D = abs(fc - vec2(0.02, 0.14)) - vec2(0.275, 0.155);
  float sheet1 = length(max(sh1D, 0.0)) + min(max(sh1D.x, sh1D.y), 0.0) - 0.018;
  vec2 sh2q = fc - vec2(-0.03, 0.17);
  vec2 sh2r = vec2(sh2q.x * 0.985 + sh2q.y * 0.17, -sh2q.x * 0.17 + sh2q.y * 0.985);
  vec2 sh2D = abs(sh2r) - vec2(0.255, 0.14);
  float sheet2 = length(max(sh2D, 0.0)) + min(max(sh2D.x, sh2D.y), 0.0) - 0.018;

  // Slightly wider front flap shifted slightly down so sheets & tab peek out
  vec2 flP = fc - vec2(0.0, -0.04);
  vec2 flD = abs(flP) - vec2(0.365, 0.195);
  float frontFlap = length(max(flD, 0.0)) + min(max(flD.x, flD.y), 0.0) - 0.042;

  if (folderBack < 0.0) {
    vec3 bc = mix(vec3(0.045, 0.18, 0.36), vec3(0.14, 0.48, 0.78), ss(-0.22, 0.30, fc.y));
    float bRim = ss(-0.024, 0.0, folderBack);
    bc = mix(bc, skyAcc * 1.12, bRim * 0.65);
    o.c = bc;
    o.f = vec2(1.0, 0.03);
    o.d = dep(4.05);
    o.s = 0.24;
    o.g = max(o.g, bRim * 0.35);
  }

  if (sheet2 < 0.0) {
    o.c = mix(vec3(0.68, 0.86, 0.96), vec3(0.92, 0.97, 1.0), ss(-0.10, 0.25, sh2r.y));
    o.f = normalize(vec2(0.985, -0.17));
    o.d = dep(3.96);
    o.s = 0.22;
    o.g = max(o.g, 0.22);
  }

  if (sheet1 < 0.0) {
    vec3 sc = mix(vec3(0.84, 0.91, 0.96), vec3(1.0, 0.98, 0.92), ss(-0.08, 0.28, fc.y));
    float lineMark = step(0.45, fract(fc.y * 28.0)) * step(abs(fc.x), 0.19) * step(0.15, fc.y);
    sc = mix(sc, vec3(0.32, 0.66, 0.88), lineMark * 0.35);
    o.c = sc;
    o.f = vec2(1.0, 0.0);
    o.d = dep(3.90);
    o.s = 0.20;
    o.g = max(o.g, 0.32);
  }

  if (frontFlap < 0.0) {
    float shade = ss(-0.23, 0.20, flP.y);
    vec3 fcCol = mix(vec3(0.055, 0.24, 0.46), mix(vec3(0.18, 0.62, 0.90), skyAcc * 1.05, 0.45), shade);
    // Top-lip highlight & subtle sun-facing warm golden edge catchlight
    float topLip = ss(0.045, 0.0, abs(flP.y - 0.195));
    float fRim = ss(-0.028, 0.0, frontFlap);
    float sunEdge = ss(0.10, 0.38, flP.x) * fRim;
    fcCol = mix(fcCol, vec3(0.76, 0.95, 1.0), topLip * 0.72);
    fcCol = mix(fcCol, skyAcc * 1.15, fRim * 0.65);
    fcCol = mix(fcCol, vec3(1.0, 0.86, 0.56), sunEdge * 0.68);
    // Subtle diagonal glass/paper sheen across flap
    fcCol += vec3(0.72, 0.94, 1.0) * ss(0.14, 0.0, abs(flP.x * 0.65 + flP.y - 0.04)) * 0.14;

    o.c = fcCol;
    o.f = vec2(1.0, 0.04);
    o.d = dep(3.75);
    o.s = 0.24;
    o.g = max(o.g, clamp(topLip * 0.65 + fRim * 0.45 + sunEdge * 0.45, 0.0, 1.0));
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

  // Three soft ambient firework halos aligned above & beside the centered New Year 2027 card
  for (int i = 0; i < 3; i++) {
    vec2 ctr = i == 0 ? vec2(0.0, 0.56) : (i == 1 ? vec2(-1.02, 0.28) : vec2(1.00, 0.34));
    float maxR = i == 0 ? 0.78 : (i == 1 ? 0.64 : 0.66);
    vec3 burstCol = i == 0
      ? vec3(1.0, 0.78, 0.26)  // champagne gold
      : (i == 1 ? vec3(0.98, 0.48, 0.54) : vec3(0.42, 0.82, 1.0)); // rose gold / ice sky

    vec2 q = p - ctr;
    float r = length(q);
    float ang = r > 0.0001 ? atan(q.y, q.x) : 0.0;
    vec2 rad = q / max(r, 0.001);

    float rn = r / maxR;
    if (rn < 1.15) {
      float rayCount = i == 0 ? 28.0 : 20.0;
      float rayWave = 0.5 + 0.5 * cos(ang * rayCount + float(i) * 1.7 + n * 1.4);
      float streak = ss(0.52, 0.96, rayWave) * ss(0.04, 0.18, rn) * ss(1.12, 0.25, rn);
      float dash = ss(0.28, 0.72, noise(vec2(rn * 9.0, floor(ang / TAU * rayCount + 0.5) * 2.3)));

      // Soft golden halo bloom around burst core (live animated sparks burst in strokeShaders)
      float bloom = exp(-rn * rn * 3.8);
      c += burstCol * bloom * (i == 0 ? 0.42 : 0.28);

      // Subtle trailing ember rays so the sky stays atmospheric between live bursts
      float spark = streak * (0.35 + 0.65 * dash);
      if (spark > 0.18) {
        vec3 tipCol = mix(burstCol, vec3(1.0, 0.94, 0.80), ss(0.0, 0.45, 1.0 - rn) * 0.55 + fine * 0.2);
        c = mix(c, tipCol, clamp(spark * 0.42, 0.0, 1.0));
        o.f = normalize(rad + vec2(0.0, -0.18 * rn));
        o.d = dep(mix(9.5, 6.2, rn) + float(i) * 0.6);
        o.s = mix(0.24, 0.44, 1.0 - rn);
        o.g = max(o.g, spark * 0.45);
      }

      // Soft warm core ember
      float core = exp(-rn * rn * 28.0);
      if (core > 0.12) {
        c = mix(c, burstCol * 1.1, core * 0.55);
        o.g = max(o.g, core * 0.48);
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

/* -------------------------------------------------------------------------
 * 6 — Home Hero (#14f1d9 electric turquoise): Neon Canyon Alley
 * Kaigan-style procedural interpretation of the front-page reference image:
 * towering dark teal buildings lined with glowing vertical neon signboards,
 * luminous turquoise sky beams down the vanishing canyon, wet reflective street
 * with converging lane lines & headlight streaks, and a lone hooded walker.
 * ------------------------------------------------------------------------- */
PaintSample paintHome(vec2 p) {
  PaintSample o;
  o.a = 1.0;
  o.g = 0.0;

  vec2 vp = vec2(0.0, -0.14); // central vanishing point
  vec2 d = p - vp;
  float n = fbm(p * vec2(2.2, 3.0) + 1.7);
  float n2 = fbm(p * 6.0 - 2.3);

  vec3 abyss = vec3(0.012, 0.048, 0.062);
  vec3 wallMid = vec3(0.032, 0.145, 0.168);
  vec3 turq = vec3(0.078, 0.945, 0.851);     // #14f1d9
  vec3 iceMint = vec3(0.76, 1.0, 0.96);
  vec3 creamSign = vec3(1.0, 0.94, 0.76);

  // 1. Luminous misty turquoise canyon core plunging straight down center
  float canyonW = abs(p.x) / max(0.32 + 0.55 * ss(-0.18, 0.95, p.y), 0.25);
  float coreGlow = exp(-(p.x * p.x) * 4.8) * ss(-0.62, 0.18, p.y);
  float horizonMist = exp(-((p.y + 0.12) * (p.y + 0.12)) * 12.0) * exp(-(p.x * p.x) * 2.2);

  vec3 c = mix(abyss, vec3(0.035, 0.34, 0.36), coreGlow * 0.95);
  c = mix(c, turq * 0.96, exp(-(p.x * p.x) * 14.0) * ss(-0.26, 0.82, p.y) * (0.65 + 0.35 * n));
  c = mix(c, iceMint, horizonMist * 0.92);

  // Iconic vertical turquoise light streaks dropping down the canyon gap
  float vStreak1 = exp(-((p.x - 0.065) * (p.x - 0.065)) * 1800.0) * ss(-0.20, 0.88, p.y);
  float vStreak2 = exp(-((p.x + 0.045) * (p.x + 0.045)) * 1100.0) * ss(-0.16, 0.92, p.y);
  float vStreak3 = exp(-((p.x - 0.16) * (p.x - 0.16)) * 2400.0) * ss(-0.12, 0.80, p.y);
  float vStreaks = clamp(vStreak1 * 0.95 + vStreak2 * 0.65 + vStreak3 * 0.55, 0.0, 1.0);
  c = mix(c, iceMint, vStreaks * 0.88);

  o.f = vec2(0.03, 1.0);
  o.d = dep(18.5 + 2.0 * n);
  o.s = 0.72;
  o.g = max(o.g, clamp(horizonMist * 0.85 + vStreaks * 0.92, 0.0, 1.0));

  // 2. Wet asphalt street with sharp perspective lane lines & headlight reflections
  if (p.y < -0.14) {
    float rt = clamp((-0.14 - p.y) / 1.02, 0.0, 1.0);
    float roadHalf = 0.12 + rt * 1.45;
    if (abs(p.x) < roadHalf) {
      float rx = p.x / max(roadHalf, 0.05);
      float wetRip = noise(vec2(rx * 18.0, log(max(rt + 0.06, 0.05)) * 12.0));
      vec3 road = mix(vec3(0.04, 0.24, 0.28), abyss * 0.85, ss(0.0, 0.85, rt));
      // Central misty turquoise reflection pooling toward the walker
      float centerRefl = exp(-(rx * rx) * 4.5) * (0.68 - 0.35 * rt) * (0.65 + 0.45 * wetRip);
      road = mix(road, turq * 0.95, centerRefl);
      road = mix(road, iceMint, exp(-(rx * rx) * 16.0) * ss(0.32, 0.0, rt) * 0.75);

      // Converging glowing cyan-white lane lines
      float laneL = exp(-((rx + 0.30) * (rx + 0.30)) * 900.0);
      float laneR = exp(-((rx - 0.30) * (rx - 0.30)) * 900.0);
      float laneFarR = exp(-((rx - 0.62) * (rx - 0.62)) * 280.0) * ss(0.18, 0.65, rt);
      float lanes = clamp(laneL + laneR + laneFarR * 0.85, 0.0, 1.0);
      road = mix(road, iceMint, lanes * 0.94);

      // Soft neon side-curb reflections from flanking buildings
      float edgeGlow = ss(0.55, 0.98, abs(rx)) * ss(0.35, 0.82, wetRip);
      road = mix(road, mix(turq, creamSign, 0.35), edgeGlow * 0.42);

      // Left oncoming vehicle headlights + soft dark car silhouette
      vec2 carL = vec2(-0.56, -0.34);
      float carBody = max(abs(p.x - carL.x) - 0.14, abs(p.y - carL.y) - 0.075);
      if (carBody < 0.0) {
        road = mix(road, vec3(0.015, 0.05, 0.06), 0.78);
      }
      float hl1 = exp(-dot(p - vec2(-0.62, -0.36), p - vec2(-0.62, -0.36)) * 260.0);
      float hl2 = exp(-dot(p - vec2(-0.46, -0.35), p - vec2(-0.46, -0.35)) * 280.0);
      float hl3 = exp(-dot(p - vec2(0.28, -0.26), p - vec2(0.28, -0.26)) * 520.0);
      float headlights = clamp(hl1 + hl2 + hl3 * 0.75, 0.0, 1.0);
      road = mix(road, iceMint, headlights * 0.92);

      c = road;
      o.f = normalize(vec2(rx * 0.65, -1.0));
      o.d = dep(mix(13.5, 3.6, rt));
      o.s = lanes > 0.25 ? 0.22 : mix(0.42, 0.62, rt);
      o.g = max(o.g, clamp(lanes * 0.88 + headlights * 0.95 + centerRefl * 0.55, 0.0, 1.0));
    }
  }

  // 3. Towering dark flanking cyberpunk canyon walls with vertical neon signs
  float leftWallX = -0.24 - 0.30 * ss(-0.14, -0.95, p.y) - 0.22 * ss(-0.14, 0.95, p.y) + 0.04 * n;
  float rightWallX = 0.24 + 0.30 * ss(-0.14, -0.95, p.y) + 0.22 * ss(-0.14, 0.95, p.y) - 0.04 * n;
  bool onLeft = p.x < leftWallX;
  bool onRight = p.x > rightWallX;

  if (onLeft || onRight) {
    float edgeDist = onLeft ? (leftWallX - p.x) : (p.x - rightWallX);
    float faceLit = exp(-edgeDist * 5.2);
    vec3 wall = mix(abyss, wallMid, faceLit * (0.75 + 0.35 * n2));
    // Strong turquoise canyon bounce along inner building facades
    wall += turq * faceLit * ss(-0.55, 0.55, p.y) * 0.32;

    // Horizontal architectural window ledges & dark recess bands
    float floors = ss(0.66, 0.94, 0.5 + 0.5 * sin(p.y * 28.0 + n2 * 1.4));
    wall *= mix(1.0, 0.52, floors * 0.55);
    float winLit = step(0.76, noise(vec2(p.x * 22.0, p.y * 26.0))) * ss(0.06, 0.45, faceLit);
    wall = mix(wall, mix(turq, creamSign, 0.4), winLit * 0.72);

    // Bold vertical neon signboards lining the alley walls (reference signature)
    vec2 sc = vec2(p.x * 5.8, p.y * 3.1);
    vec2 si = floor(sc);
    vec2 sf = fract(sc) - 0.5;
    float sSeed = hash12(si + (onLeft ? vec2(2.1, 5.4) : vec2(9.3, 1.7)));
    float signBox = step(abs(sf.x), 0.16) * step(abs(sf.y), 0.38) * step(0.68, sSeed);
    signBox *= step(0.05, edgeDist) * ss(-0.48, -0.10, p.y);
    if (signBox > 0.5) {
      vec3 sCol = sSeed > 0.84 ? creamSign : (sSeed > 0.76 ? iceMint : turq * 1.05);
      // Soft glyph bands inside each sign so they look like painted vertical text
      float glyph = step(0.32, fract(sf.y * 9.0 + sSeed * 5.0));
      wall = mix(sCol, abyss * 1.4, glyph * 0.28);
      o.g = max(o.g, 0.94);
    }

    // Horizontal overhead wires cutting subtly across canyon gap
    float wire = ss(0.012, 0.002, abs(p.y - 0.04 + 0.03 * cos(p.x * 2.4)));
    wall = mix(wall, abyss, wire * 0.5);

    c = wall;
    o.f = vec2(onLeft ? 0.06 : -0.06, 1.0);
    o.d = dep(mix(9.8, 4.2, ss(0.0, 0.85, edgeDist)));
    o.s = signBox > 0.5 ? 0.20 : mix(0.46, 0.26, faceLit);
    o.g = max(o.g, winLit * 0.52);
  }

  // 4. Lone hooded silhouette walking straight into the glowing turquoise mist
  vec2 w = p - vec2(-0.02, -0.45);
  // Soft cyan rim halo framing the walker against the dark road
  float wAura = exp(-dot(w * vec2(1.4, 0.9), w * vec2(1.4, 0.9)) * 18.0);
  c += turq * wAura * 0.16;

  float wHood = length((w - vec2(0.0, 0.195)) * vec2(1.15, 0.92)) - 0.056;
  float wTorso = max(abs(w.x) - mix(0.068, 0.098, ss(-0.04, 0.14, w.y)), abs(w.y - 0.035) - 0.125);
  float wBag = max(abs(w.x + 0.095) - 0.030, abs(w.y + 0.065) - 0.065);
  float wLegL = max(abs(w.x + 0.034) - 0.026, abs(w.y + 0.19) - 0.13);
  float wLegR = max(abs(w.x - 0.032) - 0.026, abs(w.y + 0.18) - 0.12);
  float wSdf = min(min(min(wHood, wTorso), wBag), min(wLegL, wLegR));
  if (wSdf < 0.0) {
    float rim = ss(-0.020, 0.0, wSdf);
    vec3 wc = mix(vec3(0.012, 0.036, 0.048), turq * 0.95, rim * 0.78);
    c = wc;
    o.f = vec2(0.04, 1.0);
    o.d = dep(3.4);
    o.s = 0.22;
    o.g = rim * 0.55;
  }

  // Keep edge of canyon mist lightly washed over the silhouette shoulders for depth
  c = mix(c, turq * 0.72, clamp(canyonW < 0.28 ? 0.06 : 0.0, 0.0, 1.0) * ss(-0.2, 0.2, p.y));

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
  } else if (uScene == 5) {
    o = paintNewYear(p);
  } else {
    o = paintHome(p);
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
