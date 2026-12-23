import * as THREE from 'three';

/**
 * Everything on the dashboard that is drawn rather than modelled: the dials, the phone in its mount,
 * the radio's display and what the mirrors show. All of it shares one picture, so the whole dash is
 * one draw, and the picture is only redrawn when something on it has changed.
 */
/** The kind of road the mirrors look back on. */
export type Behind = 'city' | 'highway' | 'ghat' | 'coast';

export interface DashInfo {
  /** Road speed, km/h, and what the ride tops out at. */
  speed: number;
  topSpeed: number;
  /** 0..1, or null for a ride that never runs dry. */
  fuel: number | null;
  /** Knocks left before the ride gives out, and how many it takes in all. */
  body: number;
  bodyMax: number;
  /** The next place on the route, how far it is, and what it is. */
  next: string;
  nextKind: string;
  nextDistance: string;
  /** 0..1 along this drive, and where along it the checkpoint stands (null without one). */
  progress: number;
  mark: number | null;
  from: string;
  to: string;
  /** Top line of the phone: the clock, and how the network is doing. */
  clock: string;
  network: string;
  /** What the radio says. */
  radio: string;
  /** Total distance driven, for the odometer. */
  odometer: number;
}

export const NO_INFO: DashInfo = {
  speed: 0, topSpeed: 120, fuel: null, body: 3, bodyMax: 3, next: 'On the road', nextKind: 'Now', nextDistance: '', progress: 0, mark: null,
  from: '', to: '', clock: '', network: '', radio: 'FM 98.3', odometer: 0,
};

const W = 1024;
const H = 512;
/** Where each thing sits in the picture: x, y, width, height in pixels. */
export const REGION = {
  dials: [0, 0, 640, 256],
  phone: [736, 0, 288, 512],
  radio: [0, 256, 384, 96],
  mirror: [384, 256, 352, 128],
  small: [0, 352, 256, 160],
  badge: [256, 384, 128, 128],
} as const;
export type Region = keyof typeof REGION;

/** Where the needles turn, as a share of the dials' width and height, and how long they are (of the height). */
export const DIALS = {
  speed: { x: 0.27, y: 0.52, from: 2.25, to: -2.25, len: 0.31 },
  fuel: { x: 0.73, y: 0.52, from: 2.25, to: 0.55, len: 0.2 },
} as const;

const FONT = '"Inter", "Segoe UI", system-ui, sans-serif';

/** A flat piece of the dash showing one region of the picture, facing +z, `w` by `h` metres. */
export function screenPlane(region: Region, w: number, h: number, round = 0): THREE.BufferGeometry {
  const [x, y, rw, rh] = REGION[region];
  const shape = new THREE.Shape();
  const r = Math.max(1e-4, Math.min(w, h) * 0.5 * round);
  const [a, b] = [w / 2, h / 2];
  shape.moveTo(-a + r, -b);
  shape.lineTo(a - r, -b);
  shape.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false);
  shape.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
  shape.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false);
  shape.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ShapeGeometry(shape, round > 0 ? 6 : 1);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (x + (p.getX(i) / w + 0.5) * rw) / W, 1 - (y + (0.5 - p.getY(i) / h) * rh) / H);
  return g;
}

export class DashScreen {
  readonly material: THREE.MeshBasicMaterial;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private readonly texture: THREE.CanvasTexture | null = null;
  private shown = '';
  private wait = 0;
  private skyKey = '';
  private sky = { top: '#8fb4d8', low: '#dfe6ea', night: false, place: 'city' as Behind };

  constructor() {
    this.material = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material.map = this.texture;
  }

  /** What the mirrors show behind the ride. */
  setSky(top: THREE.ColorRepresentation, low: THREE.ColorRepresentation, night: boolean, place: Behind): void {
    this.sky = { top: new THREE.Color(top).getStyle(), low: new THREE.Color(low).getStyle(), night, place };
  }

  /** Redraws what has changed, a few times a second at most. */
  update(dt: number, info: DashInfo): void {
    this.wait -= dt;
    if (!this.ctx || !this.texture || this.wait > 0) return;
    const speed = Math.round(info.speed);
    const key = [speed, info.fuel === null ? '' : Math.round(info.fuel * 50), info.body, info.next, info.nextDistance, Math.round(info.progress * 200), info.clock, info.radio, Math.floor(info.odometer * 10)].join('|');
    const skyKey = `${this.sky.top}${this.sky.low}${this.sky.night}${this.sky.place}`;
    if (key === this.shown && skyKey === this.skyKey) return;
    this.wait = 0.25;
    const c = this.ctx;
    if (!this.shown || skyKey !== this.skyKey) this.mirror(c);
    this.shown = key;
    this.skyKey = skyKey;
    this.dials(c, info);
    this.radio(c, info);
    this.small(c, info);
    this.phone(c, info);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture?.dispose();
    this.material.dispose();
  }

  private clip(c: CanvasRenderingContext2D, r: Region, draw: (w: number, h: number) => void): void {
    const [x, y, w, h] = REGION[r];
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    draw(w, h);
    c.restore();
  }

  private text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'left', weight = 600, max?: number): void {
    c.font = `${weight} ${size}px ${FONT}`;
    c.fillStyle = colour;
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (max === undefined) c.fillText(s, x, y);
    else {
      // Long place names shrink to fit before they are squeezed.
      let z = size;
      while (z > size * 0.6 && c.measureText(s).width > max) c.font = `${weight} ${--z}px ${FONT}`;
      c.fillText(s, x, y, max);
    }
  }

  private dials(c: CanvasRenderingContext2D, info: DashInfo): void {
    this.clip(c, 'dials', (w, h) => {
      const back = c.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, '#0d0f12');
      back.addColorStop(1, '#1a1d22');
      c.fillStyle = back;
      c.fillRect(0, 0, w, h);
      const face = (x: number, y: number, r: number): void => {
        const g = c.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
        g.addColorStop(0, '#24282f');
        g.addColorStop(1, '#101216');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = 5;
        c.strokeStyle = '#8d949d';
        c.stroke();
        c.lineWidth = 1.5;
        c.strokeStyle = '#e4e8ec';
        c.stroke();
      };
      // An angle here is measured like the needles': 0 is straight up, positive to the left.
      const at = (x: number, y: number, a: number, r: number): [number, number] => [x - Math.sin(a) * r, y - Math.cos(a) * r];
      const S = DIALS.speed;
      const [sx, sy, sr] = [S.x * w, S.y * h, h * 0.44];
      face(sx, sy, sr);
      const max = Math.ceil(info.topSpeed / 20) * 20;
      for (let v = 0; v <= max; v += 5) {
        const a = S.from + ((S.to - S.from) * v) / max;
        const big = v % 20 === 0;
        const [x1, y1] = at(sx, sy, a, sr * 0.93);
        const [x2, y2] = at(sx, sy, a, sr * (big ? 0.8 : 0.87));
        c.lineWidth = big ? 3.5 : 1.6;
        c.strokeStyle = v / max > 0.82 ? '#ff6a4a' : '#e9edf1';
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
        if (big) {
          const [tx, ty] = at(sx, sy, a, sr * 0.63);
          this.text(c, String(v), tx, ty, 17, '#f0f3f6', 'center', 600);
        }
      }
      this.text(c, 'km/h', sx, sy + sr * 0.38, 13, '#9aa4ae', 'center', 500);
      this.text(c, String(Math.floor(info.odometer)).padStart(6, '0'), sx, sy + sr * 0.62, 15, '#cfd6dc', 'center', 600);
      const F = DIALS.fuel;
      const [fx, fy, fr] = [F.x * w, F.y * h, h * 0.44];
      face(fx, fy, fr);
      for (let i = 0; i <= 8; i++) {
        const a = F.from + ((F.to - F.from) * i) / 8;
        const [x1, y1] = at(fx, fy, a, fr * 0.92);
        const [x2, y2] = at(fx, fy, a, fr * (i % 4 ? 0.84 : 0.76));
        c.lineWidth = i % 4 ? 2 : 4;
        c.strokeStyle = i < 2 ? '#ff5a3a' : '#e9edf1';
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
      }
      const [ex, ey] = at(fx, fy, F.from, fr * 0.58);
      const [ux, uy] = at(fx, fy, F.to, fr * 0.58);
      this.text(c, 'E', ex, ey, 18, '#ff7a5a', 'center', 700);
      this.text(c, 'F', ux, uy, 18, '#f0f3f6', 'center', 700);
      // The right half of the dial: how the body is holding up, as bars, and the warning lamps.
      const hurt = info.bodyMax ? info.body / info.bodyMax : 1;
      const tone = hurt > 0.67 ? '#6fd58a' : hurt > 0.34 ? '#ffb83d' : '#ff5a3a';
      const n = Math.min(8, Math.max(1, info.bodyMax));
      const step = 60 / n;
      for (let i = 0; i < n; i++) {
        c.fillStyle = i < info.body ? tone : '#3a4048';
        c.fillRect(fx + fr * 0.2 + i * step, fy - 6, step - 4, 20);
      }
      this.text(c, 'BODY', fx + fr * 0.2, fy + 26, 13, '#9aa4ae', 'left', 600);
      const low = info.fuel !== null && info.fuel < 0.2;
      const lamp = (x: number, on: boolean, colour: string, label: string): void => {
        c.fillStyle = on ? colour : '#2c3138';
        c.beginPath();
        c.arc(x, h - 34, 9, 0, Math.PI * 2);
        c.fill();
        this.text(c, label, x, h - 14, 10, on ? '#f0f3f6' : '#59616a', 'center', 600);
      };
      lamp(w / 2 - 22, low, '#ffb020', 'FUEL');
      lamp(w / 2 + 22, hurt <= 0.34, '#ff4a30', 'ENG');
      this.text(c, String(Math.round(info.speed)), w / 2, h * 0.3, 40, '#ffffff', 'center', 700);
      this.text(c, 'km/h', w / 2, h * 0.3 + 30, 14, '#9aa4ae', 'center', 500);
    });
  }

  private radio(c: CanvasRenderingContext2D, info: DashInfo): void {
    this.clip(c, 'radio', (w, h) => {
      c.fillStyle = '#07202b';
      c.fillRect(0, 0, w, h);
      this.text(c, info.radio, 18, h / 2 + 2, 40, '#7fe3ff', 'left', 600, w - 130);
      for (let i = 0; i < 9; i++) {
        const k = 0.3 + 0.7 * Math.abs(Math.sin(i * 2.1 + info.odometer * 40));
        c.fillStyle = i > 6 ? '#ffb83d' : '#58c4e6';
        c.fillRect(w - 104 + i * 10, h - 20 - k * 52, 7, k * 52);
      }
    });
  }

  /** A small lit panel for autos and bikes: speed and fuel at a glance. */
  private small(c: CanvasRenderingContext2D, info: DashInfo): void {
    this.clip(c, 'small', (w, h) => {
      c.fillStyle = '#0e1a14';
      c.fillRect(0, 0, w, h);
      this.text(c, String(Math.round(info.speed)), w * 0.56, h * 0.4, 88, '#b6ffce', 'right', 700);
      this.text(c, 'km/h', w * 0.62, h * 0.5, 26, '#7fc79a', 'left', 500);
      const n = 8;
      const full = info.fuel === null ? n : Math.ceil(info.fuel * n);
      for (let i = 0; i < n; i++) {
        c.fillStyle = i < full ? (full <= 2 ? '#ff6a4a' : '#7fe08a') : '#25382c';
        c.fillRect(16 + i * 28.5, h - 40, 23, 24);
      }
    });
  }

  private phone(c: CanvasRenderingContext2D, info: DashInfo): void {
    this.clip(c, 'phone', (w, h) => {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#12202b');
      bg.addColorStop(1, '#0a1219');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      this.text(c, info.clock, 18, 20, 17, '#dfe8ee', 'left', 600);
      this.text(c, info.network, w - 18, 20, 14, '#8fa2b0', 'right', 600);
      // The next stop, in letters big enough to read at arm's length.
      this.text(c, info.nextKind.toUpperCase(), 18, 56, 18, '#ffc766', 'left', 700);
      this.text(c, info.next, 18, 88, 32, '#ffffff', 'left', 700, w - 36);
      this.text(c, info.nextDistance, 18, 136, 50, '#8df0b4', 'left', 700, w - 36);
      // The route: a road up the screen, driven part lit, with the stops on it.
      const [top, bottom] = [184, 338];
      const y = (k: number): number => bottom - (bottom - top) * k;
      const x = (k: number): number => 58 + Math.sin(k * 5.2 + 0.4) * 22;
      c.fillStyle = '#16303a';
      c.beginPath();
      c.roundRect(14, 164, w - 28, 194, 14);
      c.fill();
      const line = (a: number, b: number, colour: string, width: number): void => {
        c.strokeStyle = colour;
        c.lineWidth = width;
        c.lineCap = 'round';
        c.beginPath();
        for (let i = 0; i <= 24; i++) {
          const k = a + ((b - a) * i) / 24;
          if (i) c.lineTo(x(k), y(k));
          else c.moveTo(x(k), y(k));
        }
        c.stroke();
      };
      const p = Math.max(0, Math.min(1, info.progress));
      line(0, 1, '#3d5a66', 11);
      if (p > 0.005) line(0, p, '#5fd9ff', 11);
      const dot = (k: number, colour: string, r: number): void => {
        c.fillStyle = colour;
        c.beginPath();
        c.arc(x(k), y(k), r, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = '#0c161d';
        c.stroke();
      };
      dot(1, '#ff6a4a', 11);
      this.text(c, info.to, 104, y(1) + 2, 19, '#f2f6f8', 'left', 600, w - 128);
      if (info.mark !== null) {
        dot(info.mark, p >= info.mark ? '#8df0b4' : '#ffc766', 9);
        this.text(c, p >= info.mark ? 'Checkpoint reached' : 'Checkpoint', 104, y(info.mark), 17, '#ffd99a', 'left', 600, w - 128);
      }
      this.text(c, info.from, 104, y(0) - 2, 17, '#8fa2b0', 'left', 500, w - 128);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(x(p), y(p) - 14);
      c.lineTo(x(p) + 10, y(p) + 10);
      c.lineTo(x(p), y(p) + 4);
      c.lineTo(x(p) - 10, y(p) + 10);
      c.closePath();
      c.fill();
      // The ride itself: speed, fuel and what is left of the body.
      const tile = (tx: number, tw: number, label: string, value: string, k: number | null, colour: string): void => {
        c.fillStyle = '#152430';
        c.beginPath();
        c.roundRect(tx, 374, tw, 120, 12);
        c.fill();
        this.text(c, label, tx + tw / 2, 394, 14, '#8fa2b0', 'center', 600);
        this.text(c, value, tx + tw / 2, 428, 31, '#ffffff', 'center', 700, tw - 12);
        if (k === null) return;
        c.fillStyle = '#2b3d49';
        c.fillRect(tx + 10, 464, tw - 20, 14);
        c.fillStyle = colour;
        c.fillRect(tx + 10, 464, (tw - 20) * Math.max(0, Math.min(1, k)), 14);
      };
      const tone = (k: number): string => (k > 0.55 ? '#6fd58a' : k > 0.25 ? '#ffb83d' : '#ff5a3a');
      const hurt = info.bodyMax ? info.body / info.bodyMax : 1;
      tile(14, 82, 'KM/H', String(Math.round(info.speed)), info.speed / Math.max(1, info.topSpeed), '#5fd9ff');
      tile(103, 82, 'FUEL', info.fuel === null ? 'Full' : `${Math.round(info.fuel * 100)}%`, info.fuel ?? 1, tone(info.fuel ?? 1));
      tile(192, 82, 'BODY', `${info.body}/${info.bodyMax}`, hurt, tone(hurt));
    });
  }

  /** The road behind, as a mirror shows it: sky, haze, and a road running off to a point. */
  private mirror(c: CanvasRenderingContext2D): void {
    this.clip(c, 'mirror', (w, h) => {
      const night = this.sky.night;
      const g = c.createLinearGradient(0, 0, 0, h * 0.55);
      g.addColorStop(0, this.sky.top);
      g.addColorStop(1, this.sky.low);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      if (night) {
        // A mirror at night is mostly dark, with only the haze low down.
        c.fillStyle = 'rgba(6,9,18,0.72)';
        c.fillRect(0, 0, w, h);
      }
      const mid = h * 0.52;
      behind(c, w, h, mid, this.sky.place, night);
      c.fillStyle = night ? '#1d2230' : '#54505a';
      c.beginPath();
      c.moveTo(w / 2 - 3, mid);
      c.lineTo(w / 2 + 3, mid);
      c.lineTo(w * 0.86, h);
      c.lineTo(w * 0.14, h);
      c.closePath();
      c.fill();
      c.fillStyle = night ? '#7d8596' : '#e8e2d2';
      for (let i = 0; i < 5; i++) {
        const k = (i + 0.4) / 5;
        const y0 = mid + (h - mid) * k * k;
        const y1 = mid + (h - mid) * (k + 0.09) ** 2;
        c.fillRect(w / 2 - 1 - k * 3, y0, 2 + k * 6, y1 - y0);
      }
      // The glass itself darkens to its edges.
      const e = c.createLinearGradient(0, 0, w, 0);
      e.addColorStop(0, 'rgba(8,12,18,0.45)');
      e.addColorStop(0.2, 'rgba(8,12,18,0.05)');
      e.addColorStop(0.8, 'rgba(8,12,18,0.05)');
      e.addColorStop(1, 'rgba(8,12,18,0.45)');
      c.fillStyle = e;
      c.fillRect(0, 0, w, h);
    });
  }
}

/** What lies either side of the road behind: the same kind of place as the one ahead. */
function behind(c: CanvasRenderingContext2D, w: number, h: number, mid: number, place: Behind, night: boolean): void {
  const tone = (day: string, dark: string): string => (night ? dark : day);
  const poly = (col: string, ...pts: Array<[number, number]>): void => {
    c.fillStyle = col;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  };
  const cx = w / 2;
  // Hills far off, but for the city.
  if (place !== 'city') {
    c.fillStyle = tone('rgba(110,126,120,0.55)', '#10172a');
    c.beginPath();
    c.moveTo(0, mid);
    for (let x = 0; x <= w; x += 8) c.lineTo(x, mid - 9 - 8 * Math.sin(x * 0.021 + 1) - 4 * Math.sin(x * 0.053));
    c.lineTo(w, mid);
    c.fill();
  }
  c.fillStyle = tone(place === 'city' ? '#77726c' : place === 'ghat' ? '#667052' : '#6f7a4e', '#141a26');
  c.fillRect(0, mid, w, h - mid);
  if (place === 'coast') {
    // The sea on the left, a strip of sand along it.
    poly(tone('#4f9aa6', '#101c33'), [0, mid - 1], [cx - 4, mid - 1], [0, h * 0.8]);
    poly(tone('#cdbb92', '#232838'), [cx - 4, mid - 1], [0, h * 0.8], [0, h], [w * 0.1, h]);
  } else if (place === 'ghat') {
    // The cliff on the left, the drop beyond a rail on the right.
    poly(tone('#75695f', '#121623'), [0, 0], [w * 0.2, h * 0.02], [cx - 5, mid - 3], [cx - 5, mid], [0, h * 0.78]);
    poly(tone('#8d8073', '#181d2c'), [0, h * 0.3], [cx - 5, mid - 2], [0, h * 0.42]);
    poly(tone('#5b6b4c', '#0f1420'), [cx + 5, mid], [w, h * 0.62], [w, h * 0.5], [cx + 5, mid - 2]);
    poly(tone('#dcdcd6', '#3a4152'), [cx + 6, mid], [w, h * 0.7], [w, h * 0.76], [cx + 6, mid + 1]);
  }
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1;
    const near = 1 - i / 26;
    if (place === 'ghat' || (place === 'coast' && s < 0 && i % 4)) continue;
    const x = cx + s * (12 + near * near * w * 0.6);
    const size = 5 + near * near * 46;
    if (place === 'city') {
      // Two rows of flats, their windows lit after dark.
      const [bw, bh] = [size * 1.1, size * (1.5 + ((i * 7) % 5) * 0.16)];
      c.fillStyle = tone(['#a89a86', '#8d9a9a', '#b08d78', '#8a8698'][i % 4]!, ['#161b2b', '#1a1f30', '#141827'][i % 3]!);
      c.fillRect(x - bw / 2, mid - bh, bw, bh + 2);
      if (size > 10) for (let k = 0; k < 6; k++) {
        c.fillStyle = night && (i * 5 + k * 3) % 4 === 0 ? '#e8c078' : tone('rgba(50,60,74,0.7)', '#0d1220');
        c.fillRect(x - bw * 0.3 + (k % 2) * bw * 0.36, mid - bh * (0.88 - Math.floor(k / 2) * 0.27), bw * 0.2, bh * 0.12);
      }
      continue;
    }
    // Trees: a trunk and a round crown, or a palm by the sea.
    c.fillStyle = tone('#5a4636', '#0c101a');
    const tall = place === 'coast' && s < 0 ? 1.3 : 0.75;
    c.fillRect(x - size * 0.05, mid - size * tall, size * 0.1, size * tall + 1);
    c.fillStyle = tone(['#4d6a3c', '#5a7542', '#456038'][i % 3]!, ['#0e1622', '#111a26'][i % 2]!);
    c.beginPath();
    if (tall > 1) {
      for (let k = 0; k < 6; k++) {
        const a = Math.PI + (k / 5) * Math.PI;
        c.moveTo(x, mid - size * tall);
        c.quadraticCurveTo(x + Math.cos(a) * size * 0.35, mid - size * (tall + 0.25), x + Math.cos(a) * size * 0.6, mid - size * (tall - 0.12 + Math.sin(a) * -0.05));
        c.lineTo(x, mid - size * (tall - 0.08));
      }
    } else {
      c.ellipse(x, mid - size * 0.95, size * 0.62, size * 0.38, 0, 0, Math.PI * 2);
      c.ellipse(x + size * 0.2, mid - size * 1.15, size * 0.36, size * 0.26, 0, 0, Math.PI * 2);
    }
    c.fill();
  }
}
