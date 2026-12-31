import { Renderer, Program, Mesh, Triangle, Color } from 'ogl';
import Lenis from 'lenis';

export interface WallStage {
  setAccent: (hex: string) => void;
  setFocus: (progress: number, velocity: number | undefined, focusY: number) => void;
  destroy: () => void;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uAccent;
  uniform float uScroll;
  uniform float uVelocity;
  uniform float uFocusY;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    // Clamped velocity warp so fast flicks bend the pools without blowing out contrast
    float warpAmt = clamp(uVelocity * 0.012, -0.14, 0.14);
    p.x += sin(p.y * 3.2 + uTime * 0.45) * warpAmt;
    p.y += cos(p.x * 2.6 - uTime * 0.35) * (warpAmt * 0.65);

    // Primary pool tracks the active plate's vertical center
    float focusOffsetY = (0.5 - clamp(uFocusY, 0.0, 1.0)) * 0.75;
    vec2 primaryPos = vec2(
      sin(uTime * 0.22 + uScroll * 3.14159) * 0.26 * aspect,
      focusOffsetY + cos(uTime * 0.17) * 0.08
    );
    float primaryPool = smoothstep(1.15, 0.04, length(p - primaryPos));

    // Secondary pool drifts opposite to scroll progress for depth
    vec2 secondaryPos = vec2(
      cos(uTime * 0.16 - uScroll * 4.2) * 0.38 * aspect,
      0.42 - uScroll * 0.85 + sin(uTime * 0.21) * 0.1
    );
    float secondaryPool = smoothstep(1.35, 0.08, length(p - secondaryPos));

    vec3 base = vec3(0.024, 0.031, 0.052);
    vec3 rim = uAccent;

    float lightMix = clamp(primaryPool * 0.42 + secondaryPool * 0.22, 0.0, 0.62);
    vec3 color = mix(base, rim * 0.36, lightMix);

    // Subtle grain to break up 8-bit banding on dark gradients
    float grain = (hash(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.022;
    color += grain;

    gl_FragColor = vec4(max(color, 0.0), 1.0);
  }
`;

export function createWallStage(container: HTMLElement): WallStage {
  const renderer = new Renderer({
    alpha: false,
    antialias: false,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  });
  const gl = renderer.gl;
  gl.clearColor(0.024, 0.031, 0.052, 1);

  container.innerHTML = '';
  container.appendChild(gl.canvas);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const currentAccent = new Color('#38bdf8');
  const targetAccent = new Color('#38bdf8');

  let targetScroll = 0;
  let currentScroll = 0;
  let targetVelocity = 0;
  let currentVelocity = 0;
  let targetFocusY = 0.5;
  let currentFocusY = 0.5;

  const program = new Program(gl, {
    vertex: VERTEX_SHADER,
    fragment: FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uResolution: { value: [1, 1] },
      uAccent: { value: [currentAccent.r, currentAccent.g, currentAccent.b] },
      uScroll: { value: 0 },
      uVelocity: { value: 0 },
      uFocusY: { value: 0.5 },
    },
  });

  const geometry = new Triangle(gl);
  const mesh = new Mesh(gl, { geometry, program });

  const resize = () => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    program.uniforms.uResolution.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  };
  resize();
  window.addEventListener('resize', resize);

  const lenis = reducedMotion ? null : new Lenis({ smoothWheel: true });

  const onLenisScroll = (e: { progress?: number; velocity?: number }) => {
    if (typeof e.progress === 'number') targetScroll = e.progress;
    if (typeof e.velocity === 'number') targetVelocity = e.velocity;
  };
  lenis?.on('scroll', onLenisScroll);

  const onFallbackScroll = () => {
    if (lenis) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    targetScroll = window.scrollY / maxScroll;
  };
  window.addEventListener('scroll', onFallbackScroll, { passive: true });

  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  const tick = (now: number) => {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (!reducedMotion) {
      elapsed += dt;
      lenis?.raf(now);
      if (lenis) {
        targetScroll = lenis.progress;
        targetVelocity = lenis.velocity;
      }
    }

    const accentLerp = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.5);
    const motionLerp = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.0);

    currentAccent.r += (targetAccent.r - currentAccent.r) * accentLerp;
    currentAccent.g += (targetAccent.g - currentAccent.g) * accentLerp;
    currentAccent.b += (targetAccent.b - currentAccent.b) * accentLerp;

    currentScroll += (targetScroll - currentScroll) * motionLerp;
    currentVelocity += (targetVelocity - currentVelocity) * motionLerp;
    currentFocusY += (targetFocusY - currentFocusY) * motionLerp;

    // Decay velocity back toward 0 when Lenis stops emitting
    targetVelocity *= Math.exp(-dt * 8.0);

    program.uniforms.uTime.value = elapsed;
    program.uniforms.uAccent.value = [currentAccent.r, currentAccent.g, currentAccent.b];
    program.uniforms.uScroll.value = currentScroll;
    program.uniforms.uVelocity.value = currentVelocity;
    program.uniforms.uFocusY.value = currentFocusY;

    renderer.render({ scene: mesh });
    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);

  return {
    setAccent(hex: string) {
      try {
        targetAccent.set(hex);
      } catch {
        targetAccent.set('#38bdf8');
      }
    },
    setFocus(progress: number, velocity: number | undefined, focusY: number) {
      targetScroll = Math.min(1, Math.max(0, progress));
      if (typeof velocity === 'number') targetVelocity = velocity;
      targetFocusY = Math.min(1, Math.max(0, focusY));
    },
    destroy() {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onFallbackScroll);
      lenis?.off('scroll', onLenisScroll);
      lenis?.destroy();
      const loseContext = gl.getExtension('WEBGL_lose_context');
      loseContext?.loseContext();
      if (gl.canvas.parentNode === container) {
        container.removeChild(gl.canvas);
      }
    },
  };
}