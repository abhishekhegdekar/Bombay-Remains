import type { GraphicsQuality } from '../storage/save';

/**
 * Picks the graphics level for the device the game is opened on for the first time: a short timed
 * drawing test, tempered by what the browser says about memory and the kind of screen. It errs on
 * the careful side, because a level that is a little plain is better than one that stutters, and
 * the player can always choose for themselves. (PerfWatch still steps down in play if it was wrong.)
 */
export interface DeviceFacts {
  /** The graphics chip's name, as far as the browser tells. */
  gpu: string;
  /** Milliseconds for the test picture, or null when it could not be drawn. */
  probeMs: number | null;
  /** Gigabytes, rounded down by the browser (at most 8 or so); undefined where it doesn't say. */
  memory?: number;
  cores?: number;
  /** A phone or a tablet. */
  touch: boolean;
}

/** Drivers that draw on the processor: anything but Low crawls on them. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Probe times that still leave room for each level (see probe): measured cost of the test, ms. */
export const PROBE_HIGH = 14;
export const PROBE_HIGH_TOUCH = 7;
export const PROBE_MEDIUM = 45;

export function qualityFor(d: DeviceFacts): GraphicsQuality {
  if (SOFTWARE.test(d.gpu) || d.probeMs === null) return 'low';
  if (d.memory !== undefined && d.memory <= 2) return 'low';
  if (d.probeMs > PROBE_MEDIUM) return 'low';
  // A 3 or 4 GB phone keeps too little free for High's extra textures and shadow maps.
  const tight = (d.memory !== undefined && d.memory <= 4 && d.touch) || (d.cores !== undefined && d.cores <= 2);
  if (tight) return 'medium';
  return d.probeMs <= (d.touch ? PROBE_HIGH_TOUCH : PROBE_HIGH) ? 'high' : 'medium';
}

/** How many dressed people to keep ready (see bodyCache.ts): fewer where memory is short. */
export function bodiesFor(memory: number | undefined, touch: boolean): number {
  if (memory !== undefined && memory <= 2) return 12;
  if (memory !== undefined && memory <= 4) return 24;
  return touch ? 32 : 48;
}

const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.0-1.0,0.0,1.0);}';
/** A pixel about as dear as a lit, textured one several layers deep: 96 rounds of plain arithmetic. */
const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform float s;
void main(){
  vec4 v=vec4(gl_FragCoord.xy*0.001+s,0.3,0.7);
  for(int i=0;i<96;i++){v=fract(v.yzwx*1.37+v*v.wxyz*0.61+0.13);}
  o=v;
}`;
const SIZE = 1024;

/** Reads the device. Takes about a tenth of a second, once; its drawing context is let go at once. */
export function readDevice(): DeviceFacts {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const facts: DeviceFacts = { gpu: '', probeMs: null, memory: nav.deviceMemory, cores: nav.hardwareConcurrency, touch: matchMedia('(pointer: coarse)').matches };
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) return facts;
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    facts.gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    if (!SOFTWARE.test(facts.gpu)) facts.probeMs = probe(gl);
  } catch {
    // Whatever went wrong, Low is the safe answer.
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return facts;
}

function probe(gl: WebGL2RenderingContext): number | null {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const at = gl.getUniformLocation(prog, 's');
  const px = new Uint8Array(4);
  const draw = (size: number, k: number): number => {
    gl.viewport(0, 0, size, size);
    gl.uniform1f(at, k * 0.01);
    const t = performance.now();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Reading one pixel back waits until the picture is really finished.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return performance.now() - t;
  };
  // A small one first: it warms the driver up, and stops the test early on a very slow chip.
  draw(64, 0);
  const small = draw(SIZE / 8, 1);
  if (small * 64 > 1500) return small * 64;
  let best = Infinity;
  const t0 = performance.now();
  // A resting chip speeds up once it has work, so the quickest of a few counts.
  for (let i = 0; i < 12 && performance.now() - t0 < 140; i++) best = Math.min(best, draw(SIZE, i + 2));
  return best;
}
