import * as THREE from 'three';
import type { PropKit } from './stopProps';
import { Surf } from './surfaces';

/**
 * The papers in the story, on a camp table to be read: the form out of the white lorry, and what the
 * family picked up about the Nerina on the road.
 */

type Pen = CanvasRenderingContext2D;
/** Where the table stands: off to the side of the yard, out of everybody's way. */
const [X, Z] = [-13, 13];
const PRINT = 'Inter, Arial, sans-serif';
const HAND = 'italic 500 40px Georgia, serif';
const INK = '#23262b';
const BLUE = '#2a4a92';
const RED = '#b0301f';

function table(k: PropKit, width: number): void {
  const { b } = k;
  b.surface = Surf.Wood;
  for (let i = 0; i < 5; i++) b.rbox(width, 0.04, 0.17, X, 0.74, Z - 0.36 + i * 0.18, i % 2 ? '#7a5a38' : '#86643e', 0.006, 1);
  const side = width / 2 - 0.09;
  for (const [dx, dz] of [[-side, -0.34], [side, -0.34], [-side, 0.34], [side, 0.34]] as const) b.box(0.07, 0.74, 0.07, X + dx, 0.37, Z + dz, '#5a4028');
  b.surface = Surf.Generic;
  k.hold(X, Z, width / 2 + 0.05, 0.5, 'table');
  if (k.dark) k.lamp(X - 0.5, 1.7, Z + 0.1, '#ffc27a', 5);
}

/** A sheet of paper lying on the table, written on by `write`; null where there is nothing to draw with. */
function sheet(x: number, z: number, turn: number, colour: string, write: (g: Pen) => void, w = 0.3, h = 0.41): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 700];
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = colour;
  g.fillRect(0, 0, 512, 700);
  write(g);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map }));
  paper.position.set(x, 0.777, z);
  paper.rotation.y = turn;
  paper.receiveShadow = true;
  return paper;
}

const say = (g: Pen, text: string, x: number, y: number, font: string, colour: string): void => {
  g.font = font;
  g.fillStyle = colour;
  g.fillText(text, x, y);
};
const rule = (g: Pen, y: number, colour: string, thick = 2, x = 40, w = 432): void => {
  g.fillStyle = colour;
  g.fillRect(x, y, w, thick);
};

/** The form that was on the table in the white lorry, on its clipboard; `filled` in by the Major afterwards. */
export function form(k: PropKit, filled: boolean): void {
  const { b } = k;
  table(k, 1.5);
  b.surface = Surf.Wood;
  b.rbox(0.34, 0.012, 0.47, X, 0.768, Z, '#6a4a2a', 0.004, 1);
  b.surface = Surf.None;
  b.rbox(0.13, 0.022, 0.035, X, 0.785, Z - 0.21, '#aeb4b8', 0.006, 1);
  b.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.15, 8).rotateX(Math.PI / 2), '#22345a', X + 0.23, 0.768, Z + 0.05, 0, 0.3, 0);
  b.surface = Surf.Generic;
  const paper = sheet(X, Z + 0.012, 0, '#f1ede0', (g) => {
    say(g, 'OBSERVATION RECORD', 44, 92, `700 30px ${PRINT}`, INK);
    rule(g, 108, INK, 4, 44, 424);
    const rows = [['STATION', 'Three'], ['POPULATION', '412'], ['TIME TO FAILURE', filled ? 'NEVER' : '']] as const;
    for (const [i, [label, value]] of rows.entries()) {
      const y = 176 + i * 158;
      say(g, label, 44, y, `600 25px ${PRINT}`, '#5b5f66');
      rule(g, y + 92, '#8d9096', 3, 44, 424);
      // What the machine did not print: a neat blue hand, and the Major's square one in black.
      if (i === 2) say(g, value, 54, y + 78, '800 84px "Arial Narrow", Arial, sans-serif', '#15171a');
      else say(g, value, 54, y + 78, 'italic 500 62px Georgia, serif', BLUE);
    }
  });
  if (paper) k.add(paper);
}

/** The ship's own list of what is in her. */
function manifest(g: Pen): void {
  say(g, 'CARGO MANIFEST', 40, 78, `800 42px ${PRINT}`, INK);
  say(g, 'MV NERINA', 40, 122, `600 30px ${PRINT}`, '#5b5f66');
  rule(g, 140, INK, 4);
  const holds = [['HOLD 1', 'Cement, 900 bags'], ['HOLD 2', 'Machine parts'], ['HOLD 3', 'Rice, 40 tonnes'], ['HOLD 4', 'Biological samples']] as const;
  for (const [i, [hold, what]] of holds.entries()) {
    const y = 196 + i * 62;
    say(g, hold, 40, y, `700 24px ${PRINT}`, '#5b5f66');
    say(g, what, 158, y, `${i === 3 ? 800 : 500} 31px ${PRINT}`, INK);
    if (i < 3) rule(g, y + 20, '#b9b4a4');
  }
  say(g, 'KEEP FROZEN', 158, 424, `800 34px ${PRINT}`, INK);
  // Somebody has been round it in red.
  g.strokeStyle = RED;
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(262, 392, 238, 66, -0.03, 0, Math.PI * 2);
  g.stroke();
  rule(g, 540, '#b9b4a4');
  say(g, 'Signed for the owners', 40, 580, `500 22px ${PRINT}`, '#5b5f66');
}

/** The label off a courier's cold box. */
function waybill(g: Pen): void {
  g.fillStyle = '#d8462c';
  g.fillRect(0, 0, 512, 96);
  say(g, 'COURIER WAYBILL', 36, 64, `800 40px ${PRINT}`, '#fff6e2');
  say(g, 'FROM', 36, 142, `700 22px ${PRINT}`, '#5b5f66');
  say(g, 'MV Nerina, Hold 4', 36, 188, HAND, BLUE);
  rule(g, 204, '#8d9096');
  say(g, 'TO', 36, 246, `700 22px ${PRINT}`, '#5b5f66');
  say(g, 'Laboratory, Nashik', 36, 292, HAND, BLUE);
  rule(g, 308, '#8d9096');
  g.fillStyle = '#2f6fb7';
  g.fillRect(36, 340, 440, 92);
  say(g, 'COLD CHAIN', 118, 401, `800 46px ${PRINT}`, '#ffffff');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    g.beginPath();
    g.moveTo(76 - Math.cos(a) * 26, 386 - Math.sin(a) * 26);
    g.lineTo(76 + Math.cos(a) * 26, 386 + Math.sin(a) * 26);
    g.stroke();
  }
  g.fillStyle = INK;
  for (let i = 0, x = 40; x < 468; i++) {
    const w = 3 + ((i * 7) % 5) * 2;
    g.fillRect(x, 476, w, 120);
    x += w + 4 + ((i * 5) % 3) * 3;
  }
}

/** A page of the night nurse's notebook. */
function notes(g: Pen): void {
  for (let y = 70; y < 690; y += 54) rule(g, y, '#a9c0d8', 2, 0, 512);
  rule(g, 0, '#d98a80', 700, 74, 3);
  const lines = ['Bed 4: dock worker', 'Bed 7: dock worker', 'Bed 9: dock worker', 'All one night shift!', 'Fever first.', 'Then rage. 30 hours.'];
  for (const [i, line] of lines.entries()) say(g, line, 92, 116 + i * 54, `italic ${i === 3 || i === 5 ? 700 : 500} 38px Georgia, serif`, i === 3 || i === 5 ? RED : BLUE);
  rule(g, 290, RED, 4, 92, 336);
}

/** The lighthouse keeper's log. */
function log(g: Pen): void {
  say(g, 'LIGHTHOUSE LOG', 40, 70, `800 38px ${PRINT}`, '#3a2a18');
  rule(g, 88, '#3a2a18', 4);
  const lines = ['Ratnagiri harbour, 2 a.m.', 'MV Nerina asks to come in.', 'She has no papers.', 'Turned away.', 'Gone north.'];
  for (const [i, line] of lines.entries()) {
    say(g, line, 44, 146 + i * 62, `italic ${i > 2 ? 700 : 500} 36px Georgia, serif`, '#2c2a3a');
    rule(g, 162 + i * 62, '#c3ab84', 2);
  }
}

/** What each paper is, the beat it is put down on, and how it lies. */
const ROAD = [
  { beat: 'paperManifest', x: -0.84, turn: 0.05, colour: '#f1ede0', write: manifest },
  { beat: 'paperWaybill', x: -0.28, turn: -0.06, colour: '#f3dfa6', write: waybill },
  { beat: 'paperNotes', x: 0.28, turn: 0.04, colour: '#f7f5ee', write: notes },
  { beat: 'paperLog', x: 0.84, turn: -0.04, colour: '#e9d6b0', write: log },
] as const;

/** The papers from the road, each on the table from the line that reads it out. */
export function roadPapers(k: PropKit): void {
  table(k, 2.5);
  for (const { beat, x, turn, colour, write } of ROAD) {
    const paper = sheet(X + x, Z, turn, colour, write);
    if (!paper) continue;
    paper.visible = false;
    k.add(paper);
    k.every((_t, _line, now) => {
      if (now === beat) paper.visible = true;
    });
  }
}

type Eye = readonly [number, number, number];
/** The camera over one of them. */
const over = (x: number): { view: { from: Eye; to: Eye; look: Eye }; tall: { from: Eye; to: Eye; look: Eye } } => ({
  view: { from: [X + x, 1.66, Z + 0.46], to: [X + x, 1.46, Z + 0.36], look: [X + x, 0.78, Z + 0.03] },
  tall: { from: [X + x, 1.9, Z + 0.5], to: [X + x, 1.7, Z + 0.4], look: [X + x, 0.78, Z + 0.02] },
});
export const PAPER_BEATS = {
  paperManifest: over(ROAD[0].x),
  paperWaybill: over(ROAD[1].x),
  paperNotes: over(ROAD[2].x),
  paperLog: over(ROAD[3].x),
};
