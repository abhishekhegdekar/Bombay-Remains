import type { SceneBg, Speaker } from '../data/campaign';

/**
 * Flat SVG art for the story scenes: speaker portraits and the panel backgrounds.
 * Everything is drawn here as plain shapes, so it stays small and crisp on any screen.
 */

const SKIN = '#b9825a';
const SKIN_LIGHT = '#c9946a';
const HAIR = '#1e1712';

function face(skin: string, extra: string, eyes = true): string {
  return `
    <ellipse cx="50" cy="52" rx="23" ry="26" fill="${skin}"/>
    <ellipse cx="27" cy="54" rx="4" ry="6" fill="${skin}"/><ellipse cx="73" cy="54" rx="4" ry="6" fill="${skin}"/>
    ${eyes ? `${[41, 59].map((x) => `<ellipse cx="${x}" cy="52" rx="4.6" ry="3.4" fill="#f1e8dc"/><circle cx="${x}" cy="52.3" r="2.9" fill="#4a2c1a"/><circle cx="${x}" cy="52.3" r="1.4" fill="#140c08"/><circle cx="${x + 1.1}" cy="51.1" r="0.8" fill="#fffaf0"/><path d="M${x - 4.8} 50.4q4.8-3.4 9.6 0" stroke="#1a120e" stroke-width="1.3" fill="none" stroke-linecap="round"/>`).join('')}
    <path d="M35 45q6-4 11 0M54 45q6-4 11 0" stroke="${HAIR}" stroke-width="2.4" fill="none" stroke-linecap="round"/>` : ''}
    <path d="M50 55q-3 7 0 9" stroke="#8a5a3c" stroke-width="2" fill="none" stroke-linecap="round"/>
    ${extra}`;
}

const body = (colour: string, collar = ''): string =>
  `<path d="M14 100q4-24 36-24t36 24z" fill="${colour}"/>${collar}`;

/** Major Kavita: maroon beret with its badge, olive uniform with rank; a radio headset when on the air. */
function portraitKavita(radio = true): string {
  return body('#556040', '<rect x="40" y="80" width="20" height="5" fill="#3e4630"/><rect x="18" y="86" width="12" height="4" fill="#d8b040"/><rect x="70" y="86" width="12" height="4" fill="#d8b040"/>') + face('#a8724e', `
    <path d="M27 50q-1-20 23-22t23 22q-4-12-23-13q-19 1-23 13z" fill="${HAIR}"/>
    <path d="M22 40q4-20 30-20t26 14q-2 6-12 6H24z" fill="#7a1f2b"/><rect x="24" y="36" width="50" height="6" rx="3" fill="#4a1a22"/>
    <rect x="34" y="27" width="7" height="8" rx="1" fill="#d8b040"/>
    <path d="M42 48l4 1M58 49l4-1" stroke="${HAIR}" stroke-width="1.6" stroke-linecap="round"/>
    ${radio ? '<path d="M74 52q6 10-6 18" stroke="#2a2a2e" stroke-width="3" fill="none"/><circle cx="66" cy="70" r="3" fill="#2a2a2e"/>' : ''}
    <path d="M43 68h14" stroke="#7a4436" stroke-width="2.4" stroke-linecap="round"/>`);
}

const GREY = '#c8c4bc';
const mouth = (c = '#8a3a3a'): string => `<path d="M44 68q6 3 12 0" stroke="${c}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
const specs = '<rect x="35" y="47" width="12" height="9" rx="3" fill="none" stroke="#2a2a2e" stroke-width="2"/><rect x="53" y="47" width="12" height="9" rx="3" fill="none" stroke="#2a2a2e" stroke-width="2"/><path d="M47 51h6" stroke="#2a2a2e" stroke-width="2"/>';
const tash = (c: string, w = 4): string => `<path d="M40 63q10-5 20 0" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
const beard = (c: string): string => `<path d="M29 56q2 22 21 24q19-2 21-24q-6 10-21 10t-21-10z" fill="${c}"/>`;
const shortHair = (c: string): string => `<path d="M27 46q0-26 23-26t23 26q-4-14-23-14t-23 14z" fill="${c}"/>`;

/** Portraits for everyone met by name, so no two people share a face. */
const PEOPLE: Record<string, () => string> = {
  kavita: () => portraitKavita(false),
  meera: () => body('#f2efe6', '<path d="M42 77l8 12 8-12z" fill="#4f86a6"/><path d="M38 78q-4 14 6 16M62 78q4 14-6 16" stroke="#3d3f44" stroke-width="2.5" fill="none"/><circle cx="50" cy="94" r="3" fill="#9aa2aa"/>') + face(SKIN_LIGHT, `
    <circle cx="50" cy="19" r="8" fill="${HAIR}"/>
    <path d="M26 54q-2-32 24-32t24 32q-2-18-24-20q-22 2-24 20z" fill="${HAIR}"/>${specs}${mouth()}`),
  farah: () => body('#f2f0ea', '<path d="M42 77l8 10 8-10z" fill="#2e6fb7"/>') + face('#c08866', `
    <path d="M24 70q-4-50 26-50t26 50q-6-30-26-34q-20 4-26 34z" fill="#1a1210"/>${specs}${mouth()}`),
  anwar: () => body('#9a9a92', '<path d="M46 78v16" stroke="#6a6a64" stroke-width="2"/>') + face('#a06e4c', `
    <path d="M27 40q2-18 23-18t23 18q-10-5-23-5t-23 5z" fill="#f2efe6"/><path d="M28 38q22-7 44 0" stroke="#d8d2c4" stroke-width="1.5" fill="none"/>
    ${beard('#1a1410')}<path d="M44 68q6 2 12 0" stroke="#5a3a2a" stroke-width="2" fill="none"/>`),
  pinto: () => body('#e8dcc0', '<path d="M30 84h40M28 92h44M42 78v22M58 78v22" stroke="#8a5a3a" stroke-width="2"/><path d="M40 77l10 9 10-9" fill="#d8ccb0"/>') + face('#c99a76', `
    <path d="M27 48q0-24 23-24t23 24q-4-10-14-12q-9 4-32 12z" fill="${GREY}"/>${specs}${tash(GREY, 4.5)}
    <path d="M34 58q3 2 6 0M60 58q3 2 6 0" stroke="#a87a5a" stroke-width="1.2" fill="none"/>`),
  bhosale: () => body('#b49a62', '<rect x="40" y="80" width="20" height="5" fill="#8a7444"/><rect x="62" y="84" width="10" height="8" rx="1" fill="#d8b040"/><path d="M20 96l14-20" stroke="#b08a4a" stroke-width="4"/>') + face('#8f6244', `
    <path d="M22 42q4-20 30-20t26 14q-2 6-12 6H24z" fill="#1e2a4a"/><rect x="24" y="38" width="50" height="6" rx="3" fill="#121a30"/>
    <rect x="34" y="29" width="7" height="8" rx="1" fill="#d8b040"/>${tash(HAIR, 5.5)}`),
  ganpat: () => body('#ece8dc', '<path d="M36 78q14 10 28 0" stroke="#d8d2c4" stroke-width="3" fill="none"/><path d="M14 92q10-14 22-12" stroke="#8a8a6a" stroke-width="7" fill="none"/>') + face('#8a5a3a', `
    <path d="M26 44q2-22 24-22t24 22q-24-8-48 0z" fill="#c8281f"/><path d="M26 44q24-8 48 0" stroke="#8a1a14" stroke-width="2.5" fill="none"/>
    <path d="M72 40q8 4 6 12" stroke="#c8281f" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M30 60q4 16 20 18q16-2 20-18" stroke="${GREY}" stroke-width="2" stroke-dasharray="1 2.5" fill="none"/>${mouth('#5a3a2a')}`),
  agnes: () => `<path d="M18 100q-2-82 32-82t32 82z" fill="#3a4a6a"/>` + body('#8a96a8', '<path d="M50 80v10M46 84h8" stroke="#8a6a3a" stroke-width="2.5"/>') + face('#c99a76', `
    <path d="M27 42q23-10 46 0v5q-23-8-46 0z" fill="#f2efe6"/>${specs}${mouth()}`),
  more: () => body('#5f6a48', '<rect x="40" y="80" width="20" height="5" fill="#3e4630"/>') + face('#9a6a4a', `${shortHair(HAIR)}${tash(HAIR, 5)}`),
  pawar: () => body('#5f6a48', '<rect x="40" y="80" width="20" height="5" fill="#3e4630"/>') + face('#9a6a4a', `
    <path d="M24 46q0-24 26-24t26 24z" fill="#4f5a3a"/><rect x="40" y="40" width="34" height="6" rx="2" fill="#3e4630"/>${tash(HAIR, 4)}`),
  bhau: () => body('#e8e4da', '<path d="M30 78q20 8 40 0" stroke="#c8681f" stroke-width="3" fill="none"/>') + face('#a87452', `
    <ellipse cx="50" cy="32" rx="20" ry="7" fill="#c08a62"/>${tash('#3a3430', 6)}`),
  joseph: () => body('#3d5a6e', '<path d="M40 77l10 9 10-9" fill="#2e4658"/>') + face('#9a6a4a', `
    <path d="M27 46q0-26 23-26t23 26q-8-16-26-12q-10 2-20 12z" fill="#1a1410"/>${beard('#1a1410')}${specs}`),
  sunita: () => body('#8a2a5a', '<path d="M38 78q12 10 24 0" stroke="#d8a530" stroke-width="3" fill="none"/><path d="M62 78q10 6 16 22" stroke="#d8a530" stroke-width="5" fill="none"/>') + face('#c08866', `
    <path d="M25 52q-2-32 25-32t25 32q-3-18-25-20q-22 2-25 20z" fill="#1a1210"/><circle cx="50" cy="17" r="9" fill="#1a1210"/>
    <circle cx="50" cy="41" r="2.4" fill="#c8281f"/>${mouth('#8a3a3a')}`),
  sewadar: () => body('#f2efe6') + face('#b07a54', `
    <path d="M24 46q-2-28 26-30t26 30q-8-10-26-10t-26 10z" fill="#e07a1f"/><path d="M50 18l-8 20h16z" fill="#c8681a"/>
    ${beard('#e8e4dc')}${tash('#e8e4dc', 5)}`),
  father: () => body('#6a7a5a', '<path d="M40 77l10 8 10-8" fill="#56644a"/><path d="M30 80l6 20M70 80l-6 20" stroke="#3a3a42" stroke-width="4"/>') + face('#a87452', `
    <path d="M27 46q0-26 23-26t23 26q-2-6-8-10q-6 6-14 2q-8 6-18 4z" fill="#1a1410"/>
    <path d="M32 60q4 16 18 18q14-2 18-18" stroke="#3a2a1e" stroke-width="2" stroke-dasharray="1 2" fill="none"/>
    <path d="M44 70q6-2 12 0" stroke="#6a3a2a" stroke-width="2" fill="none"/>`),
  kale: () => body('#2a2a30', '<path d="M38 77l12 12 12-12" fill="#c8b070"/><path d="M40 82l-6 18M60 82l6 18" stroke="#1a1a20" stroke-width="3"/>') + face('#8a5a3e', `
    <path d="M27 44q0-22 23-22t23 22q-6-10-23-10t-23 10z" fill="#141010"/>${tash('#141010', 6)}
    <path d="M32 60q4 16 18 18q14-2 18-18" stroke="#2a1e16" stroke-width="2" stroke-dasharray="1 2" fill="none"/>
    <path d="M43 70h14" stroke="#5a2a22" stroke-width="2.4" stroke-linecap="round"/>`),
  kamble: () => body('#a89466', '<rect x="40" y="80" width="20" height="5" fill="#7a6a48"/><path d="M28 80l36 20" stroke="#5a3e26" stroke-width="4"/>') + face('#9a6a4a', `
    <path d="M27 46q0-26 23-26t23 26q-8-16-26-12q-10 2-20 12z" fill="#2a2420"/>${tash('#2a2420', 4)}
    <rect x="70" y="36" width="12" height="2.4" rx="1" fill="#e8c840" transform="rotate(-30 76 37)"/>${mouth()}`),
  sakharam: () => body('#5a7a5a', '<path d="M36 78q14 8 28 0" stroke="#4a6a4a" stroke-width="2" fill="none"/>') + face('#7a4e32', `
    <path d="M24 44q0-24 26-24t26 24q-6-6-26-6t-26 6z" fill="#e8e4da"/><path d="M70 34l10 8-4 4z" fill="#d8d4c8"/>
    <path d="M32 60q4 16 18 18q14-2 18-18" stroke="#2a1e16" stroke-width="2" stroke-dasharray="1 2" fill="none"/>${mouth()}`),
  kulkarni: () => body('#f2efe6', '<path d="M26 82q24-6 48 8" stroke="#e07a1f" stroke-width="7" fill="none"/>') + face('#c08866', `
    <ellipse cx="50" cy="30" rx="20" ry="7" fill="#d8a07a"/><path d="M44 38h12M44 41h12" stroke="#f2efe6" stroke-width="1.6"/>
    <circle cx="50" cy="44" r="1.8" fill="#c8281f"/>${specs}${mouth()}`),
  ramdas: () => body('#4a6a8a', '<path d="M40 77l10 9 10-9" fill="#3a5a7a"/>') + face('#8a5a3a', `
    <path d="M27 46q0-26 23-26t23 26q-4-8-10-10q-6 6-13 2q-8 6-23 8z" fill="#8a8680"/>${tash('#8a8680', 4)}
    <path d="M32 60q4 16 18 18q14-2 18-18" stroke="#6a6660" stroke-width="2" stroke-dasharray="1 2" fill="none"/>`),
  aaji: () => body('#3a7a4a', '<path d="M38 78q12 10 24 0" stroke="#d8a530" stroke-width="3" fill="none"/><path d="M62 78q10 6 16 22" stroke="#d8a530" stroke-width="5" fill="none"/>') + face('#b07a54', `
    <path d="M25 52q-2-32 25-32t25 32q-3-18-25-20q-22 2-25 20z" fill="#d8d4cc"/><circle cx="50" cy="17" r="9" fill="#d8d4cc"/>
    <circle cx="50" cy="41" r="2.4" fill="#c8281f"/>${specs}<path d="M36 62q2 4 4 4M64 62q-2 4-4 4" stroke="#8a5a3c" stroke-width="1.2" fill="none"/>${mouth('#8a4a3a')}`),
  shalini: () => body('#c8281f', '<path d="M38 78q12 10 24 0" stroke="#2e6fb7" stroke-width="3" fill="none"/><path d="M62 78q10 6 16 22" stroke="#2e6fb7" stroke-width="5" fill="none"/>') + face('#9a6444', `
    <path d="M25 52q-2-32 25-32t25 32q-3-18-25-20q-22 2-25 20z" fill="#1a1210"/><circle cx="50" cy="17" r="9" fill="#1a1210"/>
    <circle cx="42" cy="13" r="3" fill="#f4f0e0"/><circle cx="58" cy="13" r="3" fill="#f4f0e0"/><circle cx="50" cy="10" r="3" fill="#f2c230"/>
    <circle cx="50" cy="41" r="2.4" fill="#c8281f"/>${mouth('#8a3a3a')}`),
  keeper: () => body('#2a3a5a', '<path d="M30 80h40M30 86h40" stroke="#22304a" stroke-width="2"/>') + face('#c99a76', `
    <path d="M27 46q0-26 23-26t23 26q-8-16-26-12q-10 2-20 12z" fill="#ece8e0"/>${beard('#ece8e0')}${tash('#ece8e0', 5)}${specs}`),
  baban: () => body('#a8946a', '<rect x="40" y="80" width="20" height="5" fill="#7c6a48"/><path d="M32 78q18 14 36 0l4 6q-22 14-44 0z" fill="#a83a2a"/><path d="M36 82l2 8M46 86l1 8M56 86l-1 8" stroke="#e8d8c0" stroke-width="1.6"/>') + face('#8f6244', `
    <path d="M26 44l4-18q20-8 40 0l4 18q-24-8-48 0z" fill="#f2efe6"/><path d="M26 44q24-8 48 0" stroke="#d2ccbc" stroke-width="2" fill="none"/>${tash('#e8e4dc', 6)}${specs}`),
  khalil: () => body('#5c7f86', '<path d="M50 78v22" stroke="#48666c" stroke-width="2.5"/><path d="M40 77l10 6 10-6" fill="#48666c"/>') + face('#8a5a3c', `
    <path d="M28 42q0-20 22-20t22 20q-22-7-44 0z" fill="#eee8d8"/><path d="M30 37q20-7 40 0M34 30q16-6 32 0" stroke="#c8bfa8" stroke-width="1.6" stroke-dasharray="2 2" fill="none"/>${beard('#e8e4dc')}${tash('#e8e4dc', 4)}`),
  nalini: () => body('#e8d9b8', '<path d="M38 78q12 10 24 0" stroke="#9a3a5a" stroke-width="3" fill="none"/><path d="M62 78q10 6 16 22" stroke="#9a3a5a" stroke-width="5" fill="none"/><path d="M30 80l30 20" stroke="#5a3e26" stroke-width="4"/>') + face('#a87452', `
    <path d="M25 54q-2-34 25-34t25 34q-3-18-24-22q-23 4-26 22z" fill="#1a1210"/><path d="M71 50q9 12 5 28" stroke="#1a1210" stroke-width="7" stroke-linecap="round" fill="none"/>
    <circle cx="50" cy="41" r="2.2" fill="#c8281f"/>${specs}${mouth('#8a3a3a')}`),
  radio: () => `<rect x="24" y="30" width="52" height="40" rx="6" fill="#2a2e36" stroke="#5a5e66" stroke-width="3"/>
    <path d="M30 30L58 12" stroke="#5a5e66" stroke-width="3"/><circle cx="40" cy="50" r="10" fill="#1a1c22"/><circle cx="40" cy="50" r="6" fill="#3a3e46"/>
    <rect x="56" y="40" width="14" height="6" rx="1" fill="#7ad08a"/><circle cx="60" cy="58" r="3" fill="#9aa2aa"/><circle cx="68" cy="58" r="3" fill="#9aa2aa"/>`,
  desai: () => body('#7a4a6a', '<path d="M62 78q10 6 16 22" stroke="#e8d8c0" stroke-width="5" fill="none"/>') + face('#b98260', `
    <path d="M26 50q-1-30 24-30t24 30q-4-16-24-18q-20 2-24 18z" fill="${GREY}"/><circle cx="50" cy="17" r="8" fill="${GREY}"/>
    <circle cx="50" cy="41" r="2.2" fill="#7a1f2b"/>${specs}${mouth('#7a4a3a')}`),
  /** Through the peephole, chain still on. */
  joshi: () => body('#e8e4da', '<path d="M42 77l8 10 8-10z" fill="#c8c4b8"/>') + face('#b07a54', `
    <path d="M27 46q2-20 10-22q-6 8-5 14q-3 2-5 8z M73 46q-2-20-10-22q6 8 5 14q3 2 5 8z" fill="${GREY}"/>${specs}${tash(GREY, 4)}`) + '<rect x="0" y="0" width="30" height="100" fill="#4a3424"/><rect x="26" y="0" width="4" height="100" fill="#2a1c12"/><path d="M28 60q12 8 24 2" stroke="#c8b070" stroke-width="2.5" stroke-dasharray="4 2" fill="none"/>',
  imran: () => body('#c08a2e', '<path d="M40 77l10 10 10-10" fill="#9a6c20"/>') + face('#a06e4c', `
    <path d="M26 48q-2-28 24-28t24 28q-4-8-9-10q-3 5-9 1q-6 6-13 1q-8 5-17 8z" fill="#1a1410"/>
    <path d="M32 60q4 16 18 18q14-2 18-18" stroke="#3a2a1e" stroke-width="2" stroke-dasharray="1 2" fill="none"/>${mouth('#5a3a2a')}`),
  sana: () => body('#b8322a', '<path d="M40 77l10 9 10-9" fill="#f2efe6"/><rect x="62" y="85" width="13" height="6" rx="1" fill="#f2efe6"/>') + face('#c08866', `
    <path d="M25 52q-2-32 25-32t25 32q-4-18-25-21q-21 3-25 21z" fill="#1a1210"/><path d="M74 34q14 8 8 32q-6-4-10-20z" fill="#1a1210"/>${mouth('#8a3a3a')}`),
  nana: () => body('#e8a03a', '<path d="M30 78q20 12 44 4" stroke="#c8681f" stroke-width="6" fill="none"/>') + face('#8f6244', `
    <path d="M25 46q0-26 25-26t25 26q-25-9-50 0z" fill="#f2efe6"/><path d="M25 46q25-9 50 0" stroke="#d8d2c4" stroke-width="2.5" fill="none"/>
    ${beard('#ece8e0')}${tash('#ece8e0', 5)}`),
  priya: () => body('#6a4a9a', '<path d="M50 78v22" stroke="#4a3270" stroke-width="3"/><circle cx="58" cy="92" r="4" fill="#e8b04a"/><path d="M40 78q4 10 16 12" stroke="#c8c4bc" stroke-width="1.5" fill="none"/>') + face('#c99272', `
    <path d="M23 76q-5-56 27-56t27 56q-5-10-6-26q-6-16-21-17q-15 1-21 17q-1 16-6 26z" fill="#15100e"/>${mouth('#8a3a3a')}`),
  mohit: () => body('#d8762a', '<path d="M42 77q8 7 16 0" fill="#b05c1c"/>') + face('#a87452', `${shortHair('#1a1410')}<path d="M44 68q6 4 12 0" stroke="#6a3a2a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`),
  meenu: () => body('#f2f0ea', '<path d="M42 77l8 14 8-14z" fill="#8a2a3a"/>') + face('#9a6444', `
    <path d="M27 48q-1-28 23-28t23 28q-6-14-23-15q-17 1-23 15z" fill="#1a1210"/><path d="M26 48q-8 14-4 34q6-6 7-28z M74 48q8 14 4 34q-6-6-7-28z" fill="#1a1210"/>
    <circle cx="23" cy="80" r="3" fill="#f2f0ea"/><circle cx="77" cy="80" r="3" fill="#f2f0ea"/>${mouth('#7a3a30')}`),
  tara: () => body('#3a9a8a', '<path d="M36 78q14 10 28 0" stroke="#f2c230" stroke-width="3" fill="none"/>') + face('#9a6444', `
    <path d="M25 56q-2-36 25-36t25 36q-3-10-5-14q-20-5-40 0q-3 6-5 14z" fill="#1a1210"/><path d="M44 67q6 5 12 0" stroke="#7a3a30" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
  chotu: () => body('#2e7ac8', '<path d="M30 80l8 20M70 80l-8 20" stroke="#f2c230" stroke-width="4"/>') + face('#b98260', `
    <path d="M25 48q-2-28 25-28t25 28q-3-7-9-9q-4 5-9 0q-6 6-14 1q-8 5-18 8z" fill="#1a1410"/><path d="M43 67q7 6 14 0" stroke="#6a3a2a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M62 60l7 2" stroke="#e8c89a" stroke-width="4" stroke-linecap="round"/>`),
  aarav: () => body('#6a7078', '<path d="M42 77l8 10 8-10z" fill="#f2f0ea"/><path d="M47 84h6l-3 14z" fill="#2a3a6a"/>') + face('#c99272', `
    <path d="M27 47q0-27 23-27t23 27q-8-15-26-12q-11 2-20 12z" fill="#1a1410"/>${mouth('#7a3a30')}`),
  mother: () => body('#2e5a48', '<path d="M36 78q14 12 28 0" stroke="#d8a530" stroke-width="3" fill="none"/>') + face('#c08866', `
    <path d="M25 54q-2-34 25-34t25 34q-3-19-25-21q-22 2-25 21z" fill="#1a1210"/><path d="M72 50q10 18 2 40q-6-10-6-30z" fill="#1a1210"/>
    <circle cx="50" cy="41" r="2.2" fill="#c8281f"/><path d="M36 59q4 3 8 0M56 59q4 3 8 0" stroke="#9a6a4a" stroke-width="1.6" fill="none"/>${mouth('#7a3a3a')}`),
  latha: () => body('#eef1ee', '<path d="M38 77l12 11 12-11" fill="#3f7f9a"/><rect x="62" y="86" width="13" height="7" rx="1" fill="#3f7f9a"/>') + face('#9a6a48', `
    <path d="M25 52q-2-32 25-32t25 32q-3-18-25-20q-22 2-25 20z" fill="#17110f"/><circle cx="50" cy="17" r="9" fill="#17110f"/>
    <path d="M30 36q-6 10-4 20M70 34q7 12 4 24" stroke="#17110f" stroke-width="1.6" fill="none"/>
    <path d="M36 59q4 3 8 0M56 59q4 3 8 0" stroke="#74492e" stroke-width="1.6" fill="none"/>${mouth('#7a3a30')}`),
  rekha: () => body('#e0701e', '<path d="M32 78v22M68 78v22" stroke="#e8e24a" stroke-width="6"/><path d="M42 77l8 12 8-12z" fill="#5a6068"/>') + face('#a87452', `
    <path d="M25 52q-2-32 25-32t25 32q-3-19-25-21q-22 2-25 21z" fill="#1a1210"/><path d="M27 50q-10 18-2 42q6-12 5-32z" fill="#1a1210"/>
    <path d="M24 44q26-32 52 0" stroke="#2a2e36" stroke-width="4" fill="none"/><rect x="21" y="44" width="8" height="15" rx="4" fill="#2a2e36"/><rect x="71" y="44" width="8" height="15" rx="4" fill="#2a2e36"/>
    <path d="M25 58q2 14 16 14" stroke="#2a2e36" stroke-width="2.4" fill="none"/><circle cx="50" cy="41" r="2.2" fill="#7a1f2b"/>${mouth('#7a3a30')}`),
  rohan: () => body('#c23a34', '<path d="M27 88h46M24 96h52" stroke="#f0ece0" stroke-width="4"/>') + face('#a87452', `
    <path d="M27 48q-1-28 23-28t23 28q-7-15-24-14q-14 1-22 14z" fill="#1a1410"/><path d="M43 67q7 7 14 0z" fill="#7a3028"/>`),
  sonali: () => `<path d="M16 100q-4-84 34-84t34 84z" fill="#c0172a"/><path d="M20 98q-2-76 30-76t30 76" stroke="#e8b63a" stroke-width="4" fill="none"/>` + body('#a01424', '<path d="M34 80q16 14 32 0" stroke="#e8b63a" stroke-width="5" fill="none"/>') + face('#c08866', `
    <path d="M27 48q0-26 23-26t23 26q-4-14-23-17q-19 3-23 17z" fill="#15100e"/><path d="M50 24v14" stroke="#e8b63a" stroke-width="2"/><circle cx="50" cy="40" r="3" fill="#e8b63a"/>
    <circle cx="50" cy="45" r="1.8" fill="#c8281f"/><circle cx="59" cy="60" r="3.4" stroke="#e8b63a" stroke-width="1.2" fill="none"/><path d="M39 58q-1 6-3 9" stroke="#4a3028" stroke-width="1.6" fill="none" opacity=".6"/>${mouth('#a02438')}`),
  kabir: () => body('#e6d9b8', '<path d="M50 78v22" stroke="#c79a3c" stroke-width="3"/><path d="M42 77l8 8 8-8" stroke="#c79a3c" stroke-width="2.4" fill="none"/>') + face('#b07a54', `
    <path d="M22 45q-3-28 28-29t28 29q-10-8-28-8t-28 8z" fill="#e06a94"/><path d="M26 38q24-16 46-4M30 28q20-10 38 0" stroke="#b84a72" stroke-width="2.4" fill="none"/><path d="M70 20q10-12 4-18q-8 4-9 16z" fill="#e8b63a"/>
    <path d="M32 60q4 16 18 18q14-2 18-18" stroke="#3a2a1e" stroke-width="2" stroke-dasharray="1 2" fill="none"/>${mouth('#6a3a2a')}`),
  nair: () => body('#3f5f8a', '<path d="M40 77l10 10 10-10" fill="#2c4668"/><rect x="62" y="85" width="13" height="6" rx="1" fill="#d8c04a"/>') + face('#7f5236', `
    <path d="M25 40q2-22 25-22t25 22z" fill="#24324a"/><path d="M24 40h52q2 6-6 6h-40q-8 0-6-6z" fill="#141c2a"/><circle cx="50" cy="31" r="4" fill="#d8c04a"/>${specs}${tash('#4a4642', 6)}`),
  kashibai: () => `<path d="M18 100q-4-80 32-82t32 82z" fill="#5f3f7a"/>` + body('#4f3368', '<path d="M34 80q16 12 32 0" stroke="#4a9a6a" stroke-width="4" fill="none"/>') + face('#a06e4c', `
    <path d="M28 46q2-22 22-22t22 22q-6-12-22-13q-16 1-22 13z" fill="#e4e0d8"/><circle cx="50" cy="41" r="2.4" fill="#c8281f"/>
    <path d="M35 62q3 5 6 5M65 62q-3 5-6 5M38 36q12-4 24 0" stroke="#7a4e32" stroke-width="1.4" fill="none"/>${mouth('#7a4030')}`),
  kaka: () => body('#ece6d6', '<path d="M24 82q26 14 52 0" stroke="#6a4a30" stroke-width="8" fill="none"/>') + face('#7f5438', `
    <path d="M28 41l5-20q17-7 34 0l5 20q-22-7-44 0z" fill="#f2efe6"/><path d="M28 41q22-7 44 0" stroke="#d2ccbc" stroke-width="2" fill="none"/>${tash('#dcd8d0', 7)}
    <path d="M34 58q3 4 6 4M66 58q-3 4-6 4" stroke="#5a3a24" stroke-width="1.4" fill="none"/>`),
  kaki: () => `<path d="M19 100q-3-80 31-82t31 82z" fill="#2f7a5a"/><path d="M22 98q-1-73 28-74t28 74" stroke="#c23a34" stroke-width="3.4" fill="none"/>` + body('#28684c') + face('#8f6040', `
    <path d="M29 47q1-21 21-21t21 21q-6-11-21-12q-15 1-21 12z" fill="#cfcac0"/><circle cx="50" cy="41" r="3" fill="#c8281f"/><circle cx="59" cy="59" r="1.8" fill="#e8b63a"/>
    <path d="M43 67q7 6 14 0" stroke="#7a3a30" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
  vastad: () => `<path d="M8 100q4-28 42-28t42 28z" fill="#8f5f40"/><path d="M28 100q0-24 6-26h32q6 2 6 26z" fill="#d8d2c2"/>` + face('#8f5f40', `
    <path d="M24 44q-1-26 26-26t26 26q-26-10-52 0z" fill="#e0761e"/><path d="M26 36q24-10 46-2" stroke="#b85a12" stroke-width="2.4" fill="none"/><path d="M73 40q10 4 9 16l-6-6z" fill="#e0761e"/>${tash('#d8d4cc', 9)}
    <path d="M22 54q-5 1-4 7q3 4 6 2zM78 54q5 1 4 7q-3 4-6 2z" fill="#a06c4a"/>`),
  nandu: () => body('#b9ab8a', '<path d="M30 92l10-6M60 90l9 4" stroke="#8a4a30" stroke-width="4"/>') + face('#8a5a3c', `
    <path d="M28 42q1-21 22-21t22 21q-8-11-22-11t-22 11z" fill="#4a382c" opacity=".75"/><path d="M60 62l8 3" stroke="#7a4630" stroke-width="4" stroke-linecap="round"/>
    <path d="M44 69q6-3 12 0" stroke="#5a2e22" stroke-width="2.2" fill="none" stroke-linecap="round"/>`),
  philomena: () => body('#2a2630', '<path d="M36 78q14 10 28 0M34 81q16 13 32 0M32 85q18 15 36 0" stroke="#f2ece0" stroke-width="2.6" stroke-dasharray=".1 3.6" stroke-linecap="round" fill="none"/>') + face('#c99a76', `
    <path d="M24 50q-3-32 26-32t26 32q-3-15-12-19q-14-5-28 0q-9 4-12 19z" fill="#f0ece4"/><circle cx="50" cy="16" r="10" fill="#f0ece4"/>
    <circle cx="25" cy="60" r="2.4" fill="#f2ece0"/><circle cx="75" cy="60" r="2.4" fill="#f2ece0"/>${specs}<path d="M44 68q6 3 12-1" stroke="#a0384a" stroke-width="2.8" fill="none" stroke-linecap="round"/>`),
  subedar: () => body('#77694a', '<path d="M42 77l8 9 8-9z" fill="#5a4e36"/><rect x="60" y="86" width="4" height="8" fill="#c23a34"/><rect x="65" y="86" width="4" height="8" fill="#e8e4da"/><rect x="70" y="86" width="4" height="8" fill="#3f7a4a"/>') + face('#9a6a4a', `
    <path d="M24 42q-4-14 12-20q22-8 38 6q8 8 2 13q-24-6-52 1z" fill="#2f4a38"/><path d="M24 42q26-7 52-1" stroke="#1e3024" stroke-width="3" fill="none"/><circle cx="36" cy="34" r="3.6" fill="#d8c04a"/>
    <path d="M50 63q-8-3-15 2q-6 3-9-3q2 9 11 7q8-1 13-4q5 3 13 4q9 2 11-7q-3 6-9 3q-7-5-15-2z" fill="#ece8e0"/><path d="M27 47q-1 8 1 12M73 47q1 8-1 12" stroke="#ece8e0" stroke-width="3" fill="none"/>`),
  asmita: () => body('#8a6a34', '<path d="M42 77l8 10 8-10z" fill="#e8d9b0"/><path d="M50 87v13" stroke="#5e4620" stroke-width="2"/><rect x="58" y="86" width="10" height="7" rx="1.5" fill="#7a5c2a"/>') + face('#a06e4c', `
    <path d="M26 50q-3-31 24-31t24 31q-5-17-15-20q-13 4-22 2q-8 6-11 18z" fill="#17110f"/><path d="M71 46q9 18 3 40l-7 2q5-20-1-34z" fill="#17110f"/><rect x="67" y="84" width="8" height="4" rx="2" fill="#c8332a"/>
    <path d="M44 68q6 3 12-1" stroke="#7a3a30" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M62 61l6 3" stroke="#4a4038" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>`),
  om: () => body('#9cc4e0', '<path d="M41 77l9 9 9-9z" fill="#27406b"/><path d="M50 86v14" stroke="#27406b" stroke-width="4"/>') + face('#a87452', `
    <path d="M27 46q3-8 23-8t23 8l-2-7H29z" fill="#1a1410"/><path d="M26 41q0-22 24-22t24 22q-24-7-48 0z" fill="#f0b41e"/><path d="M27 40q23-8 46 0q-6 5-23 4q-17 1-23-4z" fill="#d89a12"/><circle cx="50" cy="19" r="2.4" fill="#d89a12"/>
    ${specs}<path d="M43 67q7 6 14 0" stroke="#6a3a2a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
  veer: () => body('#4f5f3a', '<path d="M38 77q12 12 24 0" stroke="#3a4a2a" stroke-width="3" fill="none"/><path d="M42 80l8 14 8-14" stroke="#a8aeb2" stroke-width="1.6" fill="none"/><rect x="46" y="91" width="8" height="6" rx="2" fill="#c2c8cc"/>') + face('#b07a54', `
    ${shortHair('#1a1410')}<path d="M45 69h10" stroke="#6a3a2a" stroke-width="2.2" stroke-linecap="round"/><path d="M34 45q5-3 9-1M66 45q-5-3-9-1" stroke="#1a1410" stroke-width="2" fill="none"/>`),
  stranger: () => body('#8a4a3a', '<path d="M40 78l10 8 10-8" fill="#6a3a2a"/>') + face(SKIN, `
    <path d="M26 44q0-24 24-24t24 24q-2-10-24-12q-22 2-24 12z" fill="${HAIR}"/>
    <rect x="26" y="30" width="48" height="10" rx="4" fill="#d9a520"/>${tash(HAIR)}`),
};

/** Which portrait a named speaker gets ('stranger' for someone unnamed). */
export function portraitKey(name: string): string {
  const n = name.toLowerCase();
  const keys: Array<[string, string]> = [
    ['kavita', 'kavita'], ['meera', 'meera'], ['farah', 'farah'], ['anwar', 'anwar'], ['pinto', 'pinto'], ['bhosale', 'bhosale'],
    ['ganpat', 'ganpat'], ['agnes', 'agnes'], ['havaldar more', 'more'], ['pawar', 'pawar'], ['bhau', 'bhau'], ['joseph', 'joseph'],
    ['sunita', 'sunita'], ['sewadar', 'sewadar'], ['father', 'father'], ['radio', 'radio'],
    ['kale', 'kale'], ['kamble', 'kamble'], ['sakharam', 'sakharam'], ['kulkarni', 'kulkarni'], ['ramdas', 'ramdas'],
    ['aaji', 'aaji'], ['shalini', 'shalini'], ['souza', 'keeper'], ['baban', 'baban'], ['khalil', 'khalil'], ['nalini', 'nalini'], ['asmita', 'asmita'],
    ['desai', 'desai'], ['joshi', 'joshi'], ['imran', 'imran'], ['sana', 'sana'], ['nana', 'nana'], ['priya', 'priya'], ['mohit', 'mohit'],
    ['meenu', 'meenu'], ['tara', 'tara'], ['chotu', 'chotu'], ['aarav', 'aarav'], ['their mother', 'mother'],
    ['latha', 'latha'], ['rekha', 'rekha'], ['rohan', 'rohan'], ['sonali', 'sonali'], ['kabir', 'kabir'], ['nair', 'nair'], ['kashibai', 'kashibai'], ['patil kaka', 'kaka'],
    ['patil kaki', 'kaki'], ['vastad', 'vastad'], ['nandu', 'nandu'], ['philomena', 'philomena'], ['rathod', 'subedar'], ['veer', 'veer'],
  ];
  for (const [k, v] of keys) if (n.includes(k)) return v;
  // (Too short to look for inside other names.)
  if (n === 'om') return 'om';
  return 'stranger';
}

/** Portrait SVG for a speaker; named survivors each have their own. */
export function portrait(who: Speaker, name = ''): string {
  let art = '';
  switch (who) {
    case 'raj':
      // Blue checked shirt and the satchel strap, as in the 3D scenes.
      art = body('#2f5f9a', '<path d="M30 84h40M26 92h48M42 78v22M58 78v22" stroke="#24497a" stroke-width="2.5"/><path d="M40 77l10 10 10-10" fill="#24497a"/><path d="M30 80l34 20" stroke="#5a3e26" stroke-width="5"/>') + face(SKIN, `
        <path d="M27 46q0-26 23-26t23 26q-4-14-23-14t-23 14z" fill="${HAIR}"/>
        <path d="M40 64q10-5 20 0q-3 4-10 3q-7 1-10-3z" fill="${HAIR}"/>
        <path d="M44 70q6 3 12 0" stroke="#6a3a2a" stroke-width="2" fill="none" stroke-linecap="round"/>`);
      break;
    case 'tanvi':
      art = body('#2f8f88', '<path d="M38 78q12 10 24 0" stroke="#e8b04a" stroke-width="3" fill="none"/>') + face(SKIN_LIGHT, `
        <path d="M25 52q-2-32 25-32t25 32q-3-18-25-20q-22 2-25 20z" fill="${HAIR}"/>
        <circle cx="50" cy="17" r="9" fill="${HAIR}"/>
        <circle cx="50" cy="41" r="2.2" fill="#c8281f"/>
        <path d="M43 68q7 4 14 0" stroke="#8a3a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <rect x="64" y="22" width="16" height="5" rx="2" fill="#9aa2aa" transform="rotate(30 72 24)"/>`);
      break;
    case 'lara':
      art = body('#f2c230') + face(SKIN_LIGHT, `
        <path d="M28 50q-1-28 22-28t22 28q-4-16-22-17q-18 1-22 17z" fill="${HAIR}"/>
        <path d="M27 44q-12 6-10 22q6-4 9-14z M73 44q12 6 10 22q-6-4-9-14z" fill="${HAIR}"/>
        <circle cx="25" cy="44" r="3" fill="#e05a9a"/><circle cx="75" cy="44" r="3" fill="#e05a9a"/>
        <path d="M44 67q6 5 12 0" stroke="#8a3a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`);
      break;
    case 'kavita':
      art = portraitKavita();
      break;
    case 'sheru':
      art = `
        <ellipse cx="50" cy="94" rx="30" ry="16" fill="#a8743a"/>
        <ellipse cx="50" cy="56" rx="24" ry="22" fill="#b8844a"/>
        <path d="M27 40q-10 16-2 30q8-6 8-22z M73 40q10 16 2 30q-8-6-8-22z" fill="#7a4f28"/>
        <ellipse cx="50" cy="66" rx="12" ry="9" fill="#e8c89a"/>
        <ellipse cx="50" cy="61" rx="5" ry="3.6" fill="#1e1712"/>
        <circle cx="41" cy="50" r="3.4" fill="#1e1712"/><circle cx="59" cy="50" r="3.4" fill="#1e1712"/>
        <circle cx="42" cy="49" r="1" fill="#fff"/><circle cx="60" cy="49" r="1" fill="#fff"/>
        <path d="M50 70q0 6 5 7" stroke="#e05a6a" stroke-width="3" fill="none" stroke-linecap="round"/>
        <rect x="32" y="78" width="36" height="5" rx="2" fill="#c8281f"/>`;
      break;
    case 'alert':
      art = `
        <rect x="28" y="12" width="44" height="80" rx="8" fill="#1e2026" stroke="#5a5e66" stroke-width="3"/>
        <rect x="33" y="20" width="34" height="58" rx="3" fill="#c8281f"/>
        <path d="M50 30l14 26H36z" fill="#ffc21a"/><rect x="48" y="38" width="4" height="10" fill="#1e1712"/><circle cx="50" cy="52" r="2" fill="#1e1712"/>
        <rect x="37" y="62" width="26" height="3" rx="1" fill="#f7f2e7"/><rect x="40" y="68" width="20" height="3" rx="1" fill="#f7f2e7"/>`;
      break;
    case 'narrator':
      art = '';
      break;
    default:
      art = (PEOPLE[portraitKey(name)] ?? PEOPLE.stranger!)();
  }
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${art}</svg>`;
}

export const SPEAKER_NAMES: Record<Speaker, string> = {
  narrator: '',
  raj: 'Raj',
  tanvi: 'Tanvi',
  lara: 'Lara',
  kavita: 'Major Kavita · radio',
  alert: 'Phone alert',
  sheru: 'Sheru',
  survivor: '',
};

/** Each speaker's colour, for the name tag in the dialogue box. */
export const SPEAKER_COLOUR: Record<Speaker, string> = {
  narrator: '#6a4a1a',
  raj: '#24497a',
  tanvi: '#c0501f',
  lara: '#b0241c',
  kavita: '#2f6a3a',
  alert: '#a01818',
  sheru: '#8a5a2a',
  survivor: '#6a347a',
};

/** Deterministic pseudo-random numbers for the art. */
function rand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function skyline(r: () => number, base: number, colour: string, lit: number, tall = 1): string {
  let x = -10;
  let out = '';
  while (x < 410) {
    const w = 22 + r() * 40;
    const h = (40 + r() * 110) * tall;
    out += `<rect x="${x.toFixed(0)}" y="${(base - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="${colour}"/>`;
    for (let wy = base - h + 8; wy < base - 8; wy += 12) {
      for (let wx = x + 5; wx < x + w - 6; wx += 9) {
        if (r() < lit) out += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="4" height="6" fill="#ffd98a" opacity="0.85"/>`;
      }
    }
    x += w + 2;
  }
  return out;
}

function hills(r: () => number, base: number, colour: string, amp: number): string {
  // Smooth ridge: a quadratic curve through the midpoints of random peaks.
  const pts: Array<[number, number]> = [];
  for (let x = -40; x <= 440; x += 50 + r() * 30) pts.push([x, base - amp * (0.35 + r() * 0.65)]);
  let d = `M-40 ${base + 200} L${pts[0]![0].toFixed(0)} ${pts[0]![1].toFixed(0)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    d += ` Q${x0.toFixed(0)} ${y0.toFixed(0)} ${((x0 + x1) / 2).toFixed(0)} ${((y0 + y1) / 2).toFixed(0)}`;
  }
  return `<path d="${d} L440 ${base + 200}z" fill="${colour}"/>`;
}

/** A coconut palm silhouette, leaning a little. */
function palm(x: number, base: number, h: number, lean: number, colour: string): string {
  const tx = x + lean;
  const ty = base - h;
  let fronds = '';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI;
    const ex = tx + Math.cos(a) * h * 0.42;
    const ey = ty + Math.sin(a) * h * 0.16 + h * 0.12;
    fronds += `<path d="M${tx} ${ty}Q${((tx + ex) / 2).toFixed(1)} ${(ty - h * 0.14).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${colour}" stroke-width="${(h * 0.05).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
  }
  return `<path d="M${x - 2} ${base}Q${x + lean * 0.2} ${base - h * 0.5} ${tx} ${ty}" stroke="${colour}" stroke-width="${(h * 0.045).toFixed(1)}" fill="none"/>` + fronds;
}

/** An abandoned car seen from three-quarters, door open, slewed across the shoulder. */
function deadCar(x: number, y: number, s: number, body: string): string {
  return `<g transform="translate(${x} ${y}) scale(${s}) rotate(-4)">
    <ellipse cx="0" cy="4" rx="58" ry="7" fill="#000" opacity="0.35"/>
    <path d="M-52 0v-16q2-6 10-8l14-3 12-14q4-4 12-4h30q8 0 12 5l10 13 10 2q6 2 6 9v16z" fill="${body}"/>
    <path d="M-18 -27l9-11q2-2 6-2h12v13z" fill="#2a3240"/><path d="M13 -40h14q5 0 8 4l7 9h-29z" fill="#2a3240"/>
    <path d="M-2 -27l-10 26" stroke="#000" stroke-opacity="0.35"/><path d="M40 -4l-28 -6" stroke="#000" stroke-opacity="0.2"/>
    <path d="M-8 -26l-22 -8v24l22 6z" fill="${body}" opacity="0.85"/>
    <circle cx="-30" cy="0" r="9" fill="#141416"/><circle cx="34" cy="0" r="9" fill="#141416"/>
    <rect x="44" y="-14" width="8" height="5" rx="1" fill="#ffcf7a" opacity="0.55"/>
  </g>`;
}

/** A roadside dhaba: tin roof, a bench, a dark doorway. */
function dhaba(x: number, base: number): string {
  return `<g transform="translate(${x} ${base})">
    <rect x="0" y="-30" width="64" height="30" fill="#6e5544"/><rect x="22" y="-22" width="14" height="22" fill="#1e1a18"/>
    <rect x="42" y="-22" width="14" height="10" fill="#2a2a30"/>
    <path d="M-6 -30l38 -10 38 10z" fill="#8f979e"/><path d="M-6 -30h76v3h-76z" fill="#5b6268"/>
    <rect x="4" y="-8" width="14" height="3" fill="#3a2e26"/>
  </g>`;
}

/** Telephone poles marching to the vanishing point, with a sagging wire. */
function poles(vx: number, vy: number, side: number, colour: string): string {
  let out = '';
  let prev: [number, number] | null = null;
  for (let i = 0; i < 6; i++) {
    const t = 1 / (1 + i * 0.8);
    const x = vx + side * 210 * t;
    const base = vy + 100 * t;
    const h = 120 * t;
    out += `<rect x="${(x - 2 * t).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(4 * t + 0.6).toFixed(1)}" height="${h.toFixed(1)}" fill="${colour}"/>`;
    out += `<rect x="${(x - 12 * t).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(24 * t).toFixed(1)}" height="${(3 * t + 0.5).toFixed(1)}" fill="${colour}"/>`;
    if (prev) out += `<path d="M${prev[0].toFixed(1)} ${prev[1].toFixed(1)}Q${((prev[0] + x) / 2).toFixed(1)} ${((prev[1] + base - h) / 2 + 10 * t).toFixed(1)} ${x.toFixed(1)} ${(base - h).toFixed(1)}" stroke="${colour}" stroke-width="0.8" fill="none"/>`;
    prev = [x, base - h];
  }
  return out;
}

/** A road running to the horizon: tar, shoulders and centre dashes that shrink with distance. */
function road(vx: number, vy: number, tar: string): string {
  let dashes = '';
  for (let i = 0; i < 7; i++) {
    const t0 = 1 / (1 + i * 0.9);
    const t1 = 1 / (1 + (i + 0.45) * 0.9);
    const y0 = vy + 100 * t0;
    const y1 = vy + 100 * t1;
    dashes += `<path d="M${(vx - 3 * t0).toFixed(1)} ${y0.toFixed(1)}L${(vx + 3 * t0).toFixed(1)} ${y0.toFixed(1)}L${(vx + 3 * t1).toFixed(1)} ${y1.toFixed(1)}L${(vx - 3 * t1).toFixed(1)} ${y1.toFixed(1)}z" fill="#e8e0c8" opacity="0.75"/>`;
  }
  return `<path d="M${vx - 14} ${vy}h28l${400 - vx - 14 + 160} ${300 - vy}H${-160}z" fill="${tar}"/>` +
    `<path d="M${vx - 12} ${vy}L-110 300h12L${vx - 10} ${vy}z" fill="#d8d0b8" opacity="0.55"/>` +
    `<path d="M${vx + 12} ${vy}L510 300h-12L${vx + 10} ${vy}z" fill="#d8d0b8" opacity="0.55"/>` + dashes;
}

/** A thin column of smoke from something burning far away. */
function smoke(x: number, base: number, h: number): string {
  let out = '';
  for (let i = 0; i < 6; i++) out += `<ellipse cx="${(x + i * i * 1.4).toFixed(1)}" cy="${(base - i * h / 6).toFixed(1)}" rx="${(5 + i * 3).toFixed(1)}" ry="${(4 + i * 2).toFixed(1)}" fill="#3a3436" opacity="${(0.5 - i * 0.07).toFixed(2)}"/>`;
  return `<circle cx="${x}" cy="${base + 2}" r="3" fill="#ff8a3a" opacity="0.9"/>` + out;
}

function birds(r: () => number, n: number, colour: string): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = 60 + r() * 280;
    const y = 30 + r() * 60;
    const w = 4 + r() * 4;
    out += `<path d="M${(x - w).toFixed(1)} ${y.toFixed(1)}q${(w / 2).toFixed(1)} -3 ${w.toFixed(1)} 0q${(w / 2).toFixed(1)} -3 ${w.toFixed(1)} 0" stroke="${colour}" stroke-width="1.2" fill="none"/>`;
  }
  return out;
}

function stars(r: () => number, n: number): string {
  let out = '';
  for (let i = 0; i < n; i++) out += `<circle cx="${(r() * 400).toFixed(0)}" cy="${(r() * 140).toFixed(0)}" r="${(0.4 + r() * 0.9).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`;
  return out;
}

/** Which scene's gradient ids the glows use (set while drawing one scene). */
let glowId = '';
/** The colours glowing in it. */
const glowCols = new Set<string>();

/** A soft glow (sun, moon, fire or lamp). */
function glow(x: number, y: number, rad: number, colour: string, alpha: number, id = glowId): string {
  // A gradient takes its own colour, not the circle's, so each colour needs one.
  const key = colour.slice(1);
  glowCols.add(key);
  return `<circle cx="${x}" cy="${y}" r="${rad}" fill="url(#sa-glow-${id}-${key})" opacity="${alpha}"/>`;
}

/** A wheel seen side on: tyre, a dark well, a five-spoke rim and the hub. */
function sideWheel(cx: number, cy: number, r: number): string {
  const spokes = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * r * 0.56).toFixed(1)}" y2="${(cy + Math.sin(a) * r * 0.56).toFixed(1)}" stroke="#b8bec6" stroke-width="${(r * 0.16).toFixed(1)}" stroke-linecap="round"/>`;
  }).join('');
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#141417"/><circle cx="${cx}" cy="${cy}" r="${r * 0.86}" fill="none" stroke="#26262b" stroke-width="1.5"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="#2a2d33"/><circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="none" stroke="#c9ced5" stroke-width="1.6"/>` +
    spokes + `<circle cx="${cx}" cy="${cy}" r="${r * 0.16}" fill="#d8dce2"/>`;
}

/**
 * Colonel Rathod's SUV, side on in the staff bay: an olive four-by-four with a split glasshouse,
 * door shuts and handles, black cladding, roof rails, a spare on the tailgate and the roof turret.
 */
function suvSide(id: string): string {
  const paint = `sa-suv-paint-${id}`;
  const glass = `sa-suv-glass-${id}`;
  return `<defs><linearGradient id="${paint}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c7852"/><stop offset="0.45" stop-color="#55603f"/><stop offset="1" stop-color="#363d29"/></linearGradient>` +
    `<linearGradient id="${glass}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a7690"/><stop offset="0.5" stop-color="#22303f"/><stop offset="1" stop-color="#121a24"/></linearGradient></defs>` +
    // Drawn a little smaller and higher than the floor line, so the dialogue box doesn't hide the wheels.
    `<g transform="translate(20 2) scale(0.9)"><ellipse cx="204" cy="291" rx="128" ry="8" fill="#000" opacity="0.5"/>` +
    // Turret on its ring, and the roof rails.
    `<rect x="232" y="184" width="34" height="13" rx="3" fill="#2e3426"/><rect x="226" y="194" width="46" height="5" fill="#252a1f"/>` +
    `<path d="M240 188 L196 181 L196 185 L240 192z" fill="#1e221a"/>` +
    `<rect x="190" y="193" width="104" height="3" rx="1.5" fill="#2a2e24"/><rect x="198" y="193" width="3" height="6" fill="#2a2e24"/><rect x="284" y="193" width="3" height="6" fill="#2a2e24"/>` +
    // Spare wheel on the tailgate.
    `<rect x="306" y="232" width="12" height="32" rx="5" fill="#141417"/><rect x="310" y="240" width="6" height="16" rx="2" fill="#3a3e44"/>` +
    // Body: bonnet, windscreen rake, flat roof, near-upright tailgate, arches cut round the wheels.
    `<path d="M98 270 L98 252 Q98 242 108 240 L160 233 L182 202 Q184 198 190 198 L292 198 Q300 198 302 206 L308 236 L310 268 Q310 274 304 274 L290 274 A22 22 0 0 0 246 274 L162 274 A22 22 0 0 0 118 274 L104 274 Q98 274 98 270Z" fill="url(#${paint})"/>` +
    // Shoulder highlight and the belt line.
    `<path d="M110 241 L160 235 L306 235" stroke="#8a9670" stroke-width="1.2" fill="none" opacity="0.7"/>` +
    // Glasshouse: windscreen-side front window and the rear quarter, with the B-pillar between.
    `<path d="M187 205 L171 231 L238 231 L238 205z" fill="url(#${glass})"/><path d="M244 205 L244 231 L301 231 L297 205z" fill="url(#${glass})"/>` +
    `<path d="M192 207 L184 222" stroke="#9fb6c8" stroke-width="2" opacity="0.35"/>` +
    // Door shuts, handles, and black cladding along the sills and arches.
    `<path d="M240 234 V266 M206 234 V266 M272 234 V266" stroke="#2c3222" stroke-width="1.2"/>` +
    `<rect x="214" y="242" width="10" height="2.5" rx="1" fill="#22261c"/><rect x="250" y="242" width="10" height="2.5" rx="1" fill="#22261c"/>` +
    `<path d="M162 262 H246 V272 H162z" fill="#1e2119"/><path d="M118 274 A22 22 0 0 1 162 274" stroke="#1b1d17" stroke-width="5" fill="none"/><path d="M246 274 A22 22 0 0 1 290 274" stroke="#1b1d17" stroke-width="5" fill="none"/>` +
    // Mirror, bumper with a bull bar, headlight with its glow, indicator and tail light.
    `<path d="M174 226 l-8 -2 v6 l8 1z" fill="#2a2f22"/>` +
    `<rect x="94" y="255" width="16" height="17" rx="3" fill="#1c1e19"/><rect x="92" y="246" width="4" height="24" rx="2" fill="#2a2d26"/>` +
    glow(104, 246, 34, '#fff3c4', 0.85) + `<path d="M100 243 L113 241 L113 249 L100 250z" fill="#fff8e0"/><rect x="113" y="243" width="5" height="4" fill="#ff9d1c"/>` +
    `<rect x="305" y="238" width="5" height="14" rx="1.5" fill="#c8281f"/>` + glow(308, 245, 14, '#ff3a2a', 0.5) +
    sideWheel(140, 274, 19) + sideWheel(268, 274, 19) + '</g>';
}

/** A long house under a tiled roof, its door open on a lit room: the shape every house on the road shares. */
function longHouse(x: number, y: number, w: number, wall: string, dado: string, tile: string, light: string, posts: number): string {
  const h = 58;
  const rows = Array.from({ length: 5 }, (_, i) => `<path d="M${x + 12 - i * 4} ${y - h - 26 + i * 8}H${x + w - 12 + i * 4}" stroke="#000" stroke-width="1" opacity="0.22"/>`).join('');
  const win = [0.14, 0.3, 0.7, 0.86].map((t) => `<rect x="${(x + w * t - 8).toFixed(0)}" y="${y - 42}" width="16" height="20" fill="${light}" opacity="0.8"/><path d="M${(x + w * t).toFixed(0)} ${y - 42}v20M${(x + w * t - 8).toFixed(0)} ${y - 32}h16" stroke="#2a1c12" stroke-width="1.5"/>`).join('');
  return `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${wall}"/><rect x="${x}" y="${y - 20}" width="${w}" height="20" fill="${dado}"/>` +
    `<path d="M${x - 12} ${y - h + 8}L${x + 12} ${y - h - 32}H${x + w - 12}L${x + w + 12} ${y - h + 8}z" fill="${tile}"/>${rows}${win}` +
    `<rect x="${x + w / 2 - 12}" y="${y - 44}" width="24" height="44" fill="${light}"/><rect x="${x + w / 2 - 14}" y="${y - 47}" width="28" height="4" fill="#2a1c12"/>` +
    Array.from({ length: posts }, (_, i) => `<rect x="${(x + 4 + (i * (w - 11)) / Math.max(1, posts - 1)).toFixed(0)}" y="${y - h + 8}" width="3" height="${h - 8}" fill="#2a1c12"/>`).join('') +
    `<rect x="${x - 4}" y="${y}" width="${w + 8}" height="6" fill="#5a5348"/>` + glow(x + w / 2, y - 22, 46, light, 0.45);
}

/** The arched mouth of a tunnel in dressed stone, and the rock it goes into. */
function tunnelMouth(r: () => number, x: number, y: number, w: number): string {
  const rock = Array.from({ length: 16 }, (_, i) => {
    const px = i * 27 - 14 + r() * 10;
    return `<path d="M${px.toFixed(0)} ${y}L${(px + 6).toFixed(0)} ${(y - 90 - r() * 60).toFixed(0)}L${(px + 24).toFixed(0)} ${(y - 100 - r() * 60).toFixed(0)}L${(px + 40).toFixed(0)} ${y}z" fill="${['#5a5048', '#665a4e', '#4f4740'][i % 3]}"/>`;
  }).join('');
  const l = x - w / 2;
  return rock + `<rect x="${l - 26}" y="${y - w * 0.86}" width="${w + 52}" height="${w * 0.86}" fill="#6c685f"/><rect x="${l - 30}" y="${y - w * 0.9}" width="${w + 60}" height="7" fill="#837e73"/>` +
    `<path d="M${l} ${y}v${-w * 0.36}a${w / 2} ${w * 0.4} 0 0 1 ${w} 0v${w * 0.36}z" fill="#0a0b0e"/><path d="M${l} ${y}v${-w * 0.36}a${w / 2} ${w * 0.4} 0 0 1 ${w} 0v${w * 0.36}" fill="none" stroke="#8a857a" stroke-width="7" stroke-dasharray="11 2"/>`;
}

/** Background art for a scene panel. 400 × 300, anchored to the bottom. */
export function sceneArt(bg: SceneBg): string {
  const r = rand(bg.length * 977 + bg.charCodeAt(0));
  glowId = bg;
  glowCols.clear();
  let sky = '';
  let art = '';
  /** Low mist laid over the far layers. */
  let haze = '#ffffff';
  switch (bg) {
    case 'night':
      sky = '#120a1a,#3e1626';
      haze = '#ff5a4a';
      art = stars(r, 40) + glow(320, 60, 70, '#f2e6c8', 0.35) + `<circle cx="320" cy="60" r="18" fill="#f2e6c8" opacity="0.85"/>` +
        skyline(r, 300, '#1e1420', 0.08, 1.6) + glow(200, 240, 220, '#ff3a2a', 0.35) + skyline(r, 300, '#120c12', 0.2, 1.1) +
        Array.from({ length: 5 }, (_, i) => glow(40 + i * 80, 200 + (i % 2) * 20, 22, i % 2 ? '#ff3a2a' : '#3a8aff', 0.8)).join('') +
        smoke(90, 180, 90) + smoke(300, 170, 110);
      break;
    case 'building':
    case 'garage':
      sky = bg === 'garage' ? '#16181e,#2e3138' : '#221c20,#3e3234';
      haze = '#dfe6ff';
      art = `<rect x="0" y="200" width="400" height="100" fill="#26262a"/>` +
        Array.from({ length: 8 }, (_, i) => `<rect x="${i * 60 - 10}" y="${206 + (i % 3) * 30}" width="40" height="2" fill="#f2c230" opacity="0.35"/>`).join('') +
        Array.from({ length: 5 }, (_, i) => `<rect x="${i * 90}" y="40" width="22" height="200" fill="#46464c"/><rect x="${i * 90}" y="210" width="22" height="30" fill="#c9a42a" opacity="0.6"/>`).join('') +
        `<rect x="0" y="36" width="400" height="10" fill="#4e4e55"/>` + glow(200, 56, 110, '#dfe6ff', 0.4) + `<rect x="150" y="50" width="100" height="6" fill="#eef2ff" opacity="0.85"/>` +
        (bg === 'garage'
          ? `<g transform="translate(70 120)"><rect width="78" height="44" fill="#2f3a2a"/><rect x="3" y="3" width="72" height="38" fill="none" stroke="#e8e4d8" stroke-width="2"/><text x="39" y="20" fill="#f2c230" font-size="10" font-weight="700" text-anchor="middle" font-family="sans-serif">GOVT. STAFF</text><text x="39" y="33" fill="#f2c230" font-size="10" font-weight="700" text-anchor="middle" font-family="sans-serif">PARKING</text></g>`
          : '') +
        suvSide(bg);
      break;
    case 'radio':
      sky = '#0d0f14,#1c222e';
      haze = '#3a4a5a';
      art = stars(r, 20) + hills(r, 160, '#0f141c', 30) + `<rect x="0" y="180" width="400" height="120" fill="#202024"/><rect x="0" y="176" width="400" height="8" fill="#36363c"/>` +
        `<rect x="140" y="200" width="120" height="44" rx="6" fill="#111"/>` + glow(185, 219, 50, '#3fd07a', 0.45) + `<rect x="150" y="210" width="70" height="18" rx="2" fill="#3fd07a" opacity="0.85"/>` +
        `<path d="M154 222l8-6 6 8 8-10 8 12 8-8 8 4" stroke="#0d2a18" stroke-width="1.5" fill="none"/>` +
        `<circle cx="238" cy="222" r="9" fill="#5a5e66"/><path d="M60 300q10-90 80-100" stroke="#1c1c1f" stroke-width="18" fill="none"/>`;
      break;
    case 'toll':
      sky = '#262636,#7a5060';
      haze = '#f0b0a0';
      art = glow(330, 150, 120, '#ffb080', 0.4) + hills(r, 200, '#3a3446', 40) + hills(r, 222, '#2a2838', 30) + `<rect x="0" y="220" width="400" height="80" fill="#36373c"/>` +
        `<rect x="20" y="114" width="360" height="26" fill="#d8d2c4"/><rect x="20" y="138" width="360" height="4" fill="#9a948a"/>` +
        Array.from({ length: 4 }, (_, i) => `<rect x="${40 + i * 95}" y="142" width="40" height="80" fill="#c9c1ad"/><rect x="${46 + i * 95}" y="156" width="28" height="22" fill="#1e2a38"/><rect x="${80 + i * 95}" y="196" width="50" height="6" fill="${i % 2 ? '#c8281f' : '#f7f2e7'}" transform="rotate(-60 ${80 + i * 95} 199)"/>`).join('') +
        deadCar(320, 262, 0.55, '#7a2b2b') + Array.from({ length: 6 }, () => `<rect x="${(r() * 400).toFixed(0)}" y="${(240 + r() * 50).toFixed(0)}" width="10" height="2" fill="#e8e4d8" opacity="0.4"/>`).join('');
      break;
    case 'ride':
      // Over the bonnet at night: two pools of light on an empty road.
      sky = '#0a0d18,#1a2036';
      haze = '#2a3450';
      art = stars(r, 26) + hills(r, 170, '#10141f', 26) + `<rect x="0" y="176" width="400" height="124" fill="#14161a"/><path d="M186 178h28l150 122H36z" fill="#26272c"/>` +
        `<path d="M196 180h8l70 120H126z" fill="#fff1c8" opacity="0.28"/>` + glow(200, 214, 90, '#fff1c8', 0.35) +
        `<path d="M0 252q200 -46 400 0v48H0z" fill="#0c0e10"/>` + `<circle cx="164" cy="184" r="1.6" fill="#d8ff8a"/><circle cx="169" cy="184" r="1.6" fill="#d8ff8a"/><circle cx="232" cy="186" r="1.6" fill="#d8ff8a"/><circle cx="237" cy="186" r="1.6" fill="#d8ff8a"/>`;
      break;
    case 'roadblock':
      // Wrecks from kerb to kerb, and a yellow pickup beyond them.
      sky = '#3a4a62,#d8a890';
      haze = '#f0c8a8';
      art = glow(300, 160, 130, '#ffd0a0', 0.6) + hills(r, 190, '#5a5a6e', 30) + `<rect x="0" y="196" width="400" height="104" fill="#3c3b40"/><rect x="0" y="186" width="400" height="12" fill="#a8a294"/>` +
        `<rect x="262" y="172" width="74" height="26" rx="4" fill="#e0a81c"/><rect x="306" y="156" width="26" height="20" rx="4" fill="#e0a81c"/>` +
        deadCar(60, 236, 0.9, '#7a2b2b') + deadCar(160, 226, 0.8, '#5a7a96') + deadCar(250, 240, 0.95, '#8a9098') + deadCar(345, 250, 0.9, '#3a3432');
      break;
    case 'road':
      // An abandoned highway at dusk: low sun, hazy hills, palms, a shut dhaba and a dead car.
      sky = '#3a2a44,#e8a07a';
      haze = '#f6c49a';
      art = glow(250, 168, 150, '#ffd29a', 0.7) + `<circle cx="250" cy="170" r="20" fill="#ffe2b0" opacity="0.9"/>` + birds(r, 5, '#2a1e2a') +
        hills(r, 186, '#8a6a72', 34) + hills(r, 196, '#6a5260', 40) + smoke(80, 186, 80) +
        `<rect x="0" y="194" width="400" height="106" fill="#4a3c3e"/>` + road(200, 196, '#2e2c30') +
        poles(200, 196, 1, '#2a2026') +
        dhaba(20, 210) + palm(70, 214, 54, -6, '#2a2028') + palm(8, 250, 96, 10, '#1e161c') + palm(380, 250, 110, -14, '#1e161c') +
        deadCar(318, 236, 0.85, '#8a6a2a') + `<path d="M232 210l6 -6 3 3z" fill="#c8281f"/><rect x="236" y="204" width="1.5" height="8" fill="#e8e4d8"/>`;
      break;
    case 'ghat':
      sky = '#7a8a98,#c9d2d8';
      haze = '#eef2f4';
      art = hills(r, 140, '#8a9a96', 50) + hills(r, 170, '#6a7a6a', 60) +
        `<rect x="0" y="150" width="400" height="40" fill="#e8eef2" opacity="0.5"/>` + hills(r, 200, '#4f6a4a', 70) + hills(r, 240, '#3a5236', 50) +
        `<path d="M0 262q200-34 400 0v38H0z" fill="#38393e"/>` +
        Array.from({ length: 10 }, (_, i) => `<rect x="${i * 42}" y="${250 + Math.abs(5 - i) * 0.6}" width="20" height="9" fill="${i % 2 ? '#1c1c1f' : '#e8e4d8'}"/>`).join('') +
        '';
      break;
    case 'pump':
      sky = '#141a28,#343a4c';
      haze = '#f4f8ff';
      art = stars(r, 25) + hills(r, 220, '#1c2232', 30) + `<rect x="0" y="230" width="400" height="70" fill="#36373c"/>` + glow(200, 120, 180, '#f4f8ff', 0.25) +
        `<rect x="40" y="108" width="320" height="18" fill="#e6e2da"/><rect x="40" y="108" width="320" height="5" fill="#2f7a4a"/>` +
        `<rect x="44" y="126" width="312" height="4" fill="#f4f8ff" opacity="0.85"/>` +
        [90, 200, 310].map((x) => `<rect x="${x - 4}" y="130" width="8" height="100" fill="#c9c1ad"/><rect x="${x - 14}" y="180" width="28" height="50" fill="#e6e2da"/><rect x="${x - 14}" y="180" width="28" height="10" fill="#2f7a4a"/><rect x="${x - 8}" y="196" width="16" height="10" fill="#1e2a38"/>`).join('') +
        `<ellipse cx="200" cy="262" rx="160" ry="10" fill="#f4f8ff" opacity="0.08"/>`;
      break;
    case 'camp':
      sky = '#0d121e,#2a2a3a';
      haze = '#ffcf7a';
      art = stars(r, 35) + hills(r, 200, '#141a24', 40) + `<rect x="0" y="210" width="400" height="90" fill="#463c2e"/>` +
        glow(75, 80, 60, '#fff3c4', 0.6) + glow(325, 80, 60, '#fff3c4', 0.6) +
        `<path d="M75 80L20 230h110z" fill="#fff3c4" opacity="0.06"/><path d="M325 80L270 230h110z" fill="#fff3c4" opacity="0.06"/>` +
        `<rect x="60" y="90" width="30" height="130" fill="#5a5448"/><rect x="310" y="90" width="30" height="130" fill="#5a5448"/>` +
        `<rect x="50" y="82" width="50" height="12" fill="#3a3630"/><rect x="300" y="82" width="50" height="12" fill="#3a3630"/>` +
        `<rect x="90" y="140" width="220" height="80" fill="#566652"/>` +
        Array.from({ length: 22 }, (_, i) => `<rect x="${94 + i * 10}" y="140" width="3" height="80" fill="#3a463a"/>`).join('') +
        `<path d="M90 140q10-8 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0" stroke="#7a7e80" stroke-width="2" fill="none"/>` +
        Array.from({ length: 14 }, () => `<ellipse cx="${(r() * 400).toFixed(0)}" cy="${(232 + r() * 30).toFixed(0)}" rx="7" ry="16" fill="#221e18"/>`).join('');
      break;
    case 'godown':
      // Bhiwandi: a row of warehouse sheds under sodium light, shutters half up, sacks on the dock.
      sky = '#1a1a26,#4a3a3a';
      haze = '#ffcf8a';
      art = stars(r, 15) + hills(r, 190, '#241e26', 20) + `<rect x="0" y="200" width="400" height="100" fill="#3a3632"/>` +
        [20, 150, 280].map((x, i) => `<rect x="${x}" y="120" width="110" height="82" fill="${i === 1 ? '#8a7e6a' : '#7a705e'}"/><path d="M${x - 6} 122L${x + 55} 98L${x + 116} 122z" fill="#5a5e66"/>` +
          `<rect x="${x + 12}" y="150" width="38" height="52" fill="#6f747a"/><rect x="${x + 60}" y="${150 + i * 10}" width="38" height="${52 - i * 10}" fill="#6f747a"/><rect x="${x + 60}" y="150" width="38" height="${i * 10}" fill="#121216"/>` +
          glow(x + 55, 130, 30, '#ffcf8a', 0.7)).join('') +
        Array.from({ length: 10 }, (_, i) => `<ellipse cx="${60 + i * 26}" cy="${218 + (i % 2) * 6}" rx="12" ry="7" fill="#b09a6a"/>`).join('') +
        deadCar(330, 262, 0.7, '#c8672a');
      break;
    case 'clinic':
      // Malegaon: a white clinic with a red cross, an ambulance and a tent.
      sky = '#3a4a5a,#c8b8a8';
      haze = '#f4f2ee';
      art = hills(r, 200, '#7a7468', 24) + `<rect x="0" y="210" width="400" height="90" fill="#5a5040"/>` +
        `<rect x="140" y="110" width="200" height="100" fill="#ece6d8"/><rect x="140" y="104" width="200" height="8" fill="#cfc8b6"/>` +
        Array.from({ length: 10 }, (_, i) => `<rect x="${152 + (i % 5) * 38}" y="${122 + Math.floor(i / 5) * 40}" width="22" height="24" fill="${i % 3 === 1 ? '#ffe4a8' : '#2a3440'}"/>`).join('') +
        `<rect x="300" y="64" width="32" height="32" fill="#f4f2ee"/><rect x="311" y="68" width="10" height="24" fill="#e02a2a"/><rect x="304" y="75" width="24" height="10" fill="#e02a2a"/>` +
        glow(316, 80, 40, '#ff4a4a', 0.4) + `<path d="M20 214L60 170L100 214z" fill="#e8e4da"/><rect x="54" y="184" width="12" height="12" fill="#e02a2a"/>` +
        deadCar(250, 258, 0.9, '#f4f2ee') + `<rect x="236" y="226" width="12" height="5" fill="#4a8aff"/>` + glow(242, 228, 18, '#4a8aff', 0.8);
      break;
    case 'flyover':
      // Panvel: the flyover deck overhead on pillars, a green gantry board, a car with hazards on.
      sky = '#2a2a3a,#8a6a6a';
      haze = '#f0b0a0';
      art = skyline(r, 200, '#3a3440', 0.15, 1.2) + `<rect x="0" y="200" width="400" height="100" fill="#36373c"/>` +
        `<rect x="0" y="92" width="400" height="22" fill="#a8a49a"/><rect x="0" y="86" width="400" height="8" fill="#bdb8ac"/>` +
        [40, 160, 280].map((x) => `<rect x="${x}" y="114" width="26" height="90" fill="#b2ada0"/><rect x="${x + 4}" y="150" width="18" height="20" fill="${['#d8432f', '#2e6fb7', '#f2c230'][x % 3]}"/>`).join('') +
        `<rect x="330" y="120" width="8" height="90" fill="#7a7e84"/><rect x="250" y="126" width="120" height="44" fill="#1f6a3a" stroke="#fff" stroke-width="2"/>` +
        `<text x="310" y="146" fill="#fff" font-size="13" font-weight="900" text-anchor="middle" font-family="sans-serif">PANVEL</text><text x="310" y="162" fill="#fff" font-size="9" text-anchor="middle" font-family="sans-serif">Pune · Goa</text>` +
        deadCar(120, 250, 0.8, '#9aa6b4') + glow(92, 246, 14, '#ffa020', 0.9) + glow(148, 246, 14, '#ffa020', 0.9);
      break;
    case 'bridge':
      // Pune: an army post at the river bridge. Sandbags, a striped boom, the flag, water behind.
      sky = '#4a5a6a,#d8c4a0';
      haze = '#f6e4c4';
      art = hills(r, 170, '#6a6a5a', 26) + `<rect x="0" y="176" width="400" height="34" fill="#4a6a6a"/>` +
        `<rect x="250" y="168" width="150" height="10" fill="#3a3b40"/>` + Array.from({ length: 8 }, (_, i) => `<rect x="${252 + i * 19}" y="158" width="3" height="10" fill="#c8c2b4"/>`).join('') + `<rect x="250" y="158" width="150" height="2" fill="#c8c2b4"/>` +
        `<rect x="0" y="208" width="400" height="92" fill="#5a5040"/>` +
        Array.from({ length: 12 }, (_, i) => `<ellipse cx="${60 + (i % 6) * 18}" cy="${222 - Math.floor(i / 6) * 9}" rx="10" ry="5" fill="#8a7a5a"/>`).join('') +
        `<rect x="200" y="180" width="40" height="34" fill="#6a7a52"/><path d="M196 182L220 170L244 182z" fill="#6f747a"/>` +
        `<rect x="290" y="190" width="6" height="28" fill="#3a3e44"/><path d="M293 192L360 150" stroke="#d8282a" stroke-width="5" stroke-dasharray="8 8"/>` +
        `<rect x="168" y="120" width="3" height="94" fill="#c8c2b4"/><rect x="171" y="122" width="30" height="7" fill="#f08a2a"/><rect x="171" y="129" width="30" height="7" fill="#f4f2ee"/><rect x="171" y="136" width="30" height="7" fill="#2a8a3a"/>`;
      break;
    case 'jetty':
      // Pen: the fishing creek. Huts with clay tiles, painted boats on the mud, nets drying, palms.
      sky = '#e8a07a,#f6d6a6';
      haze = '#ffe6c0';
      art = glow(300, 150, 120, '#ffd29a', 0.6) + birds(r, 6, '#4a3a3a') + `<rect x="0" y="160" width="400" height="50" fill="#5a8a8a"/>` +
        `<path d="M0 172h400" stroke="#f6d6a6" stroke-width="2" opacity="0.5"/><rect x="0" y="206" width="400" height="94" fill="#7a5a44"/>` +
        [20, 90].map((x) => `<rect x="${x}" y="176" width="56" height="34" fill="#d8c8a8"/><path d="M${x - 6} 178L${x + 28} 160L${x + 62} 178z" fill="#a8543a"/><rect x="${x + 36}" y="188" width="10" height="22" fill="#2e6fb7"/>`).join('') +
        `<path d="M170 214q40 18 90 0l-8 10h-74z" fill="#2e6fb7"/><path d="M170 214h90" stroke="#f2c230" stroke-width="3"/>` +
        `<path d="M270 224q30 14 70 0l-6 8h-58z" fill="#d8432f"/>` + `<rect x="300" y="170" width="70" height="4" fill="#7a5a3a"/>` +
        `<rect x="186" y="178" width="2" height="30" fill="#a8945a"/><rect x="236" y="178" width="2" height="30" fill="#a8945a"/><rect x="188" y="180" width="48" height="22" fill="#2f6a5a" opacity="0.8"/>` +
        palm(150, 210, 90, -6, '#3a2e2e') + palm(386, 250, 120, -12, '#2a2020');
      break;
    case 'church':
      // Ratnagiri: a white church with a bell tower behind a red laterite wall, palms either side.
      sky = '#6a8ab0,#e8d6b8';
      haze = '#fff0d8';
      art = hills(r, 196, '#7a8a7a', 22) + `<rect x="0" y="206" width="400" height="94" fill="#7a5040"/>` +
        `<rect x="160" y="110" width="120" height="96" fill="#f6f4ee"/><path d="M156 112L220 70L284 112z" fill="#f6f4ee"/><rect x="216" y="50" width="8" height="26" fill="#f6f4ee"/><rect x="208" y="58" width="24" height="7" fill="#f6f4ee"/>` +
        `<circle cx="220" cy="128" r="13" fill="#4a7ad0"/><path d="M204 206v-34a16 16 0 0 1 32 0v34z" fill="#5a3a26"/>` +
        `<rect x="112" y="70" width="34" height="136" fill="#f2efe6"/><rect x="118" y="90" width="22" height="22" fill="#2a2a2e"/><ellipse cx="129" cy="70" rx="20" ry="16" fill="#e8e4da"/><rect x="127" y="40" width="4" height="18" fill="#f6f4ee"/><rect x="121" y="46" width="16" height="4" fill="#f6f4ee"/>` +
        `<rect x="0" y="196" width="196" height="20" fill="#9a4a32"/><rect x="244" y="196" width="156" height="20" fill="#9a4a32"/><rect x="0" y="194" width="196" height="4" fill="#b85e40"/><rect x="244" y="194" width="156" height="4" fill="#b85e40"/>` +
        palm(40, 210, 110, 8, '#3a2e2e') + palm(350, 214, 120, -10, '#3a2e2e') + deadCar(320, 258, 0.8, '#f2c230');
      break;
    case 'farm':
      // Parola: a farmhouse in the fields, haystacks, a fence of split bamboo.
      sky = '#0d1220,#2a2a34';
      haze = '#ffb860';
      art = stars(r, 40) + glow(70, 50, 50, '#e8ecff', 0.4) + `<circle cx="70" cy="50" r="13" fill="#e8ecff" opacity="0.9"/>` + hills(r, 200, '#161c26', 18) + `<rect x="0" y="208" width="400" height="92" fill="#3a3026"/>` +
        longHouse(170, 208, 150, '#8a6f4c', '#5f4a32', '#5a3226', '#ffc070', 6) +
        [[60, 28], [112, 22]].map(([x, w]) => `<path d="M${x! - w!} 212q2 -46 ${w} -52q${w! - 2} 6 ${w} 52z" fill="#8f7440"/>`).join('') +
        Array.from({ length: 34 }, (_, i) => `<rect x="${i * 12}" y="${214 + (i % 3)}" width="2.5" height="18" fill="#6f5a36"/>`).join('') + `<path d="M0 220h400M0 228h400" stroke="#6f5a36" stroke-width="1.5"/>`;
      break;
    case 'wada':
      // South of Satara: a stone gate with a name on it, one house lit behind it.
      sky = '#0b101c,#242632';
      haze = '#c8d0e8';
      art = stars(r, 45) + hills(r, 196, '#141a24', 26) + `<rect x="0" y="210" width="400" height="90" fill="#342c26"/>` +
        `<rect x="10" y="176" width="70" height="34" fill="#2c2a2a"/><path d="M2 178L45 154L88 178z" fill="#241c1a"/><rect x="330" y="178" width="66" height="32" fill="#2c2a2a"/><path d="M322 180L363 156L404 180z" fill="#241c1a"/>` +
        longHouse(125, 206, 150, '#8f9a96', '#3a525e', '#54302a', '#ffb860', 6) +
        `<rect x="0" y="208" width="168" height="20" fill="#5a5448"/><rect x="232" y="208" width="168" height="20" fill="#5a5448"/>` +
        `<rect x="164" y="166" width="13" height="64" fill="#6e675b"/><rect x="223" y="166" width="13" height="64" fill="#6e675b"/><rect x="156" y="158" width="88" height="9" fill="#4a3222"/>` +
        `<rect x="177" y="168" width="46" height="13" fill="#39452c"/><text x="200" y="178" fill="#f2ecdc" font-size="8" font-weight="900" text-anchor="middle" font-family="sans-serif">RATHOD</text>` +
        `<rect x="300" y="110" width="3" height="100" fill="#c8c2b4"/><rect x="303" y="112" width="30" height="7" fill="#d9782a"/><rect x="303" y="119" width="30" height="7" fill="#eee9de"/><rect x="303" y="126" width="30" height="7" fill="#2f7a3f"/>`;
      break;
    case 'hall':
      // Kolhapur: the wrestling hall alone in the cane, every lamp in it lit.
      sky = '#0e0f1c,#33262c';
      haze = '#ffb860';
      art = stars(r, 30) + `<rect x="0" y="208" width="400" height="92" fill="#3a2c24"/>` + longHouse(95, 208, 210, '#b0966c', '#8f3f2a', '#6a382a', '#ffc878', 0) +
        `<rect x="150" y="146" width="100" height="16" fill="#8f3f2a" stroke="#4a2f1e" stroke-width="2"/><text x="200" y="158" fill="#ffe9a0" font-size="10" font-weight="900" text-anchor="middle" font-family="sans-serif">JAI BAJRANG TALIM</text>` +
        Array.from({ length: 22 }, (_, i) => { const x = 40 + i * 15; return glow(x, 138 + Math.sin((i / 21) * Math.PI) * 12, 7, '#ffd890', 0.9) + `<circle cx="${x}" cy="${(138 + Math.sin((i / 21) * Math.PI) * 12).toFixed(1)}" r="1.8" fill="#ffe9b8"/>`; }).join('') +
        Array.from({ length: 40 }, (_, i) => { const x = i < 20 ? i * 4.4 : 312 + (i - 20) * 4.6; const h = 44 + r() * 26; return `<path d="M${x.toFixed(0)} 214q${(r() * 6 - 3).toFixed(1)} ${(-h * 0.6).toFixed(0)} ${(r() * 10 - 5).toFixed(1)} ${(-h).toFixed(0)}" stroke="${i % 2 ? '#3a5028' : '#2f4422'}" stroke-width="2.4" fill="none"/>`; }).join('');
      break;
    case 'riverbank':
      // The river: stone steps down to brown water, a tarred boat, huts, the far bank in trees.
      sky = '#8a9aa0,#e6d2a8';
      haze = '#f2e2bc';
      art = hills(r, 160, '#7a8068', 22) + `<rect x="0" y="168" width="400" height="48" fill="#66785f"/>` +
        Array.from({ length: 24 }, (_, i) => `<circle cx="${i * 17.5}" cy="${(166 - r() * 8).toFixed(0)}" r="${(8 + r() * 6).toFixed(0)}" fill="${i % 2 ? '#4f6238' : '#5d6e40'}"/>`).join('') +
        `<path d="M60 186h80M200 196h120M20 204h70" stroke="#dcd6b4" stroke-width="1.6" opacity="0.5"/><path d="M96 192q50 20 104 0l-12 12h-80z" fill="#3a2a1e"/><path d="M96 192h104" stroke="#8a6a44" stroke-width="3"/>` +
        `<rect x="0" y="214" width="400" height="86" fill="#75654a"/>` + [0, 1, 2, 3].map((i) => `<rect x="${226 - i * 4}" y="${206 + i * 8}" width="${96 + i * 8}" height="8" fill="${i % 2 ? '#857d6f' : '#988f80'}"/>`).join('') +
        [30, 340].map((x) => `<rect x="${x}" y="190" width="52" height="34" fill="#a8764a"/><path d="M${x - 10} 194L${x + 26} 162L${x + 62} 194z" fill="#968050"/><rect x="${x + 32}" y="202" width="11" height="22" fill="#2e6f9a"/>`).join('');
      break;
    case 'beach':
      // Ganpatipule: white sand, surf, palms, and the little shrine on the rocks.
      sky = '#7ab0c8,#e4eee4';
      haze = '#ffffff';
      art = birds(r, 7, '#5a6a70') + `<rect x="0" y="150" width="400" height="60" fill="#2f7f96"/>` +
        [168, 184, 200].map((y, i) => `<path d="M0 ${y}q25 -5 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" stroke="#f4faf8" stroke-width="${1.4 + i}" fill="none" opacity="${0.4 + i * 0.2}"/>`).join('') +
        `<path d="M250 190q20-26 50-22 30-14 60 4 24 4 40 0v30H250z" fill="#4c463f"/><rect x="318" y="140" width="26" height="26" fill="#efe8d8"/><path d="M316 141q15-34 30 0z" fill="#e8903a"/><path d="M331 120v-20l16 6-16 6" stroke="#c8a040" stroke-width="1.5" fill="#e0601e"/>` +
        `<path d="M0 208q200-12 400 0v92H0z" fill="#d6c294"/><path d="M120 226q44 22 96 0l-10 20h-74z" fill="#2e6fb7"/><path d="M118 226h100" stroke="#f2c230" stroke-width="4"/>` +
        palm(48, 236, 130, 14, '#3a5a34') + palm(84, 230, 96, -10, '#44683c') + palm(372, 236, 120, -12, '#3a5a34');
      break;
    case 'headland':
      // Jaitapur: the lighthouse on its headland, the lamp lit, the keeper's cottage below.
      sky = '#5a5a7a,#f0a878';
      haze = '#ffe0b8';
      art = `<rect x="0" y="176" width="400" height="40" fill="#2f6276"/><path d="M0 188h120M200 196h150" stroke="#f4c8a0" stroke-width="1.6" opacity="0.6"/>` +
        `<path d="M250 62L0 20v70zM250 62L400 34v52z" fill="#fff0c0" opacity="0.16"/><path d="M0 214q90-26 190-22t210 6v102H0z" fill="#5f5a42"/>` +
        `<path d="M236 80h28l8 122h-44z" fill="#ece7da"/><path d="M234.500 104h31l1.600 20h-34.200zM231.500 148h37l1.400 20h-39.800z" fill="#b8322a"/><rect x="230" y="74" width="40" height="7" fill="#e4dfd2"/><rect x="240" y="52" width="20" height="22" fill="#fff4c8"/><path d="M236 53q14-20 28 0z" fill="#a02a22"/>` + glow(250, 62, 60, '#fff0c0', 0.95) +
        `<rect x="90" y="178" width="70" height="34" fill="#ece6d8"/><path d="M82 180L96 158H154L168 180z" fill="#a84e32"/><rect x="130" y="190" width="12" height="22" fill="#2e6f9a"/><rect x="104" y="188" width="14" height="13" fill="#ffd890"/>` +
        Array.from({ length: 34 }, (_, i) => { const x = i * 12 + r() * 6; return `<path d="M${x.toFixed(0)} 300q3 -14 ${(6 + r() * 6).toFixed(0)} ${(-20 - r() * 14).toFixed(0)}" stroke="${i % 2 ? '#8a8a4e' : '#6f7a42'}" stroke-width="2" fill="none"/>`; }).join('');
      break;
    case 'dam':
      // Vaitarna: the wall with its three gates, the lake behind it and the gorge below.
      sky = '#8fb4d4,#dfe9ea';
      haze = '#eaf2f4';
      art = hills(r, 120, '#8aa39a', 60) + hills(r, 150, '#5f8a4e', 46) + `<rect x="0" y="146" width="400" height="26" fill="#2f6fa0"/><path d="M20 156h90M180 162h120" stroke="#cfe2ee" stroke-width="1.4" opacity="0.6"/>` +
        `<path d="M0 168h400v12H0z" fill="#a19b8b"/><path d="M0 180h400l-46 78H46z" fill="#8d8778"/>` + Array.from({ length: 5 }, (_, i) => `<path d="M${(10 + i * 9).toFixed(0)} ${194 + i * 13}H${390 - i * 9}" stroke="#7a7466" stroke-width="2"/>`).join('') +
        [128, 178, 228].map((x, i) => `<path d="M${x} 180h44l${4 + i * 2} 78h${-52 + i * 2}z" fill="#6d6f6e"/><rect x="${x}" y="176" width="44" height="20" fill="#3d5c74"/><rect x="${x - 7}" y="172" width="7" height="60" fill="#958f7f"/>`).join('') +
        `<rect x="272" y="172" width="7" height="60" fill="#958f7f"/>` + Array.from({ length: 21 }, (_, i) => `<rect x="${i * 20}" y="160" width="2" height="9" fill="#d9b13a"/>`).join('') + `<path d="M0 161h400" stroke="#d9b13a" stroke-width="1.6"/>` +
        `<path d="M340 168v-20h34v20z" fill="#e3dcc8"/><path d="M334 149L357 134L380 149z" fill="#9c4f38"/>` +
        `<path d="M0 214q70 14 110 44l20 42H0zM400 214q-70 14-110 44l-20 42h130z" fill="#4a7a3e"/><path d="M110 258h180l-20 42H130z" fill="#8b867a"/><path d="M186 258q10 20-6 42h44q-16-20-6-42z" fill="#4f7a70"/>`;
      break;
    case 'ropeway':
      // Tiger Point: cloud up to the brim of the valley, a yellow cabin on its wire, the station on the right.
      sky = '#6fa6dc,#dbe9f2';
      haze = '#ffffff';
      art = `<path d="M40 150l6-34h58l8 34zM236 158l5-22h44l6 22z" fill="#8f8f86"/><path d="M44 126h62l2 10H42zM238 142h50l1 6h-52z" fill="#7a7a70" opacity="0.6"/><path d="M46 116h58l-2-5H50zM241 136h44l-3-4h-38z" fill="#6f8a4e"/>` +
        [[158, '#dfe8f2'], [178, '#eef3f8'], [204, '#ffffff']].map(([y, c], j) => `<path d="M0 ${y}${Array.from({ length: 11 }, () => `q${(9 + r() * 4).toFixed(0)} ${(-10 - r() * 12 - j * 3).toFixed(0)} ${j % 2 ? 40 : 38} ${(r() * 4 - 2).toFixed(0)}`).join('')}V300H0z" fill="${c}"/>`).join('') +
        `<path d="M318 92Q200 116 60 84" stroke="#3f4247" stroke-width="2" fill="none"/><path d="M196 104v18" stroke="#3f4247" stroke-width="2.4"/><rect x="176" y="120" width="40" height="34" rx="8" fill="#f0b41e"/><rect x="180" y="126" width="32" height="13" rx="3" fill="#bfe0ee"/><circle cx="187" cy="134" r="3.4" fill="#a87452"/><circle cx="196" cy="135" r="3.4" fill="#8a5a3c"/><circle cx="205" cy="134" r="3.4" fill="#a87452"/><path d="M176 146h40" stroke="#c98a12" stroke-width="3"/>` +
        `<path d="M288 236q50-16 112-14v78H270z" fill="#6f8a4e"/><path d="M302 226h98v14h-98z" fill="#a39c8f"/><path d="M310 226V96M392 226V96M352 226v-126" stroke="#2f7f82" stroke-width="6"/><path d="M294 98L350 78L400 92v12z" fill="#9c6a50"/><rect x="306" y="100" width="94" height="16" fill="#e8e2cf"/><text x="353" y="112" font-family="sans-serif" font-size="11" font-weight="700" text-anchor="middle" fill="#1f2a33">TIGER POINT</text>` +
        `<path d="M302 208h98M302 194h98" stroke="#2f7f82" stroke-width="2.4"/>`;
      break;
    case 'villa':
      // Siolim: an old villa over the beach, a white cross before it, palms and the sea.
      sky = '#0c1424,#2c3a50';
      haze = '#ffd090';
      art = stars(r, 45) + glow(320, 56, 60, '#e8ecff', 0.45) + `<circle cx="320" cy="56" r="14" fill="#eef0ff"/><rect x="0" y="176" width="400" height="34" fill="#1f4656"/><path d="M290 180h60M298 188h46M306 196h30" stroke="#cfe0f0" stroke-width="1.5" opacity="0.6"/>` +
        `<rect x="0" y="206" width="400" height="94" fill="#5a4634"/>` + longHouse(110, 208, 170, '#c9a24e', '#8a5a28', '#7f3f2c', '#ffc070', 7) +
        `<path d="M168 158L195 134L222 158z" fill="#efe8d2"/><rect x="170" y="158" width="6" height="50" fill="#efe8d2"/><rect x="214" y="158" width="6" height="50" fill="#efe8d2"/>` +
        `<rect x="0" y="210" width="170" height="14" fill="#d6cfbd"/><rect x="222" y="210" width="178" height="14" fill="#d6cfbd"/><rect x="306" y="186" width="6" height="30" fill="#e6e0d0"/><rect x="299" y="193" width="20" height="6" fill="#e6e0d0"/>` +
        palm(60, 216, 116, -8, '#141a1c') + palm(372, 220, 126, 10, '#141a1c') + `<path d="M20 252q34 16 78 0l-8 10h-62z" fill="#2e6fb7"/><path d="M20 252h78" stroke="#f2c230" stroke-width="3"/>`;
      break;
    case 'tunnel':
      // A road tunnel: a red cross over the lane, a car stopped at its mouth.
      sky = '#8a9a98,#c8d0c4';
      haze = '#e8ece4';
      art = tunnelMouth(r, 200, 212, 130) + `<rect x="0" y="210" width="400" height="90" fill="#3a3b3e"/><path d="M135 212L90 300H310L265 212z" fill="#33343a"/><path d="M198 214v18M197 240v24" stroke="#d8d0b8" stroke-width="3"/>` +
        glow(172, 138, 24, '#ff4a34', 0.8) + `<path d="M166 132l12 12M178 132l-12 12" stroke="#ff4a34" stroke-width="3.5"/>` +
        `<rect x="286" y="170" width="12" height="18" rx="2" fill="#d9702a"/>` + glow(292, 166, 9, '#ffb040', 0.9) +
        Array.from({ length: 5 }, (_, i) => `<path d="M${96 + i * 16} 230l4 -14 4 14z" fill="#e0631c"/>`).join('') + deadCar(250, 252, 0.8, '#8a3a34');
      break;
    case 'rail':
      // The Konkan line: a single track out of the hill, the signal beside it.
      sky = '#9ab0a8,#dcd8bc';
      haze = '#f0ecd0';
      art = tunnelMouth(r, 250, 206, 92) + `<rect x="0" y="204" width="400" height="96" fill="#5a4f40"/><path d="M212 206L-60 262V282L288 206z" fill="#69635a"/>` +
        Array.from({ length: 13 }, (_, i) => `<path d="M${236 - i * 24} ${208 + i * 4.4}l${26 - i * 0.4} ${5 + i * 0.3}" stroke="#8f8a80" stroke-width="${(2 + i * 0.25).toFixed(1)}"/>`).join('') +
        `<path d="M226 206L-60 266M272 206L-60 280" stroke="#aab0b4" stroke-width="2.4"/><rect x="318" y="120" width="4" height="92" fill="#c8c4b8"/><rect x="312" y="106" width="16" height="34" rx="4" fill="#17191b"/><circle cx="320" cy="132" r="4.5" fill="#ff4a34"/>` +
        glow(320, 132, 16, '#ff4a34', 0.8) + `<rect x="0" y="286" width="400" height="14" fill="#36373c"/>`;
      break;
    case 'bluehouse':
      // Above Ghoti: Rekha's blue house by the school.
      sky = '#8fb0c4,#e4e0c4';
      haze = '#fff4d4';
      art = birds(r, 6, '#4a5a60') + hills(r, 190, '#8a9c8a', 26) + `<rect x="0" y="206" width="400" height="94" fill="#5f7a3a"/>` + longHouse(110, 208, 120, '#5f97b8', '#2f5f86', '#8a4c38', '#ffd890', 5) +
        `<rect x="270" y="160" width="120" height="48" fill="#d9b45a"/><rect x="270" y="194" width="120" height="14" fill="#a8683a"/><path d="M260 164L276 138H384L400 164z" fill="#7a4632"/>` +
        [284, 308, 332, 356].map((x) => `<rect x="${x}" y="172" width="14" height="14" fill="#26323a"/>`).join('') + `<rect x="0" y="212" width="152" height="10" fill="#7a7468"/><rect x="190" y="212" width="210" height="10" fill="#7a7468"/>` +
        Array.from({ length: 30 }, (_, i) => `<path d="M${i * 14} 240q3 -10 6 0" stroke="#87a352" stroke-width="2" fill="none"/>`).join('');
      break;
    case 'dawn':
      sky = '#d08a78,#f6d6a6';
      haze = '#ffe6c0';
      art = glow(200, 200, 170, '#ffd27a', 0.8) + `<circle cx="200" cy="200" r="34" fill="#ffe09a"/>` + birds(r, 7, '#5a4040') +
        hills(r, 214, '#a88a78', 30) + hills(r, 226, '#7a6a5a', 40) + `<rect x="0" y="230" width="400" height="70" fill="#5a5048"/>` +
        road(200, 230, '#4a4448') + palm(40, 270, 100, 8, '#3a2e2e') + palm(370, 280, 120, -12, '#3a2e2e');
      break;
  }
  const [a, b] = sky.split(',');
  return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sk-${bg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      ${[...glowCols].map((c) => `<radialGradient id="sa-glow-${bg}-${c}"><stop offset="0" stop-color="#${c}"/><stop offset="1" stop-color="#${c}" stop-opacity="0"/></radialGradient>`).join('')}
      <linearGradient id="sa-haze-${bg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="${haze}" stop-opacity="0"/><stop offset="0.68" stop-color="${haze}" stop-opacity="0.12"/><stop offset="1" stop-color="${haze}" stop-opacity="0"/></linearGradient>
      <radialGradient id="sa-vig-${bg}" cx="0.5" cy="0.55" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>
      <filter id="sa-grain-${bg}"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.06 0"/></filter>
    </defs>
    <rect width="400" height="300" fill="url(#sk-${bg})"/>${art}
    <rect width="400" height="300" fill="url(#sa-haze-${bg})"/>
    <rect width="400" height="300" fill="url(#sa-vig-${bg})"/>
    <rect width="400" height="300" filter="url(#sa-grain-${bg})"/></svg>`;
}
