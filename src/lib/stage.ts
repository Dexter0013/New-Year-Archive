import {
  Color,
  Geometry,
  Mesh,
  Program,
  Renderer,
  RenderTarget,
  Texture,
  Triangle,
  type OGLRenderingContext,
} from 'ogl';
import Lenis from 'lenis';
import { BAKE_FRAGMENT, BAKE_VERTEX } from './paintings';
import {
  BRUSH_FRAGMENT,
  BRUSH_VERTEX,
  STROKE_FRAGMENT,
  STROKE_VERTEX,
} from './strokeShaders';

export interface StageStop {
  scene: number;
  accent: string;
}

export interface StageHandle {
  setAccent: (hex: string) => void;
  setFocus: (progress: number, velocity: number | undefined, focusY: number) => void;
  setScene: (sceneIndex: number, accentHex?: string) => void;
  setStops: (stops: StageStop[]) => void;
  setPlateProgress: (plateFloat: number, scrollProgress: number, focusY: number) => void;
  setSyncCallback: (cb: (() => void) | null) => void;
  scrollTo: (target: HTMLElement) => void;
  destroy: () => void;
}

const SCENE_COUNT = 7;
const OVER = 1.22;
const TAN = 0.5;
const DOLLY_L = 9.5;
const PIVOT = 8.5;
const GW = 48;
const GH = 27;

// Per-domain Kaigan painting parameters:
// P = [flow drift, stroke length scale, color variance, stroke width scale]
const SCENE_CONFIG: {
  bg: [number, number, number];
  P: [number, number, number, number];
  spin: number;
  turb: number;
}[] = [
  // 0: Edge AI — Luminous City & Swirling Sky (Kaigan swirl × light)
  { bg: [0.014, 0.030, 0.056], P: [0.065, 1.12, 0.20, 0.96], spin: -1.1, turb: 1.1 },
  // 1: WebGL — Energy Wave & Center Computer
  { bg: [0.024, 0.032, 0.080], P: [0.055, 1.08, 0.14, 1.0], spin: 2.1, turb: 0.95 },
  // 2: AI/ML — Neural Vortex & Center Robot
  { bg: [0.028, 0.020, 0.090], P: [0.11, 1.12, 0.20, 1.0], spin: -1.6, turb: 1.25 },
  // 3: Systems — Monolith Mist
  { bg: [0.018, 0.044, 0.046], P: [0.018, 1.15, 0.08, 0.82], spin: 1.1, turb: 1.05 },
  // 4: Web — Horizon Currents & Center Folder
  { bg: [0.022, 0.052, 0.110], P: [0.04, 1.10, 0.22, 1.0], spin: 1.9, turb: 0.85 },
  // 5: New Year 2027 Finale — Golden Starbursts & Reflections
  { bg: [0.022, 0.020, 0.048], P: [0.14, 1.18, 0.24, 0.96], spin: 2.3, turb: 1.15 },
  // 6: Home Hero — Electric Turquoise Neon Canyon Alley
  { bg: [0.008, 0.028, 0.036], P: [0.085, 1.08, 0.16, 0.94], spin: 1.4, turb: 0.95 },
];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const BACKDROP_VERTEX = /* glsl */ `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const BACKDROP_FRAGMENT = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uAccent;
uniform float uScroll;
uniform float uVelocity;
uniform float uFocusY;
uniform float uFinale;
uniform float uAmbientAmp;
uniform sampler2D uColorA;
uniform sampler2D uColorB;
uniform float uMix;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float aspect = uResolution.x / max(uResolution.y, 1.0);

  float warp = clamp(uVelocity * 0.012, -0.14, 0.14);
  vec2 p1 = vec2(0.55 + warp * 0.6, clamp(1.0 - uFocusY, 0.12, 0.88));
  vec2 p2 = vec2(0.28 - warp * 0.4, fract(0.85 - uScroll * 0.65));

  float d1 = length((uv - p1) * vec2(aspect, 1.0));
  float d2 = length((uv - p2) * vec2(aspect, 1.0));

  float pool1 = exp(-d1 * d1 * 3.2) * 0.22;
  float pool2 = exp(-d2 * d2 * 4.5) * 0.12;
  // Subtle slow wavy sheen band drifting softly behind all scenes
  float sheenPhase = uv.x * 1.4 + uv.y * 0.8 - uTime * 0.10 + 0.12 * sin(uv.y * 4.2 + uTime * 0.28);
  float sheen = 0.5 + 0.5 * sin(sheenPhase * 6.2831853);
  float sheenGlow = sheen * sheen * sheen * 0.05 * uAmbientAmp;

  vec3 base = vec3(0.0235, 0.0314, 0.0549); // #06080e
  // Toned underpaint behind the brushstrokes (like a primed canvas) so fine/small strokes
  // never leave black gaps on mobile or during transitions
  vec3 underA = texture2D(uColorA, uv).rgb;
  vec3 underB = texture2D(uColorB, uv).rgb;
  vec3 underpaint = mix(underA, underB, smoothstep(0.0, 1.0, uMix)) * 0.56;
  vec3 color = mix(base, underpaint, 0.76) + uAccent * (pool1 * 0.45 + pool2 * 0.35 + sheenGlow);

  // Synced radial flash bloom behind the animated New Year 2027 firework bursts
  if (uFinale > 0.005) {
    float fit = max(1.0, 0.92 / max(aspect, 0.25));
    vec2 pScene = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * 1.22 * fit;
    for (int i = 0; i < 4; i++) {
      vec2 ctr = i == 0 ? vec2(0.0, 0.56) : (i == 1 ? vec2(-1.02, 0.28) : (i == 2 ? vec2(1.00, 0.34) : vec2(-0.50, 0.64)));
      float cyc = i == 0 ? 3.2 : (i == 1 ? 3.7 : (i == 2 ? 4.1 : 3.5));
      float ph = i == 0 ? 0.0 : (i == 1 ? 0.34 : (i == 2 ? 0.66 : 0.18));
      vec3 bc = i == 0
        ? vec3(1.0, 0.80, 0.28)
        : (i == 1 ? vec3(1.0, 0.48, 0.56) : (i == 2 ? vec3(0.42, 0.84, 1.0) : vec3(1.0, 0.90, 0.58)));
      float bt = fract(uTime / cyc + ph);
      float ep = max(0.0, (bt - 0.14) / 0.86);
      float flash = smoothstep(0.13, 0.155, bt) * exp(-ep * 4.8);
      float dB = length(pScene - ctr);
      color += bc * exp(-dB * dB * 3.0) * flash * 0.48 * uFinale;
    }
  }

  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 19.0) - 0.5) * 0.018;
  color = max(color + grain, vec3(0.0));

  gl_FragColor = vec4(color, 1.0);
}
`;

function createStrokeGeometry(gl: OGLRenderingContext, count: number, fwCount: number, segs: number) {
  // Multi-segment ribbon quad along X (0..1 length) and Y (-0.5..0.5 width) so strokes flex smoothly
  const vertCount = (segs + 1) * 2;
  const positions = new Float32Array(vertCount * 2);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(segs * 6);

  for (let s = 0; s <= segs; s++) {
    const x = s / segs;
    const vi = s * 4;
    positions[vi + 0] = x;
    positions[vi + 1] = -0.5;
    positions[vi + 2] = x;
    positions[vi + 3] = 0.5;

    uvs[vi + 0] = x;
    uvs[vi + 1] = 0.0;
    uvs[vi + 2] = x;
    uvs[vi + 3] = 1.0;

    if (s < segs) {
      const i0 = s * 2;
      const ii = s * 6;
      indices[ii + 0] = i0;
      indices[ii + 1] = i0 + 2;
      indices[ii + 2] = i0 + 1;
      indices[ii + 3] = i0 + 1;
      indices[ii + 4] = i0 + 2;
      indices[ii + 5] = i0 + 3;
    }
  }

  const totalCount = count + fwCount;
  const seeds = new Float32Array(totalCount * 4);
  const samples = new Float32Array(totalCount * 2);
  const layers = new Float32Array(totalCount);

  const l0End = Math.floor(count * 0.14);
  const l1End = Math.floor(count * 0.46);

  // Plastic-constant R2 quasi-random scatter gives even, gap-free coverage across the canvas
  const g1 = 0.7548776662466927;
  const g2 = 0.5698402909980532;

  for (let i = 0; i < count; i++) {
    const n = i + 1;
    const s1 = Math.sin(n * 12.9898) * 43758.5453;
    const s2 = Math.sin(n * 78.233) * 24634.6345;
    const s3 = Math.sin(n * 37.719) * 19482.1234;
    const s4 = Math.sin(n * 91.173) * 51239.8765;

    seeds[i * 4 + 0] = s1 - Math.floor(s1);
    seeds[i * 4 + 1] = s2 - Math.floor(s2);
    seeds[i * 4 + 2] = s3 - Math.floor(s3);
    seeds[i * 4 + 3] = s4 - Math.floor(s4);

    // Separate phase offset per layer so underpaint / midtone / detail never stack identically
    const layer = i < l0End ? 0 : i < l1End ? 1 : 2;
    const u = (0.5 + n * g1 + layer * 0.31) % 1;
    const v = (0.5 + n * g2 + layer * 0.17) % 1;
    samples[i * 2 + 0] = u;
    samples[i * 2 + 1] = v;
    layers[i] = layer;
  }

  // Dedicated trailing firework spark band (aLayer = 3), drawn LAST like Kaigan's dragon (id >= uCloud)
  // so every animated burst renders guaranteed ON TOP of all sky and water brushstrokes.
  for (let j = 0; j < fwCount; j++) {
    const i = count + j;
    const n = j + 1;
    const s1 = Math.sin(n * 41.317) * 28471.9123;
    const s2 = Math.sin(n * 19.731) * 53917.2137;
    const s3 = Math.sin(n * 63.119) * 17329.6419;
    const s4 = Math.sin(n * 87.523) * 41893.3571;

    seeds[i * 4 + 0] = j / fwCount; // evenly distributed ray angles
    seeds[i * 4 + 1] = s2 - Math.floor(s2); // burst selector (0..3)
    seeds[i * 4 + 2] = s3 - Math.floor(s3); // jitter / length scale
    seeds[i * 4 + 3] = s4 - Math.floor(s4); // ring selector / atlas row
    samples[i * 2 + 0] = s1 - Math.floor(s1);
    samples[i * 2 + 1] = 0.5;
    layers[i] = 3;
  }

  return new Geometry(gl, {
    position: { size: 2, data: positions },
    uv: { size: 2, data: uvs },
    index: { data: indices },
    aSeed: { instanced: 1, size: 4, data: seeds },
    aSample: { instanced: 1, size: 2, data: samples },
    aLayer: { instanced: 1, size: 1, data: layers },
  });
}

function safeSetColor(target: Color, hex: string) {
  try {
    target.set(hex);
  } catch {
    target.set('#38bdf8');
  }
}

function lerpColor(out: Color, a: Color, b: Color, t: number) {
  out.r = a.r + (b.r - a.r) * t;
  out.g = a.g + (b.g - a.g) * t;
  out.b = a.b + (b.b - a.b) * t;
}

function writeLookAt(
  out: Float32Array,
  ex: number,
  ey: number,
  ez: number,
  cx: number,
  cy: number,
  cz: number,
) {
  let bx = ex - cx;
  let by = ey - cy;
  let bz = ez - cz;
  const bl = Math.hypot(bx, by, bz) || 1;
  bx /= bl;
  by /= bl;
  bz /= bl;

  let rx = bz;
  let ry = 0;
  let rz = -bx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl;
  ry /= rl;
  rz /= rl;

  const ux = by * rz - bz * ry;
  const uy = bz * rx - bx * rz;
  const uz = bx * ry - by * rx;

  out[0] = rx; out[1] = ux; out[2] = bx; out[3] = 0;
  out[4] = ry; out[5] = uy; out[6] = by; out[7] = 0;
  out[8] = rz; out[9] = uz; out[10] = bz; out[11] = 0;
  out[12] = -(rx * ex + ry * ey + rz * ez);
  out[13] = -(ux * ex + uy * ey + uz * ez);
  out[14] = -(bx * ex + by * ey + bz * ez);
  out[15] = 1;
}

function writePerspective(out: Float32Array, asp: number, tanHalfFov: number, near: number, far: number) {
  const f = 1 / tanHalfFov;
  out[0] = f / Math.max(asp, 0.01); out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0; out[10] = (far + near) / (near - far); out[11] = -1;
  out[12] = 0; out[13] = 0; out[14] = (2 * far * near) / (near - far); out[15] = 0;
}

function deleteTarget(gl: OGLRenderingContext, target: RenderTarget) {
  if (target.texture?.texture) gl.deleteTexture(target.texture.texture);
  if (target.buffer) gl.deleteFramebuffer(target.buffer);
}

export function mountWallStage(container: HTMLElement): StageHandle {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const isSmallScreen = window.innerWidth < 768 || !finePointer;

  const renderer = new Renderer({
    dpr: Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.5 : 2),
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });

  const gl = renderer.gl;
  const canvas = gl.canvas as HTMLCanvasElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  container.replaceChildren(canvas);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  // Bake procedural 8-row brushstroke atlas once (256px on small/touch for 4x faster startup)
  const brushSize = isSmallScreen ? 256 : 512;
  const brushTarget = new RenderTarget(gl, {
    width: brushSize,
    height: brushSize,
    depth: false,
    minFilter: gl.LINEAR,
    magFilter: gl.LINEAR,
  });
  const brushMesh = new Mesh(gl, {
    geometry: new Triangle(gl),
    program: new Program(gl, {
      vertex: BRUSH_VERTEX,
      fragment: BRUSH_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  });
  renderer.render({ scene: brushMesh, target: brushTarget });

  // Bake all 5 procedural domain paintings once (color C + flow/depth/size G per scene)
  const bakeUniforms = {
    uScene: { value: 0 },
    uMode: { value: 0 },
    uAsp: { value: 1 },
    uOver: { value: OVER },
  };
  const bakeMesh = new Mesh(gl, {
    geometry: new Triangle(gl),
    program: new Program(gl, {
      vertex: BAKE_VERTEX,
      fragment: BAKE_FRAGMENT,
      uniforms: bakeUniforms,
      depthTest: false,
      depthWrite: false,
    }),
  });

  const makeBakeTarget = (w: number, h: number, filter: number = gl.LINEAR) =>
    new RenderTarget(gl, {
      width: w,
      height: h,
      depth: false,
      minFilter: filter,
      magFilter: filter,
    });

  let paintPairs: { color: RenderTarget; flow: RenderTarget }[] = [];
  let bakedAsp = -1;

  const bakeAllScenes = (aspect: number) => {
    const safeAsp = Math.max(aspect, 0.25);
    const bakeArea = isSmallScreen ? 130000 : 260000;
    const bh = Math.round(Math.sqrt(bakeArea / safeAsp));
    const bw = Math.max(64, Math.round(bh * safeAsp));
    const safeBh = Math.max(64, bh);

    paintPairs.forEach((pair) => {
      deleteTarget(gl, pair.color);
      deleteTarget(gl, pair.flow);
    });

    paintPairs = [];
    bakeUniforms.uAsp.value = aspect;
    for (let s = 0; s < SCENE_COUNT; s++) {
      // LINEAR on color so the toned underpaint & transitions are silky smooth (zero blockiness);
      // NEAREST on flow so depth & flow-tangent edges stay sharp
      const color = makeBakeTarget(bw, safeBh, gl.LINEAR);
      const flow = makeBakeTarget(bw, safeBh, gl.NEAREST);
      bakeUniforms.uScene.value = s;
      bakeUniforms.uMode.value = 0;
      renderer.render({ scene: bakeMesh, target: color });
      bakeUniforms.uMode.value = 1;
      renderer.render({ scene: bakeMesh, target: flow });
      paintPairs.push({ color, flow });
    }
    bakedAsp = aspect;
  };

  // Fluid 2D curl stir field encoded into RGBA8 (universal WebGL1/2 support)
  const stirField = new Float32Array(GW * GH * 2);
  const stirVel = new Float32Array(GW * GH * 2);
  const stirBytes = new Uint8Array(GW * GH * 4);
  for (let i = 0; i < GW * GH; i++) {
    stirBytes[i * 4 + 0] = 128;
    stirBytes[i * 4 + 1] = 128;
    stirBytes[i * 4 + 2] = 0;
    stirBytes[i * 4 + 3] = 255;
  }
  const stirTexture = new Texture(gl, {
    image: stirBytes,
    width: GW,
    height: GH,
    format: gl.RGBA,
    internalFormat: gl.RGBA,
    type: gl.UNSIGNED_BYTE,
    minFilter: gl.LINEAR,
    magFilter: gl.LINEAR,
    wrapS: gl.CLAMP_TO_EDGE,
    wrapT: gl.CLAMP_TO_EDGE,
    generateMipmaps: false,
    flipY: false,
  });

  const currentAccent = new Color('#38bdf8');
  const targetAccent = new Color('#38bdf8');

  const viewMatrix = new Float32Array(16);
  const projMatrix = new Float32Array(16);
  writeLookAt(viewMatrix, 0, 0, 0, 0, 0, -PIVOT);
  writePerspective(projMatrix, 1, TAN, 0.1, 90);

  // Initial bake so textures exist before creating backdrop & stroke uniforms
  bakeAllScenes((container.clientWidth || window.innerWidth || 1) / (container.clientHeight || window.innerHeight || 1));

  const backdropUniforms = {
    uTime: { value: 0 },
    uResolution: { value: [1, 1] },
    uAccent: { value: currentAccent },
    uScroll: { value: 0 },
    uVelocity: { value: 0 },
    uFocusY: { value: 0.4 },
    uFinale: { value: 0 },
    uAmbientAmp: { value: isSmallScreen ? 0 : 1 },
    uColorA: { value: paintPairs[4].color.texture },
    uColorB: { value: paintPairs[4].color.texture },
    uMix: { value: 0 },
  };

  const backdropMesh = new Mesh(gl, {
    geometry: new Triangle(gl),
    program: new Program(gl, {
      vertex: BACKDROP_VERTEX,
      fragment: BACKDROP_FRAGMENT,
      uniforms: backdropUniforms,
      depthTest: false,
      depthWrite: false,
    }),
  });

  // Dense, crisp small mobile brushstrokes with fast 1-segment quads
  const strokeCount = isSmallScreen ? 10500 : 20000;
  const fireworkCount = isSmallScreen ? 480 : 1800;
  const strokeSegs = isSmallScreen ? 1 : 3;
  const mobileSizeBoost = isSmallScreen ? 0.88 : 1.0;
  const strokeGeometry = createStrokeGeometry(gl, strokeCount, fireworkCount, strokeSegs);

  const strokeUniforms = {
    uBrush: { value: brushTarget.texture },
    uColorA: { value: paintPairs[4].color.texture },
    uFlowA: { value: paintPairs[4].flow.texture },
    uColorB: { value: paintPairs[4].color.texture },
    uFlowB: { value: paintPairs[4].flow.texture },
    uStir: { value: stirTexture },
    uView: { value: viewMatrix },
    uProj: { value: projMatrix },
    uTime: { value: 0 },
    uAmbientTime: { value: 0 },
    uAmbientAmp: { value: isSmallScreen ? 0 : 1 },
    uFinale: { value: 0 },
    uHomePair: { value: [0, 0] },
    uAsp: { value: 1 },
    uSize: { value: 1 },
    uTan: { value: TAN },
    uOver: { value: OVER },
    uL: { value: DOLLY_L },
    uMix: { value: 0 },
    uSpin: { value: SCENE_CONFIG[4].spin },
    uTurb: { value: SCENE_CONFIG[4].turb },
    uVelocity: { value: 0 },
    uParamsA: { value: [...SCENE_CONFIG[4].P] },
    uParamsB: { value: [...SCENE_CONFIG[4].P] },
    uReduced: { value: reducedMotion ? 1 : 0 },
  };

  const strokeMesh = new Mesh(gl, {
    geometry: strokeGeometry,
    program: new Program(gl, {
      vertex: STROKE_VERTEX,
      fragment: STROKE_FRAGMENT,
      uniforms: strokeUniforms,
      transparent: true,
      cullFace: false,
      depthTest: false,
      depthWrite: false,
    }),
  });

  // Scroll-coupled stops mode (continuous Kaigan transitions between project plates)
  let stops: { scene: number; color: Color }[] = [];
  let targetIdx = 0;
  let currentIdx = 0;

  // Fallback discrete scene mode if setScene() is called without stops
  let sceneFrom = 4;
  let sceneTo = 4;
  let discreteMorph = 1;

  let targetScroll = 0;
  let currentScroll = 0;
  let targetVelocity = 0;
  let currentVelocity = 0;
  let targetFocusY = 0.4;
  let currentFocusY = 0.4;

  let asp = 1;
  let lastW = 0;
  let lastH = 0;
  let dprScale = 1;
  let slowFrame = 0.016;
  let seenFrames = 0;
  let syncCallback: (() => void) | null = null;
  let pointerMoved = false;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let stirDirty = false;
  let stirUploaded = false;

  // Spring-damped press-and-hold side-view orbit (Kaigan hold physics)
  let pressTimer: number | undefined;
  let pressStart: [number, number] | null = null;
  let isHolding = false;
  let holdDir = 1;
  let hold = 0;
  let holdV = 0;

  const resize = (force = false) => {
    const width = container.clientWidth || window.innerWidth || 1;
    const height = container.clientHeight || window.innerHeight || 1;
    // Match Kaigan's lvh strategy: ignore mobile URL-bar height-only jitter so scrolling never rebuilds/flashes
    if (!force && width === lastW && (height === lastH || (isSmallScreen && Math.abs(height - lastH) < 120))) {
      return;
    }
    lastW = width;
    lastH = height;

    const compactNow = isSmallScreen || width < 768;
    const baseDpr = Math.min(window.devicePixelRatio || 1, compactNow ? 1.25 : 2);
    const pxBudget = compactNow ? 0.85e6 : 2.5e6;
    const cap = Math.sqrt(pxBudget / Math.max(width * height * baseDpr * baseDpr, 1));
    renderer.dpr = Math.max(0.5, baseDpr * Math.min(1, cap) * dprScale);

    asp = width / height;
    const portraitScale = Math.max(1, 0.92 / Math.max(asp, 0.25));
    renderer.setSize(width, height);
    backdropUniforms.uResolution.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    strokeUniforms.uAsp.value = asp;
    // Smaller portrait brush strokes for crisper detail on narrow screens
    strokeUniforms.uSize.value = Math.pow(portraitScale, -0.82) * mobileSizeBoost;
    writePerspective(projMatrix, asp, TAN, 0.1, 90);

    // Re-bake paintings only when aspect ratio changes noticeably
    if (Math.abs(asp - bakedAsp) > 0.08) {
      bakeAllScenes(asp);
    }
    syncCallback?.();
  };
  resize(true);

  const onNativeScroll = () => {
    const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    targetScroll = clamp(window.scrollY / maxScroll);
  };

  let lenis: Lenis | null = null;
  if (!reducedMotion && !isSmallScreen) {
    // Desktop only: native instant scroll on touch devices prevents Lenis + scroll-snap jitter
    lenis = new Lenis({
      smoothWheel: false,
    });
    lenis.on('scroll', (e: { scroll?: number; limit?: number; velocity?: number }) => {
      const limit =
        e.limit && e.limit > 0
          ? e.limit
          : Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      const scrollPos = typeof e.scroll === 'number' ? e.scroll : window.scrollY;
      targetScroll = clamp(scrollPos / limit);
      if (typeof e.velocity === 'number') {
        targetVelocity = e.velocity;
      }
    });
  } else {
    window.addEventListener('scroll', onNativeScroll, { passive: true });
  }

  const updatePointer = (e: PointerEvent) => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    pointerTargetX = (e.clientX / w) * 2 - 1;
    pointerTargetY = 1 - (e.clientY / h) * 2;
    pointerMoved = true;
  };

  const endPress = () => {
    window.clearTimeout(pressTimer);
    isHolding = false;
    pressStart = null;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (reducedMotion) return;
    if (!finePointer && e.pointerType === 'mouse') return;
    updatePointer(e);
    if (pressStart && e.pointerType !== 'mouse') {
      if (Math.hypot(e.clientX - pressStart[0], e.clientY - pressStart[1]) > 14) {
        endPress();
      }
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (reducedMotion) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('a,button,input,textarea,select')) return;
    updatePointer(e);
    pressStart = [e.clientX, e.clientY];
    window.clearTimeout(pressTimer);
    pressTimer = window.setTimeout(() => {
      isHolding = true;
      holdDir = pointerTargetX > 0 ? -1 : 1;
    }, 160);
  };

  const onResize = () => resize(false);
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', endPress, { passive: true });
  window.addEventListener('pointercancel', endPress, { passive: true });
  window.addEventListener('blur', endPress);

  const stepStir = (dt: number, dx: number, dy: number) => {
    // Skip the 1,296-cell grid update completely when idle with no active displacement
    if (!pointerMoved && !stirDirty) return;
    const mxg = (pointerX * 0.5 + 0.5) * GW;
    const myg = (pointerY * 0.5 + 0.5) * GH;
    const amp = Math.min(1, dt * 60);
    const R = 3.3;
    const invR2 = 1 / (R * R);
    const sp = Math.hypot(dx * asp, dy);
    const damp = Math.exp(-dt * 3.4);
    const gridAsp = asp / (GW / GH);

    let maxMag = 0;
    for (let j = 0, k = 0, b = 0; j < GH; j++) {
      const Y = j + 0.5 - myg;
      const Y2 = Y * Y;
      for (let i = 0; i < GW; i++, k += 2, b += 4) {
        const X = (i + 0.5 - mxg) * gridAsp;
        const w = Math.exp(-(X * X + Y2) * invR2);

        let vx = stirVel[k];
        let vy = stirVel[k + 1];
        let sx = stirField[k];
        let sy = stirField[k + 1];

        vx += (dx * asp * 14 * w - Y * sp * w * 2.6) * amp;
        vy += (dy * 14 * w + X * sp * w * 2.6) * amp;
        vx += -sx * 10 * dt;
        vy += -sy * 10 * dt;
        vx *= damp;
        vy *= damp;

        sx = clamp(sx + vx * dt, -0.6, 0.6);
        sy = clamp(sy + vy * dt, -0.6, 0.6);

        stirVel[k] = vx;
        stirVel[k + 1] = vy;
        stirField[k] = sx;
        stirField[k + 1] = sy;

        const m = Math.abs(sx) + Math.abs(sy);
        if (m > maxMag) maxMag = m;

        stirBytes[b] = Math.round((sx / 1.2 + 0.5) * 255);
        stirBytes[b + 1] = Math.round((sy / 1.2 + 0.5) * 255);
      }
    }

    if (maxMag > 0.001 || stirDirty) {
      if (!stirUploaded || !stirTexture.texture) {
        stirTexture.needsUpdate = true;
        stirUploaded = true;
      } else {
        gl.bindTexture(gl.TEXTURE_2D, stirTexture.texture);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RGBA, gl.UNSIGNED_BYTE, stirBytes);
      }
      stirDirty = maxMag > 0.001;
    }
  };

  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let ambientTime = 0;

  const tick = (now: number) => {
    rafId = window.requestAnimationFrame(tick);
    if (document.hidden) {
      lastTime = now;
      return;
    }
    const raw = (now - lastTime) / 1000;
    const dt = clamp(raw, 0.001, 0.033);
    lastTime = now;
    ambientTime += dt;
    if (!reducedMotion) elapsed += dt;

    // Adaptive resolution scaler: never trigger a resize flash mid-transition
    const isTransitioning = stops.length > 0 && Math.abs(targetIdx - currentIdx) > 0.02;
    const warmup = isSmallScreen ? 45 : 90;
    const frameBudget = isSmallScreen ? 0.024 : 0.026;
    if (!isTransitioning && raw < 0.2 && ++seenFrames > 20) {
      slowFrame = mix(slowFrame, raw, 0.06);
      if (seenFrames > warmup && slowFrame > frameBudget && dprScale > 0.55) {
        dprScale = Math.max(0.55, dprScale * 0.85);
        seenFrames = 0;
        resize(true);
      }
    }

    lenis?.raf(now);
    syncCallback?.();

    const isCompact = isSmallScreen || asp < 0.85;
    const colorAlpha = 1 - Math.exp(-(isCompact ? 8.5 : 3.5) * dt);
    const motionAlpha = 1 - Math.exp(-(isCompact ? 10.0 : 7.0) * dt);

    if (!reducedMotion && !pointerMoved) {
      pointerTargetX = Math.sin(elapsed * 0.5) * 0.35;
      pointerTargetY = Math.sin(elapsed * 0.37 + 1) * 0.25;
    }

    const ox = pointerX;
    const oy = pointerY;
    const ptrAlpha = reducedMotion ? 1 : 1 - Math.exp(-9.0 * dt);
    pointerX = mix(pointerX, pointerTargetX, ptrAlpha);
    pointerY = mix(pointerY, pointerTargetY, ptrAlpha);

    if (!reducedMotion && !isSmallScreen) {
      stepStir(dt, pointerMoved ? pointerX - ox : 0, pointerMoved ? pointerY - oy : 0);

      const hk = isHolding ? 1 : 0;
      holdV += ((hk - hold) * 26 - holdV * 9) * dt;
      hold = clamp(hold + holdV * dt, -0.05, 1.05);
    }

    currentScroll += (targetScroll - currentScroll) * motionAlpha;
    currentFocusY += (targetFocusY - currentFocusY) * motionAlpha;
    currentVelocity += (targetVelocity - currentVelocity) * motionAlpha;
    targetVelocity *= Math.exp(-8.0 * dt);

    let sA = 4;
    let sB = 4;
    let activeMix = 0;

    if (stops.length > 0) {
      // Match Kaigan's smooth 4.2 rate on all screens so 30fps mobile frames never jump ~25% at once
      const morphRate = 4.2;
      const diff = targetIdx - currentIdx;
      currentIdx += diff * (1 - Math.exp(-dt * morphRate));
      if (Math.abs(diff) < 0.0008) currentIdx = targetIdx;

      const i = Math.min(Math.floor(currentIdx), stops.length - 1);
      const j = Math.min(i + 1, stops.length - 1);
      const stopA = stops[i];
      const stopB = stops[j];
      sA = stopA.scene;
      sB = stopB.scene;
      activeMix = i === j ? 0 : currentIdx - i;

      lerpColor(targetAccent, stopA.color, stopB.color, ss(0.25, 0.8, activeMix));
    } else {
      if (discreteMorph < 1) {
        discreteMorph = Math.min(1, discreteMorph + dt * 1.15);
      }
      sA = sceneFrom;
      sB = sceneTo;
      activeMix = discreteMorph;
    }

    const cfgA = SCENE_CONFIG[sA] ?? SCENE_CONFIG[4];
    const cfgB = SCENE_CONFIG[sB] ?? SCENE_CONFIG[4];
    const pairA = paintPairs[sA] ?? paintPairs[4];
    const pairB = paintPairs[sB] ?? paintPairs[4];

    currentAccent.r += (targetAccent.r - currentAccent.r) * colorAlpha;
    currentAccent.g += (targetAccent.g - currentAccent.g) * colorAlpha;
    currentAccent.b += (targetAccent.b - currentAccent.b) * colorAlpha;

    // Kaigan camera dolly along -Z (shortened travel on small screens so it fits cleanly inside 100svh)
    const dollyLen = isCompact ? 3.2 : DOLLY_L;
    const go = -dollyLen * (activeMix < 1 ? mix(activeMix * activeMix * (3 - 2 * activeMix), activeMix, 0.25) : 1);
    const q = reducedMotion || isSmallScreen ? 0 : 1;
    const sx = (pointerX * 0.42 + Math.sin(elapsed * 0.23) * 0.16) * q;
    const sy = (pointerY * 0.24 + Math.sin(elapsed * 0.31 + 1) * 0.09) * q;
    const yaw = hold * 0.74 * holdDir;
    const pit = hold * 0.2;
    const camDist = PIVOT + hold * 3.2;

    const ex = Math.sin(yaw) * Math.cos(pit) * camDist + sx;
    const ey = Math.sin(pit) * camDist + sy;
    const ez = go - PIVOT + Math.cos(yaw) * Math.cos(pit) * camDist;
    writeLookAt(viewMatrix, ex, ey, ez, sx * 0.12, sy * 0.12, go - PIVOT);

    backdropUniforms.uTime.value = ambientTime;
    backdropUniforms.uScroll.value = currentScroll;
    backdropUniforms.uVelocity.value = currentVelocity;
    backdropUniforms.uFocusY.value = currentFocusY;
    backdropUniforms.uColorA.value = pairA.color.texture;
    backdropUniforms.uColorB.value = pairB.color.texture;
    backdropUniforms.uMix.value = activeMix;
    const finaleW = mix(sA === 5 ? 1 : 0, sB === 5 ? 1 : 0, ss(0.15, 0.85, activeMix));
    backdropUniforms.uFinale.value = finaleW;

    strokeUniforms.uColorA.value = pairA.color.texture;
    strokeUniforms.uFlowA.value = pairA.flow.texture;
    strokeUniforms.uColorB.value = pairB.color.texture;
    strokeUniforms.uFlowB.value = pairB.flow.texture;
    strokeUniforms.uParamsA.value = cfgA.P;
    strokeUniforms.uParamsB.value = cfgB.P;
    strokeUniforms.uTime.value = elapsed;
    strokeUniforms.uAmbientTime.value = ambientTime;
    strokeUniforms.uFinale.value = finaleW;
    strokeUniforms.uHomePair.value[0] = sA === 6 ? 1 : 0;
    strokeUniforms.uHomePair.value[1] = sB === 6 ? 1 : 0;
    strokeUniforms.uHomePair.value[0] = sA === 6 ? 1 : 0;
    strokeUniforms.uHomePair.value[1] = sB === 6 ? 1 : 0;
    strokeUniforms.uL.value = dollyLen;
    strokeUniforms.uMix.value = activeMix;
    // Calm staggered cross-dissolve on compact/portrait viewports (even if resized from desktop)
    strokeUniforms.uSpin.value = isCompact ? 0 : cfgA.spin;
    strokeUniforms.uTurb.value = isCompact ? 0 : cfgA.turb;
    strokeUniforms.uVelocity.value = isCompact ? 0 : currentVelocity;
    strokeUniforms.uAmbientAmp.value = isCompact ? 0 : 1;
    backdropUniforms.uAmbientAmp.value = isCompact ? 0 : 1;

    renderer.render({ scene: backdropMesh });
    renderer.render({ scene: strokeMesh, clear: false });
  };

  rafId = window.requestAnimationFrame(tick);

  return {
    setAccent(hex: string) {
      safeSetColor(targetAccent, hex);
      if (reducedMotion) currentAccent.copy(targetAccent);
    },
    setFocus(progress: number, velocity: number | undefined, focusY: number) {
      targetScroll = clamp(progress);
      targetFocusY = clamp(focusY);
      if (typeof velocity === 'number') targetVelocity = velocity;
      if (reducedMotion) {
        currentScroll = targetScroll;
        currentFocusY = targetFocusY;
      }
    },
    setScene(sceneIndex: number, accentHex?: string) {
      const clamped = Math.max(0, Math.min(SCENE_COUNT - 1, Math.round(sceneIndex)));
      if (accentHex) {
        safeSetColor(targetAccent, accentHex);
        if (reducedMotion) currentAccent.copy(targetAccent);
      }
      if (stops.length > 0) return;
      if (clamped === sceneTo) return;
      const effectiveScene = discreteMorph >= 0.5 ? sceneTo : sceneFrom;
      sceneFrom = effectiveScene;
      sceneTo = clamped;
      discreteMorph = reducedMotion ? 1 : 0;
    },
    setStops(nextStops: StageStop[]) {
      stops = nextStops.map((s) => {
        const c = new Color('#38bdf8');
        safeSetColor(c, s.accent);
        return { scene: Math.max(0, Math.min(SCENE_COUNT - 1, Math.round(s.scene))), color: c };
      });
      if (stops.length > 0) {
        targetIdx = clamp(targetIdx, 0, stops.length - 1);
        currentIdx = targetIdx;
        const first = stops[Math.floor(currentIdx)];
        targetAccent.copy(first.color);
        currentAccent.copy(first.color);
      }
    },
    setPlateProgress(plateFloat: number, scrollProgress: number, focusY: number) {
      targetScroll = clamp(scrollProgress);
      targetFocusY = clamp(focusY);
      if (stops.length > 0) {
        targetIdx = clamp(plateFloat, 0, stops.length - 1);
      }
      if (reducedMotion) {
        currentScroll = targetScroll;
        currentFocusY = targetFocusY;
      }
    },
    setSyncCallback(cb: (() => void) | null) {
      syncCallback = cb;
      cb?.();
    },
    scrollTo(target: HTMLElement) {
      if (lenis) {
        lenis.scrollTo(target, { immediate: true });
      } else {
        target.scrollIntoView({ behavior: 'instant', block: 'center' });
      }
      syncCallback?.();
    },
    destroy() {
      syncCallback = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(pressTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onNativeScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointerup', endPress);
      window.removeEventListener('pointercancel', endPress);
      window.removeEventListener('blur', endPress);
      lenis?.destroy();
      lenis = null;
      paintPairs.forEach((pair) => {
        deleteTarget(gl, pair.color);
        deleteTarget(gl, pair.flow);
      });
      paintPairs = [];
      deleteTarget(gl, brushTarget);
      if (stirTexture.texture) gl.deleteTexture(stirTexture.texture);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}
