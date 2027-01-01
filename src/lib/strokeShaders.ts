export const BRUSH_VERTEX = /* glsl */ `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

// Procedural 8-row brushstroke atlas ported from kaigan-main (GLSL 100 compatible).
// Stores: r = pigment height, g = bristle alpha mask, b = pigment mottling.
export const BRUSH_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;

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
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  float row = floor(vUv.y * 8.0);
  float u = vUv.x;
  float v = (fract(vUv.y * 8.0) * 2.0 - 1.0) * 1.12;
  float s = row * 31.7;

  float wob = (noise(vec2(u * 3.0 + s, 1.0)) - 0.5) * 0.16;
  v += wob;

  float br = noise(vec2(u * 2.2 + s, v * 11.0 + s)) * 0.55
           + noise(vec2(u * 5.0 + s, v * 27.0)) * 0.45;
  float dry = smoothstep(0.45, 1.0, u) * (0.35 + 0.65 * hash11(row + 3.0));
  float w = 0.86 * pow(max(clamp(u * 7.0, 0.0, 1.0), 0.0001), 0.45) * mix(1.0, 0.72, smoothstep(0.55, 1.0, u));
  float edge = w - abs(v) - (noise(vec2(u * 9.0 + s, v * 3.0)) - 0.5) * 0.16;
  float end = (1.0 - u) * 6.0 - br * 3.2 * (0.4 + dry);

  float a = smoothstep(0.0, 0.13, edge)
          * smoothstep(0.0, 0.5, end)
          * smoothstep(0.0, 0.03, u)
          * mix(1.0, smoothstep(0.30, 0.52, br), dry * 0.85);

  float ridge = (1.0 - smoothstep(0.03, 0.26, edge)) * 0.55;
  float h = (0.30 + 0.55 * br + ridge + 0.35 * (1.0 - smoothstep(0.02, 0.14, u)) * smoothstep(0.0, 0.02, u))
          * smoothstep(0.0, 0.10, edge);
  float mottle = noise(vec2(u * 1.5 + s, v * 7.0 + 3.0));

  gl_FragColor = vec4(clamp(h, 0.0, 1.0), clamp(a, 0.0, 1.0), mottle, 1.0);
}
`;

export const STROKE_VERTEX = /* glsl */ `
attribute vec2 position;
attribute vec2 uv;
attribute vec4 aSeed;   // x: phase (0..1), y: stagger/length scale, z: width/depth jitter, w: atlas row/spin jitter
attribute vec2 aSample; // quasi-random R2 UV sample point on baked painting (0..1)
attribute float aLayer; // 0 = broad underpaint, 1 = midtone, 2 = fine detail

uniform sampler2D uColorA;
uniform sampler2D uFlowA;
uniform sampler2D uColorB;
uniform sampler2D uFlowB;
uniform sampler2D uStir;

uniform mat4 uView;
uniform mat4 uProj;
uniform float uTime;
uniform float uAmbientTime;
uniform float uAmbientAmp;
uniform float uFinale;
uniform vec2 uHomePair;
uniform float uAsp;
uniform float uSize;
uniform float uTan;
uniform float uOver;
uniform float uL;
uniform float uMix;
uniform float uSpin;
uniform float uTurb;
uniform float uVelocity;
uniform vec4 uParamsA; // x: drift speed, y: size scale, z: color variance, w: width scale
uniform vec4 uParamsB;
uniform float uReduced;

varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;
varying float vGlow;
varying float vSeed;
varying float vShine;

const float PI = 3.14159265359;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

vec2 decodeFlow(vec4 g) {
  vec2 f = g.xy * 2.0 - 1.0;
  return f / max(length(f), 0.001);
}

struct StrokeSample {
  vec3 pos;
  vec3 tang;
  vec3 col;
  float len;
  float wid;
  float pres;
  float glow;
  float bend;
};

StrokeSample samplePainting(
  sampler2D texC,
  sampler2D texG,
  vec4 P,
  vec2 sampleUv,
  vec4 h,
  float layer,
  float motion,
  float t
) {
  StrokeSample s;
  vec4 cSample = texture2D(texC, sampleUv);
  vec4 gSample = texture2D(texG, sampleUv);
  vec2 f = decodeFlow(gSample);

  // Subtle living brush drift along the painting's flow tangent (exact Kaigan trick)
  float ph = fract(t * 0.095 * (0.6 + 0.8 * h.w) * motion + h.x);
  float life = mix(1.0, smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.8, 1.0, ph)), motion);

  float base = layer < 0.5 ? 0.24 : (layer < 1.5 ? 0.115 : 0.056);
  float zScale = layer < 0.5
    ? gSample.w * (0.55 + 0.45 * smoothstep(0.0, 0.5, gSample.w))
    : gSample.w;

  float strokeLen = base * (0.28 + 1.45 * zScale) * P.y * uSize * (0.72 + 0.58 * h.z);
  float strokeWid = strokeLen * mix(0.54, 0.27, smoothstep(0.05, 0.5, gSample.w)) * (0.78 + 0.48 * h.y) * P.w;

  // Estimate flow curvature slightly ahead along the tangent for natural bristle bend
  vec2 aheadUv = clamp(sampleUv + f * strokeLen * 0.35 / vec2(max(uAsp, 0.2), 1.0) / uOver * 0.5, 0.0, 1.0);
  vec2 fAhead = decodeFlow(texture2D(texG, aheadUv));
  s.bend = clamp((f.x * fAhead.y - f.y * fAhead.x) * sign(dot(f, fAhead) + 0.001), -0.7, 0.7);

  // Map normalized depth 0..1 back into true camera distance ~3.0..22.0
  float d = 3.0 * pow(22.0 / 3.0, clamp(gSample.z + (h.z - 0.5) * 0.04, 0.0, 1.0)) * (1.0 - 0.015 * layer);
  vec2 p = (sampleUv * 2.0 - 1.0) * vec2(uAsp, 1.0) * uOver + f * (ph - 0.5) * P.x * motion;

  s.pos = vec3(p * uTan * d, -d);
  s.tang = vec3(f, 0.0);

  // Subtle unmixed pigment variance (keeps paintings looking hand-painted)
  float v = P.z;
  vec3 k = cSample.rgb;
  k *= 1.0 + (h.y - 0.5) * v * 0.9;
  k += (vec3(h.w, h.x, h.y) - 0.5) * v * 0.26 * (0.35 + max(k.r, max(k.g, k.b)));
  s.col = clamp(k, 0.0, 1.0);

  float rawPres = min(cSample.a * 2.0, 1.0);
  s.pres = smoothstep(0.12, 0.55, rawPres) * life;
  s.glow = max(cSample.a * 2.0 - 1.0, 0.0);

  s.len = strokeLen * d * uTan;
  s.wid = strokeWid * d * uTan;
  return s;
}

void main() {
  // Dedicated trailing particle band (aLayer == 3), drawn LAST on top of everything
  // just like Kaigan's hero dragon (id >= uCloud) so New Year 2027 fireworks never get buried.
  if (aLayer > 2.5) {
    if (uFinale < 0.005) {
      gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
      vAlpha = 0.0;
      vCol = vec3(0.0);
      vUv = uv;
      vGlow = 0.0;
      vSeed = aSeed.x;
      vShine = 0.0;
      return;
    }

    float bSel = aSeed.y;
    vec2 fCtr;
    float fMaxR;
    float fCycle;
    float fPhase;
    vec3 fCol;
    if (bSel < 0.34) {
      fCtr = vec2(0.0, 0.56);
      fMaxR = 0.78;
      fCycle = 3.2;
      fPhase = 0.0;
      fCol = vec3(1.0, 0.80, 0.28); // champagne gold
    } else if (bSel < 0.60) {
      fCtr = vec2(-1.02, 0.28);
      fMaxR = 0.64;
      fCycle = 3.7;
      fPhase = 0.34;
      fCol = vec3(1.0, 0.48, 0.56); // rose gold
    } else if (bSel < 0.84) {
      fCtr = vec2(1.00, 0.34);
      fMaxR = 0.66;
      fCycle = 4.1;
      fPhase = 0.66;
      fCol = vec3(0.42, 0.86, 1.0); // ice sky
    } else {
      fCtr = vec2(-0.50, 0.64);
      fMaxR = 0.48;
      fCycle = 3.5;
      fPhase = 0.18;
      fCol = vec3(1.0, 0.90, 0.56); // warm starlight
    }

    float bt = fract(uAmbientTime / fCycle + fPhase);
    float fFit = max(1.0, 0.92 / max(uAsp, 0.25));
    float fd = 5.4;

    // Even chrysanthemum rays (36 crisp spokes per burst) + inner/outer double ring
    float rayIdx = floor(aSeed.x * 36.0);
    float fAng = (rayIdx / 36.0 + (aSeed.z - 0.5) * 0.025) * 6.2831853;
    vec2 fDir = vec2(cos(fAng), sin(fAng));
    float ringScale = aSeed.w > 0.42 ? 1.0 : 0.60;
    float shellR = ringScale * (0.82 + 0.32 * fract(aSeed.w * 17.3));

    float x = position.x - 0.5;
    float v = position.y * 2.0;

    vec2 fPt;
    vec2 fVel;
    float fLen;
    float fWid;
    float fAlpha;
    vec3 sparkCol;

    if (bt < 0.14) {
      // Rising rocket trail shooting from water horizon up to burst center
      float rt = bt / 0.14;
      float tail = fract(aSeed.x * 13.0) * 0.24;
      float ry = clamp(rt - tail, 0.0, 1.0);
      fPt = vec2(fCtr.x + (aSeed.z - 0.5) * 0.028, mix(-0.34, fCtr.y, ry));
      fVel = vec2(0.0, 1.0);
      fLen = (0.14 * fd * uTan) / fFit;
      fWid = (0.036 * fd * uTan) / fFit;
      fAlpha = smoothstep(0.0, 0.02, bt) * (1.0 - tail * 3.4) * step(0.72, fract(aSeed.x * 23.0)) * 0.95;
      sparkCol = mix(fCol, vec3(1.0, 0.97, 0.86), 0.78);
    } else {
      // Explosive radial shell expansion with gravity droop & crisp sparkle fade
      float ep = (bt - 0.14) / 0.86;
      float invE = 1.0 - ep;
      float expR = 1.0 - invE * invE * invE;
      float droop = ep * ep * 0.30;
      fPt = fCtr + fDir * (fMaxR * shellR * expR) + vec2(0.0, -droop);
      fVel = normalize(fDir * (1.0 - ep * 0.65) + vec2(0.0, -0.58 * ep) + vec2(0.0001));
      fLen = (mix(0.28, 0.095, ep) * (0.78 + 0.52 * aSeed.z) * fd * uTan) / fFit;
      fWid = (mix(0.048, 0.028, ep) * (0.8 + 0.45 * aSeed.w) * fd * uTan) / fFit;
      float tw = 0.48 + 0.52 * sin(uAmbientTime * 13.0 + aSeed.z * 43.0 + aSeed.x * 29.0);
      float fade = smoothstep(0.0, 0.04, ep) * (1.0 - smoothstep(0.24, 1.0, ep));
      fAlpha = fade * (ep > 0.48 ? tw : 1.0) * 0.98;
      sparkCol = mix(vec3(1.0, 0.98, 0.90), fCol, smoothstep(0.0, 0.24, ep));
    }

    vec2 fViewXY = (fPt / (fFit * uOver)) * uTan * fd;
    vec2 fNrm = vec2(-fVel.y, fVel.x);
    vec3 fVp = vec3(fViewXY + fVel * x * fLen + fNrm * (v * fWid * 0.5), -fd);

    vUv = vec2(uv.x, (floor(aSeed.w * 8.0) + 0.5 + v * 0.495) / 8.0);
    vCol = sparkCol;
    vAlpha = fAlpha * uFinale;
    vGlow = 1.0;
    vSeed = aSeed.x;
    vShine = 0.55 * uFinale;
    gl_Position = vAlpha < 0.02 ? vec4(9.0, 9.0, 9.0, 1.0) : uProj * vec4(fVp, 1.0);
    return;
  }

  float motion = 1.0 - uReduced;

  // Kaigan staggered quintic-smoothstep morph so strokes peel off and land in waves
  float e = clamp(uMix * 1.75 - 0.75 * aSeed.y, 0.0, 1.0);
  e = e * e * e * (e * (e * 6.0 - 15.0) + 10.0);
  float k = sin(e * PI);

  float homeA = uHomePair.x;
  float homeB = uHomePair.y;
  StrokeSample a = samplePainting(
    uColorA, uFlowA, uParamsA, aSample, aSeed, aLayer,
    max(motion, homeA), homeA > 0.5 ? uAmbientTime : uTime
  );
  StrokeSample b = samplePainting(
    uColorB, uFlowB, uParamsB, aSample, aSeed, aLayer,
    max(motion, homeB), homeB > 0.5 ? uAmbientTime : uTime
  );

  // Incoming painting sits uL units deeper along -Z so camera dollies through it
  b.pos.z -= uL;

  float chaos = clamp(abs(uSpin) + abs(uTurb), 0.0, 1.0);
  vec3 pos = mix(a.pos, b.pos, e);
  vec3 tang = normalize(mix(a.tang, b.tang, e) + vec3(0.0001));
  float sLen = mix(a.len, b.len, e) * (1.0 + 0.5 * k * chaos);
  float sWid = mix(a.wid, b.wid, e);
  float sBend = mix(a.bend, b.bend, e);
  float pres = max(mix(a.pres, b.pres, e), k * 0.78 * chaos * max(a.pres, b.pres));
  float glow = mix(a.glow, b.glow, e);

  // Swirling vortex + 3D sinusoidal curl turbulence at transition midpoint
  float swirlAng = motion * k * uSpin * (1.0 + 0.8 * (aSeed.w - 0.5)) * (1.2 / (1.0 + 0.12 * length(pos.xy)));
  pos.xy = rot2(swirlAng) * pos.xy;

  vec3 q = pos * 0.28 + uTime * 0.12;
  vec3 curl = vec3(
    sin(q.y * 2.1 + aSeed.x * 1.5) + cos(q.z * 1.7),
    sin(q.z * 1.9 + aSeed.y * 1.5) + cos(q.x * 2.3),
    sin(q.x * 1.8) + cos(q.y * 2.0)
  );
  pos += motion * k * uTurb * curl * (0.55 + aSeed.z * 0.9);
  tang = normalize(tang + vec3(-pos.y, pos.x, 0.0) * (motion * k * 0.08 * sign(uSpin + 0.0001)));

  // Mild clamped scroll-velocity ripple (view-space ambient wave is applied below so dolly wraps seamlessly)
  float velBend = motion * clamp(uVelocity * 0.025, -0.45, 0.45);
  pos.y += sin(pos.x * 0.55 + uTime * 0.22) * velBend;

  // Fluid stir displacement field sampled in screen space
  vec4 clip0 = uProj * uView * vec4(pos, 1.0);
  float invW = 1.0 / max(clip0.w, 0.01);
  vec2 suv = clip0.xy * invW * 0.5 + 0.5;
  float onScreen = step(0.0, clip0.w) * step(abs(suv.x - 0.5), 0.5) * step(abs(suv.y - 0.5), 0.5);
  vec2 stirRaw = (texture2D(uStir, clamp(suv, 0.0, 1.0)).xy - 0.5) * 1.2;
  vec2 D = motion * stirRaw * onScreen * (0.55 + 0.9 * aSeed.z);
  float dl = length(D);

  vec4 vp4 = uView * vec4(pos, 1.0);
  vec3 vp = vp4.xyz;
  float dist = max(-vp.z, 0.01);

  vp.xy += D * dist * uTan;
  vp.z += dl * dist * 0.35 * (aSeed.w - 0.2);

  // Subtle Kaigan-level breathing wave in view space (mathematically seamless across dolly wrap m=1 -> m=0)
  float wScale = dist * uTan;
  float invWs = 1.0 / max(wScale, 0.5);
  float wnX = vp.x * invWs;
  float wnY = vp.y * invWs;
  if (uAmbientAmp > 0.01) {
    float waveY = sin(wnX * 1.2 + uAmbientTime * 0.48 + aSeed.x * 0.7)
                + 0.5 * cos(wnY * 1.1 - uAmbientTime * 0.36);
    vp.y += waveY * wScale * 0.006 * uAmbientAmp;
    vp.x += sin(wnY * 1.05 + uAmbientTime * 0.32) * wScale * 0.004 * uAmbientAmp;
  }

  vec3 tv = (uView * vec4(tang, 0.0)).xyz;
  vec2 ax = tv.xy;
  float al = length(ax);
  ax = al > 0.001 ? ax / al : vec2(1.0, 0.0);
  vec2 dirD = dl > 0.0001 ? D / dl : ax;
  ax = normalize(mix(ax, dirD * sign(dot(D, ax) + 0.00001), smoothstep(0.0, 0.16, dl) * 0.85));

  float L = sLen * max(al, 0.42) * (1.0 + dl * 1.6) * pres;
  float W = sWid * pres * mix(0.6, 1.0, pres);
  float x = position.x - 0.5;
  float v = position.y * 2.0;
  vec2 pn = vec2(-ax.y, ax.x);
  float flex = sBend * (1.0 + k * 0.55 + dl * 0.45);
  float bd = flex * L * (x * x * 2.0 - 0.12);
  vp.xy += ax * x * L + pn * (v * W * 0.5 + bd);

  // Trailing color lag: carry painting A's pigment partway across the swirl
  float nearFade = smoothstep(0.45, 2.0, dist);
  float layerAlpha = aLayer < 0.5 ? 0.58 : (aLayer < 1.5 ? 0.72 : 0.86);
  vCol = mix(a.col, b.col, smoothstep(0.25, 0.8, e));
  vUv = vec2(uv.x, (floor(aSeed.w * 8.0) + 0.5 + v * 0.495) / 8.0);
  vSeed = aSeed.x;
  vGlow = glow;

  // Subtle slow shine wave + delicate twinkle on glowing strokes (paused on small/touch screens)
  if (uAmbientAmp > 0.01) {
    vec2 shineUv = vec2(wnX / max(uAsp, 0.2), wnY) * 0.5 + 0.5;
    float waveBand = 0.5 + 0.5 * sin(shineUv.x * 3.2 + shineUv.y * 2.0 - uAmbientTime * 0.42);
    float w2 = waveBand * waveBand;
    float sweep = w2 * w2;
    float twinkle = 0.5 + 0.5 * sin(uAmbientTime * 0.95 + aSeed.x * 6.2831853 + aSeed.z * 3.1);
    float tw2 = twinkle * twinkle;
    vShine = (sweep * 0.14 + glow * tw2 * 0.24) * uAmbientAmp;
  } else {
    vShine = 0.0;
  }

  vAlpha = layerAlpha * nearFade * (0.85 + 0.15 * glow);
  gl_Position = (pres < 0.02 || dist < 0.35) ? vec4(9.0, 9.0, 9.0, 1.0) : uProj * vec4(vp, 1.0);
}
`;

export const STROKE_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D uBrush;

varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;
varying float vGlow;
varying float vSeed;
varying float vShine;

void main() {
  vec4 b = texture2D(uBrush, vUv);
  float a = b.g;
  if (a < 0.24) discard;
  a = smoothstep(0.18, 0.72, a) * vAlpha;

  vec3 col = vCol * (0.82 + 0.40 * b.b) + (b.r - 0.5) * 0.05;
  col += vCol * vGlow * 0.38;
  col += (vCol * 0.28 + vec3(0.08)) * vShine;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(a, 0.0, 0.92));
}
`;
