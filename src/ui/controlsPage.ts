import { GLYPHS, type PadButton, type PadFamily } from '../core/gamepad';
import { CONTROLS, howTo, type Control, type Device } from '../data/controls';
import { t } from '../i18n';

/** Draws the Controls screen and the card before a walk from data/controls.ts. */

const STICKS: Record<string, string> = { lstick: 'Left stick', rstick: 'Right stick' };

/** The words of one control, with its keys and buttons drawn as keys and buttons. */
export function writeHow(into: HTMLElement, text: string, d: Device): void {
  into.textContent = '';
  const fam: PadFamily = d === 'playstation' ? 'playstation' : 'xbox';
  for (const bit of t(text).split(/(\[[^\]]+\]|\{[a-z]+\})/)) {
    if (!bit) continue;
    if (bit[0] === '[') {
      const k = document.createElement('kbd');
      k.textContent = bit.slice(1, -1);
      into.append(k);
    } else if (bit[0] === '{') {
      const id = bit.slice(1, -1);
      const b = document.createElement('span');
      b.className = `pbtn pbtn-${id} is-${fam}`;
      b.textContent = STICKS[id] ? t(STICKS[id]) : GLYPHS[fam][id as PadButton] ?? id;
      into.append(b);
    } else into.append(bit);
  }
}

export function controlRow(c: Control, d: Device): HTMLElement | null {
  const how = howTo(c, d);
  if (!how) return null;
  const row = document.createElement('div');
  row.className = 'ctl-row';
  const name = document.createElement('b');
  name.textContent = t(c.does);
  const say = document.createElement('span');
  say.className = 'ctl-how';
  writeHow(say, how, d);
  row.append(name, say);
  if (c.note) {
    const note = document.createElement('small');
    note.textContent = t(c.note);
    row.append(note);
  }
  return row;
}

/** One device's page: its picture, then every control under its heading. */
export function drawControls(body: HTMLElement, d: Device): void {
  body.textContent = '';
  if (d === 'xbox' || d === 'playstation') {
    const pic = document.createElement('div');
    pic.className = 'ctl-pic';
    pic.innerHTML = padPicture(d);
    body.append(pic);
  }
  const grid = document.createElement('div');
  grid.className = 'ctl-grid';
  for (const g of CONTROLS) {
    const col = document.createElement('div');
    col.className = 'ctl-col';
    const h = document.createElement('h3');
    h.textContent = t(g.title);
    col.append(h);
    for (const c of g.list) {
      const row = controlRow(c, d);
      if (row) col.append(row);
    }
    grid.append(col);
  }
  body.append(grid);
}

/** A controller seen from the front, with what each part does on foot written beside it. */
function padPicture(fam: PadFamily): string {
  const G = GLYPHS[fam];
  const ps = fam === 'playstation';
  // The two layouts differ in where the left stick and the d-pad sit.
  const at = ps
    ? { ls: [268, 172], dpad: [216, 116], rs: [372, 172], face: [424, 116] }
    : { ls: [216, 116], dpad: [268, 172], rs: [372, 172], face: [424, 116] };
  const colours: Record<string, string> = ps ? { a: '#8fb6ff', b: '#ff8a8a', x: '#f0a0dc', y: '#5fd8b8' } : { a: '#6ccf6a', b: '#f0685a', x: '#6fc3ff', y: '#f2c230' };
  const face = (id: 'a' | 'b' | 'x' | 'y', dx: number, dy: number): string => {
    const [x, y] = [at.face[0]! + dx, at.face[1]! + dy];
    return `<circle cx="${x}" cy="${y}" r="12.5" fill="#14171b" stroke="${colours[id]}" stroke-width="2.2"/><text x="${x}" y="${y + 5}" class="pp-g" fill="${colours[id]}">${G[id]}</text>`;
  };
  const stick = (id: 'ls' | 'rs'): string => {
    const [x, y] = at[id] as [number, number];
    return `<circle cx="${x}" cy="${y}" r="27" fill="#0f1215" stroke="#3d444c" stroke-width="2"/><circle cx="${x}" cy="${y}" r="18" fill="#2a3037" stroke="#59626c" stroke-width="2"/><text x="${x}" y="${y + 4}" class="pp-s">${G[id]}</text>`;
  };
  const [dx, dy] = at.dpad as [number, number];
  // The words beside it: where each line starts on the controller, and its row at the side.
  const words: Array<[side: 'l' | 'r', from: [number, number], row: number, name: string, text: string]> = [
    ['l', [226, 40], 0, G.lt, 'Sneak while held'],
    ['l', [222, 60], 1, G.lb, 'Throw a stone'],
    ['l', at.ls as [number, number], ps ? 4 : 2, 'Left stick', 'Walk'],
    ['l', at.dpad as [number, number], ps ? 2 : 4, 'D-pad', '↑ Sheru stay · ← reload'],
    ['r', [414, 40], 0, G.rt, 'Fire'],
    ['r', [418, 60], 1, G.rb, 'Swing'],
    ['r', [at.face[0]!, at.face[1]! - 26], 2, G.y, 'Send Sheru'],
    ['r', [at.face[0]! + 26, at.face[1]!], 3, G.b, 'Sneak on, off'],
    ['r', [at.face[0]!, at.face[1]! + 26], 4, G.a, 'Dodge'],
    ['r', at.rs as [number, number], 5, 'Right stick', 'Move the camera'],
  ];
  const rows = words.map(([side, from, row, name, text]) => {
    const y = 34 + row * 38;
    const l = side === 'l';
    const x = l ? 150 : 490;
    return `<path d="M${x} ${y}H${l ? 166 : 474}L${from[0]} ${from[1]}" class="pp-l"/><text x="${l ? 144 : 496}" y="${y - 2}" class="pp-n" text-anchor="${l ? 'end' : 'start'}">${t(name)}</text><text x="${l ? 144 : 496}" y="${y + 12}" class="pp-t" text-anchor="${l ? 'end' : 'start'}">${t(text)}</text>`;
  }).join('');
  const body = ps
    ? 'M214 58C180 62 164 88 156 132 148 178 144 232 168 244 192 254 206 214 226 202 246 192 394 192 414 202 434 214 448 254 472 244 496 232 492 178 484 132 476 88 460 62 426 58 400 54 240 54 214 58Z'
    : 'M222 58C186 58 170 82 160 126 148 178 142 236 168 246 194 254 208 220 230 208 252 198 388 198 410 208 432 220 446 254 472 246 498 236 492 178 480 126 470 82 454 58 418 58 392 52 248 52 222 58Z';
  const mid = ps
    ? `<rect x="272" y="72" width="96" height="58" rx="9" fill="#20262c" stroke="#3d444c" stroke-width="2"/><rect x="254" y="76" width="7" height="16" rx="3.5" fill="#59626c"/><rect x="379" y="76" width="7" height="16" rx="3.5" fill="#59626c"/>`
    : `<circle cx="320" cy="82" r="13" fill="#20262c" stroke="#59626c" stroke-width="2"/><circle cx="290" cy="116" r="7" fill="#20262c" stroke="#59626c" stroke-width="1.6"/><circle cx="350" cy="116" r="7" fill="#20262c" stroke="#59626c" stroke-width="1.6"/>`;
  return `<svg viewBox="0 0 640 262" role="img" aria-label="${ps ? 'PlayStation' : 'Xbox'} controller, and what each part does on foot">
<path d="M200 60C204 34 214 26 232 26 250 26 254 38 256 56ZM440 60C436 34 426 26 408 26 390 26 386 38 384 56Z" fill="#2a3037" stroke="#59626c" stroke-width="2"/>
<path d="${body}" fill="#191d22" stroke="#6a737d" stroke-width="2.6"/>${mid}
<path d="M${dx - 7} ${dy - 21}h14v14h14v14h-14v14h-14v-14h-14v-14h14z" fill="#2a3037" stroke="#59626c" stroke-width="2" stroke-linejoin="round"/>
${rows}${stick('ls')}${stick('rs')}${face('y', 0, -26)}${face('b', 26, 0)}${face('a', 0, 26)}${face('x', -26, 0)}</svg>`;
}
