// The front of the page: a little how-to film that is drawn, not recorded, and a sheet of stickers to play with.
// Everything here is original SVG made by this file. It loads nothing and knows nothing about your photos.
{
const W = window.STICKER_LANGS.en;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// A figure is a list of shapes in named parts. It is drawn three times: white sticker edge, ink line, colour.
const INK = '#1a1330';

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const inOut = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const outBack = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const outCubic = k => 1 - Math.pow(1 - k, 3);
const inCubic = k => k * k * k;
const tf = (x = 0, y = 0, r = 0, sx = 1, sy = sx) =>
  `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${r.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`;
const about = (px, py, r = 0, sx = 1, sy = sx, dx = 0, dy = 0) =>
  `translate(${(px + dx).toFixed(2)} ${(py + dy).toFixed(2)}) rotate(${r.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${-px} ${-py})`;

const circ = (x, y, r, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0Z`;

// shape helpers: F = filled shape, S = thick line. sil: false keeps a detail out of the outline.
const F = (p, d, c, sil = true) => ({ p, d, c, sil });
const S = (p, d, c, w, under, sil = true) => ({ p, d, c, w, under, sil, line: true });

const runs = list => {
  let out = '', part = null;
  for (const [p, s] of list) {
    if (p !== part) { if (part !== null) out += '</g>'; out += `<g data-p="${p}">`; part = p; }
    out += s;
  }
  return out + (part !== null ? '</g>' : '');
};
const wrapRot = (s, html) => s.rot ? `<g transform="${s.rot}">${html}</g>` : html;
// one flat silhouette, grown by `extra` on every side
const outlineLayer = (shapes, extra, color, name = 'w') =>
  `<g data-l="${name}" fill="${color}" stroke="${color}" stroke-width="${2 * extra}" stroke-linejoin="round" stroke-linecap="round">` +
  runs(shapes.filter(s => s.sil).map(s => [s.p, wrapRot(s, s.line
    ? `<path d="${s.d}" fill="none" stroke-width="${s.w + 2 * extra}" data-w="${s.w}"/>`
    : `<path d="${s.d}"/>`)])) + '</g>';
function figure(shapes, { edge = 10, ink = 4, edgeColor = '#fff', inkColor = INK } = {}) {
  const layer = (name, extra, color) => outlineLayer(shapes, extra, color, name);
  const colour = '<g data-l="c" stroke-linejoin="round" stroke-linecap="round">' + runs(shapes.map(s => [s.p, wrapRot(s, s.line
    ? (s.under ? `<path d="${s.d}" fill="none" stroke="${s.under}" stroke-width="${s.w + 6}"/>` : '') + `<path d="${s.d}" fill="none" stroke="${s.c}" stroke-width="${s.w}"/>`
    : `<path d="${s.d}" fill="${s.c}"/>`)])) + '</g>';
  return layer('w', edge + ink, edgeColor) + (ink ? layer('k', ink, inkColor) : '') + colour;
}
function setEdge(root, edge, ink = 4, color) {
  const w = root.querySelector('[data-l=w]');
  w.setAttribute('stroke-width', 2 * (edge + ink));
  w.querySelectorAll('[data-w]').forEach(e => e.setAttribute('stroke-width', +e.dataset.w + 2 * (edge + ink)));
  if (color) { w.setAttribute('fill', color); w.setAttribute('stroke', color); }
}
function pose(root, parts) {
  for (const p in parts) root.querySelectorAll(`[data-p="${p}"]`).forEach(e => e.setAttribute('transform', parts[p]));
}

// ---------- people (waist up, 300 wide, 372 tall, head centred at 0,115) ----------
const FACE = 'M-61 104C-61 42 61 42 61 104C61 154 36 184 0 184C-36 184 -61 154 -61 104Z';
const TORSO = 'M-36 198C-78 204 -104 222 -110 268L-116 372L116 372L110 268C104 222 78 204 36 198C22 216 -22 216 -36 198Z';

const face = (o = {}) => [
  F('head', circ(-24, 114, 6.5, 8.5) + circ(24, 114, 6.5, 8.5), INK, false),
  F('head', circ(-21.5, 110.5, 2.4) + circ(26.5, 110.5, 2.4), '#fff', false),
  S('head', o.brows || 'M-36 92Q-25 84 -14 91M14 91Q25 84 36 92', o.browColor || INK, 5, null, false),
  F('head', circ(-41, 138, 10) + circ(41, 138, 10), o.cheek || '#ff8f7a', false),
  S('head', 'M-4 128Q1 133 6 127', o.shade, 4, null, false),
  F('head', 'M-22 143Q0 151 22 143Q18 170 0 170Q-18 170 -22 143Z', '#6b1329', false),
  F('head', 'M-19 145Q0 152 19 145L17.6 151Q0 158 -17.6 151Z', '#fff', false),
  F('head', 'M-11 165Q0 155 11 165Q6 170 0 170Q-6 170 -11 165Z', '#ff6f6f', false),
];
const body = (skin, shade, top) => [
  F('body', 'M-20 160L20 160L22 206Q0 222 -22 206Z', skin),
  F('body', 'M-20 176Q0 200 20 176L21 190Q0 210 -21 190Z', shade, false),
  F('body', TORSO, top),
];
const ears = (skin, shade) => [
  F('head', circ(-61, 118, 12) + circ(61, 118, 12), skin),
  F('head', circ(-61, 118, 5.5) + circ(61, 118, 5.5), shade, false),
  F('head', FACE, skin),
];

// Girl with a top bun and round glasses, palms together: "thank you"
function thanksGirl() {
  const skin = '#c98253', shade = '#a9643b', hair = '#2a1a3a', top = '#ffcf33', dark = '#e0a400';
  return [
    F('head', circ(0, 14, 30), hair),
    F('head', 'M-70 128C-84 34 -36 26 0 26C36 26 84 34 70 128C66 150 -66 150 -70 128Z', hair),
    ...body(skin, shade, top),
    F('body', 'M-36 198C-22 226 22 226 36 198L46 201C36 240 -36 240 -46 201Z', '#fff', false),
    ...ears(skin, shade),
    F('head', 'M-63 112C-66 44 -34 36 0 36C34 36 66 44 63 112C58 88 46 74 34 68C8 82 -20 78 -34 66C-50 76 -58 90 -63 112Z', hair, false),
    F('head', circ(-10, 6, 8), '#5a3f78', false),
    S('head', 'M-26 26Q0 36 26 26', '#ff5a3c', 9, null, false),
    ...face({ shade }),
    S('head', circ(-25, 114, 20) + circ(25, 114, 20) + 'M-5 112Q0 108 5 112', '#fff', 5, null, false),
    F('head', circ(-62, 138, 5) + circ(62, 138, 5), '#ff5a3c'),
    S('arms', 'M-92 252Q-112 330 -66 338', top, 42, dark),
    S('arms', 'M92 252Q112 330 66 338', top, 42, dark),
    S('arms', 'M-58 336L-13 286', skin, 27),
    S('arms', 'M58 336L13 286', skin, 27),
    F('arms', 'M0 212C11 212 16 234 18 262C20 290 12 300 0 300C-12 300 -20 290 -18 262C-16 234 -11 212 0 212Z', skin),
    S('arms', 'M0 220L0 296', shade, 3.5, null, false),
    S('arms', 'M-40 316L-30 325M40 316L30 325', '#ff5a3c', 6, null, false),
  ];
}
// Boy with curly hair, waving
function waveBoy() {
  const skin = '#e0a06a', shade = '#bd7a48', hair = '#3a1c14', top = '#ff5a3c', dark = '#cf3a1f';
  const curls = [[-60, 84, 20], [-54, 56, 23], [-32, 36, 25], [-4, 28, 26], [26, 34, 25], [50, 54, 23], [60, 84, 20]];
  return [
    ...body(skin, shade, top),
    F('body', 'M0 244L10 268L36 270L16 286L23 312L0 297L-23 312L-16 286L-36 270L-10 268Z', '#ffd93b', false),
    S('body', 'M-90 250Q-104 300 -96 372', dark, 5, null, false),
    F('head', curls.map(c => circ(...c)).join(''), hair),
    ...ears(skin, shade),
    F('head', 'M-60 100C-62 52 -34 40 0 40C34 40 62 52 60 100C52 78 40 70 22 74C6 62 -14 66 -24 76C-38 68 -52 78 -60 100Z', hair, false),
    S('head', 'M-44 48Q-36 38 -26 42M-8 38Q2 30 14 36M34 46Q44 46 46 56', '#6b3a28', 5, null, false),
    ...face({ shade, brows: 'M-37 88Q-26 78 -13 87M13 87Q26 78 37 88' }),
    S('arm', 'M88 250Q134 274 148 216', top, 44, dark),
    S('arm', 'M150 200L154 150', skin, 29),
    S('arm', 'M138 118L124 86M150 112L146 74M162 113L168 76M174 120L190 92', skin, 14),
    S('arm', 'M140 134L118 122', skin, 14),
    F('arm', circ(156, 128, 23), skin),
    S('arm', 'M146 134Q156 144 168 134', shade, 3.5, null, false),
  ];
}
// Grandmother with sunglasses, peace sign
function coolNani() {
  const skin = '#d59660', shade = '#b17443', hair = '#f1edf7', hs = '#c9c0dc', top = '#12a594', dark = '#0c7f72';
  return [
    F('head', circ(0, 18, 25), hair),
    S('head', 'M-14 12Q0 2 14 12M-16 24Q0 14 16 24', hs, 4, null, false),
    ...body(skin, shade, top),
    F('body', 'M-46 201C-92 210 -108 232 -112 290L-116 372L70 372C40 300 0 250 -46 201Z', '#ff5a3c', false),
    S('body', 'M-46 203C0 250 40 300 68 370', '#ffd93b', 11, null, false),
    F('body', circ(-78, 262, 6) + circ(-50, 300, 6) + circ(-84, 322, 6) + circ(-18, 342, 6) + circ(-54, 352, 6), '#ffd93b', false),
    ...ears(skin, shade),
    F('head', 'M-65 118C-72 42 -34 34 0 36C34 34 72 42 65 118C60 88 38 72 0 58C-38 72 -60 88 -65 118Z', hair),
    S('head', 'M0 40L0 56M-20 42Q-42 54 -52 82M20 42Q42 54 52 82', hs, 4, null, false),
    F('head', circ(0, 86, 5), '#e6261f', false),
    ...face({ shade, browColor: hs }),
    F('head', 'M-52 100L-4 100Q-4 130 -28 130Q-50 130 -52 100ZM4 100L52 100Q50 130 28 130Q4 130 4 100Z', INK, false),
    S('head', 'M-60 101L60 101', INK, 6, null, false),
    S('head', 'M-42 108L-32 122M14 108L24 122', '#8d80c2', 5, null, false),
    F('head', circ(-62, 140, 6) + circ(62, 140, 6), '#ffd93b'),
    S('arm', 'M90 250Q128 300 118 248', top, 42, dark),
    S('arm', 'M118 236L112 186', skin, 27),
    S('arm', 'M104 160L90 112M118 158L128 110', skin, 14),
    F('arm', circ(111, 172, 22), skin),
    S('arm', 'M98 168Q110 178 124 170M100 180Q110 188 121 181', shade, 4, null, false),
    S('arm', 'M101 206L133 202M102 216L134 212', '#ffd93b', 5, null, false),
  ];
}

// ---------- full-body dancer, about 240 wide and 340 tall, feet at y 330 ----------
const MOVES = [
  { head: [0, 58, 0], hip: [0, 196], aL: [[-58, 96], [-86, 40]], aR: [[52, 150], [84, 196]], lL: [[-24, 256], [-34, 318]], lR: [[34, 250], [46, 318]] },
  { head: [14, 64, 12], hip: [-12, 200], aL: [[-52, 146], [-92, 118]], aR: [[68, 108], [100, 60]], lL: [[-52, 248], [-40, 318]], lR: [[28, 256], [62, 312]] },
  { head: [-12, 62, -12], hip: [12, 198], aL: [[-74, 104], [-66, 22]], aR: [[72, 104], [58, 18]], lL: [[-30, 252], [-62, 312]], lR: [[50, 246], [38, 318]] },
];
function dancer(m) {
  const skin = '#b9774a', shade = '#94562f', suit = '#2bb3ff', dark = '#0b7fc6', hair = '#1d1230', shoe = '#ffd93b';
  const [hx, hy, tilt] = m.head, [px, py] = m.hip, nx = hx * .5, ny = hy + 52;
  const limb = (a, b, c) => `M${a[0]} ${a[1]}Q${b[0]} ${b[1]} ${c[0]} ${c[1]}`;
  const side = (f, d) => `M${f[0] - 17 * d} ${f[1] - 10}L${f[0] + 18 * d} ${f[1] - 10}Q${f[0] + 40 * d} ${f[1] - 2} ${f[0] + 36 * d} ${f[1] + 14}L${f[0] - 17 * d} ${f[1] + 14}Z`;
  const H = d => ({ ...d, p: 'head', rot: `rotate(${tilt} ${hx} ${hy + 40}) translate(${hx} ${hy})` });
  return [
    S('legs', limb([px - 14, py], m.lL[0], [m.lL[1][0], m.lL[1][1] - 9]), suit, 29, dark),
    S('legs', limb([px + 14, py], m.lR[0], [m.lR[1][0], m.lR[1][1] - 9]), suit, 29, dark),
    F('legs', side(m.lL[1], -1) + side(m.lR[1], 1), shoe),
    F('body', `M${nx - 40} ${ny + 2}Q${nx} ${ny - 14} ${nx + 40} ${ny + 2}L${px + 31} ${py + 12}Q${px} ${py + 24} ${px - 31} ${py + 12}Z`, suit),
    F('body', `M${nx - 13} ${ny - 4}L${nx + 13} ${ny - 4}L${lerp(nx, px, .5)} ${lerp(ny, py, .52)}Z`, '#fff', false),
    S('body', `M${lerp(nx, px, .5)} ${lerp(ny, py, .52)}L${px} ${py + 16}`, dark, 4, null, false),
    S('arms', limb([nx - 36, ny + 14], m.aL[0], m.aL[1]), suit, 25, dark),
    S('arms', limb([nx + 36, ny + 14], m.aR[0], m.aR[1]), suit, 25, dark),
    F('arms', circ(m.aL[1][0], m.aL[1][1], 15) + circ(m.aR[1][0], m.aR[1][1], 15), skin),
    H(F('', 'M-11 28L11 28L11 52L-11 52Z', skin)),
    H(F('', circ(-37, 4, 8) + circ(37, 4, 8), skin)),
    H(F('', 'M-37 -4C-37 -46 37 -46 37 -4C37 28 22 42 0 42C-22 42 -37 28 -37 -4Z', skin)),
    H(F('', 'M-40 -6L-40 -44Q-40 -58 -26 -58L28 -58Q42 -58 41 -44L40 -6C36 -20 28 -26 0 -26C-28 -26 -36 -20 -40 -6Z', hair)),
    H(S('', 'M-38 -17Q0 -34 38 -17', '#ff5a3c', 10, null, false)),
    H(F('', 'M-31 -7L-3 -7Q-3 11 -17 11Q-30 11 -31 -7ZM3 -7L31 -7Q30 11 17 11Q3 11 3 -7Z', INK, false)),
    H(S('', 'M-36 -6L36 -6', INK, 4, null, false)),
    H(S('', 'M-25 -1L-19 7M9 -1L15 7', '#8d80c2', 3.5, null, false)),
    H(F('', 'M0 16C-6 11 -18 12 -24 22C-14 26 -6 25 0 21C6 25 14 26 24 22C18 12 6 11 0 16Z', hair, false)),
    H(F('', 'M-10 27Q0 30 10 27Q8 36 0 36Q-8 36 -10 27Z', '#fff', false)),
  ];
}

// ---------- the how-to film ----------
// draw(root, t) sets the whole picture for second t, so it can be paused, skipped and looped.
let sceneCount = 0;
const uid = () => 's' + (++sceneCount);
const $k = (root, k) => root.querySelector(`[data-k="${k}"]`);
const show = (el, v) => el.setAttribute('opacity', v === true ? 1 : v === false ? 0 : v.toFixed(3));
const put = (root, k, t) => $k(root, k).setAttribute('transform', t);

// sticker lettering: white edge, ink line, colour
const words = (txt, { font, size, fill = '#ffd93b', y = 0, edge = 9, ink = 4, weight = 400 }) => {
  const a = `text-anchor="middle" y="${y}" font-family="'${font}'" font-weight="${weight}" font-size="${size}" stroke-linejoin="round"`;
  return `<text ${a} fill="#fff" stroke="#fff" stroke-width="${2 * (edge + ink)}">${txt}</text><text ${a} fill="${INK}" stroke="${INK}" stroke-width="${2 * ink}">${txt}</text><text ${a} fill="${fill}">${txt}</text>`;
};
const burst = (n, r1, r2, c, w = 7) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2 + .2;
  return `<path d="M${(Math.cos(a) * r1).toFixed(1)} ${(Math.sin(a) * r1).toFixed(1)}L${(Math.cos(a) * r2).toFixed(1)} ${(Math.sin(a) * r2).toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
}).join('');
const pie = (cx, cy, r, k) => {
  if (k >= 1) return `M${cx - r} ${cy - r}h${2 * r}v${2 * r}h${-2 * r}Z`;
  const a = k * Math.PI * 2 - Math.PI / 2, big = k > .5 ? 1 : 0;
  return `M${cx} ${cy}L${cx} ${cy - r}A${r} ${r} 0 ${big} 1 ${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}Z`;
};
const EMOJI = '"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
const emoji = (e, size) => `<text text-anchor="middle" font-size="${size}" font-family='${EMOJI}' y="${size * .35}">${e}</text>`;
const scissors = (c = '#ff5a3c') => `<g stroke-linecap="round" fill="none"><path d="M0 0L46 -13" stroke="#fff" stroke-width="15"/><path d="M0 0L46 13" stroke="#fff" stroke-width="15"/><path d="M0 0L46 -13" stroke="${INK}" stroke-width="7"/><path d="M0 0L46 13" stroke="${INK}" stroke-width="7"/><circle cx="-17" cy="-13" r="11" stroke="#fff" stroke-width="16"/><circle cx="-17" cy="13" r="11" stroke="#fff" stroke-width="16"/><circle cx="-17" cy="-13" r="11" stroke="${c}" stroke-width="8"/><circle cx="-17" cy="13" r="11" stroke="${c}" stroke-width="8"/></g>`;

const ROOM = `<rect width="300" height="300" fill="#ffc2a1"/><rect y="236" width="300" height="64" fill="#b8694d"/><rect x="26" y="30" width="84" height="104" rx="4" fill="#fff"/><rect x="33" y="37" width="70" height="90" fill="#8fdcff"/><path d="M33 105Q55 84 74 100T103 96V127H33Z" fill="#54c08a"/><path d="M68 37V127M33 82H103" stroke="#fff" stroke-width="5"/><rect x="214" y="40" width="56" height="44" rx="3" fill="#7a3a6a"/><circle cx="242" cy="62" r="13" fill="#ffd93b"/><path d="M246 236L252 186H292L298 236Z" fill="#fff"/><path d="M272 188C240 170 236 130 246 116C262 128 272 150 272 188C272 150 284 122 300 116V176C292 184 282 186 272 188Z" fill="#2f9e6a"/>`;
function peelScene(font = 'Bagel Fat One') {
  const id = uid(), who = thanksGirl(), place = 'translate(200 72) scale(.76)';
  const html = `<svg viewBox="0 0 400 440" role="img" aria-label="${W.demoAlt}">
  <defs>
    <clipPath id="${id}ph"><rect x="52" y="52" width="296" height="300" rx="5"/></clipPath>
    <clipPath id="${id}pie"><path data-k="pie" d="M0 0"/></clipPath>
    <clipPath id="${id}front"><rect data-k="front" x="-400" y="-400" width="800" height="1200"/></clipPath>
    <clipPath id="${id}flap"><rect data-k="flapc" x="-400" y="-800" width="800" height="800"/></clipPath>
  </defs>
  <g data-k="print">
    <rect x="40" y="46" width="328" height="372" rx="12" fill="#0b4f86" opacity=".28"/>
    <rect x="36" y="36" width="328" height="372" rx="12" fill="#fff"/>
    <g clip-path="url(#${id}ph)">
      <g transform="translate(50 52)">${ROOM}</g>
      <g data-k="raw" transform="${place}">${figure(who, { edge: 0, ink: 0 })}</g>
      <rect data-k="fade" x="50" y="50" width="300" height="304" fill="#fff" opacity="0"/>
    </g>
    <g data-k="hole" transform="${place}" opacity="0">${outlineLayer(who, 14, '#cfe6f7')}</g>
    <g data-k="cut" clip-path="url(#${id}pie)">
      <g transform="${place}"><g data-k="ants" stroke-dasharray="16 13">${outlineLayer(who, 22, '#ff5a3c').replace('stroke-linecap="round"', 'stroke-linecap="butt"')}</g></g>
    </g>
  </g>
  <g data-k="peelwrap"><g transform="translate(200 215) rotate(28)">
    <g clip-path="url(#${id}front)"><g transform="rotate(-28) translate(-200 -215)"><g data-k="stuck" clip-path="url(#${id}pie)"><g transform="${place}">${figure(who)}</g></g></g></g>
    <g data-k="shadow" opacity=".22"><g clip-path="url(#${id}flap)"><g transform="rotate(-28) translate(-200 -215)"><g transform="${place}">${outlineLayer(who, 14, '#0b2a50')}</g></g></g></g>
    <g data-k="flap"><g clip-path="url(#${id}flap)"><g transform="rotate(-28) translate(-200 -215)"><g transform="${place}">${outlineLayer(who, 14, '#b9cbe2')}${outlineLayer(who, 11, '#eef4fc')}</g></g></g></g>
  </g></g>
  <g data-k="snips">${scissors()}</g>
  <g data-k="chat"><rect x="26" y="26" width="348" height="388" rx="30" fill="#d9efff" stroke="#fff" stroke-width="8"/>
    <rect x="50" y="54" width="190" height="50" rx="20" fill="#fff"/><text x="70" y="86" font-family="Outfit" font-weight="700" font-size="19" fill="${INK}">${W.demoChat}</text>
    <rect x="50" y="368" width="250" height="28" rx="14" fill="#fff"/><circle cx="334" cy="382" r="16" fill="#ff5a3c"/><path d="M327 375L343 382L327 389Z" fill="#fff"/></g>
  <g data-k="free"><g transform="translate(-200 -232)">
    <g data-k="boom" transform="translate(200 220)">${burst(14, 188, 214, '#fff', 9)}</g>
    <g data-k="girl" transform="translate(200 44) scale(.88)">${figure(who)}</g>
    <g data-k="txt">${words(W.demoWords, { font, size: 49 })}</g>
    <g data-k="emo">${emoji('💛', 62)}</g>
    <g data-k="gif"><rect x="-41" y="-24" width="82" height="48" rx="24" fill="#fff"/><rect x="-36" y="-19" width="72" height="38" rx="19" fill="#ff5a3c"/><text text-anchor="middle" y="9" font-family="'${font}'" font-size="25" fill="#fff">GIF</text></g>
  </g></g>
  </svg>`;
  const draw = (r, t) => {
    const inn = outBack(seg(t, 0, .7)), cut = inOut(seg(t, 1.5, 3.7)), pk = inOut(seg(t, 4, 5.3)), out = inCubic(seg(t, 4.9, 5.5));
    const slap = seg(t, 5.3, 5.7), cx = 200, cy = 215, R = 320;
    put(r, 'print', tf(200, 215 - (1 - inn) * 480 + out * 520, -3 + (1 - inn) * 14 + out * 16) + ' translate(-200 -215)');
    show($k(r, 'print'), out < 1);
    put(r, 'peelwrap', tf(200, 215, -3) + ' translate(-200 -215)');
    $k(r, 'pie').setAttribute('d', pie(cx, cy, R, cut));
    show($k(r, 'raw'), pk < .02);
    show($k(r, 'fade'), .5 * cut);
    show($k(r, 'cut'), cut > 0 && pk < .02);
    $k(r, 'ants').firstChild.setAttribute('stroke-dashoffset', (-t * 30).toFixed(1));
    show($k(r, 'hole'), pk > 0);
    show($k(r, 'peelwrap'), cut > 0 && t < 5.32);
    const p = lerp(-215, 235, pk);
    $k(r, 'front').setAttribute('y', p);
    $k(r, 'flapc').setAttribute('y', p - 800);
    put(r, 'flap', `matrix(1 0 0 -1 0 ${(2 * p).toFixed(2)})`);
    put(r, 'shadow', `matrix(1 0 0 -1 10 ${(2 * p + 16).toFixed(2)})`);
    show($k(r, 'flap'), pk > 0); show($k(r, 'shadow'), pk > 0 ? .2 : 0);
    // scissors ride the cut line
    const a = cut * Math.PI * 2 - Math.PI / 2, rx = 118, ry = 156;
    put(r, 'snips', tf(200 + Math.cos(a) * rx, 212 + Math.sin(a) * ry, a * 180 / Math.PI + 90 + Math.sin(t * 22) * 5, 1.05));
    show($k(r, 'snips'), t > 1.3 && t < 3.85);
    // the free sticker
    const nod = t > 8.2 && t < 12.4 ? [0, 1, 2, 1][Math.floor(t * 6) % 4] : 0;
    const send = inOut(seg(t, 11, 11.7)), bye = seg(t, 13.4, 14);
    show($k(r, 'free'), slap > 0 ? 1 - bye : 0);
    const k = slap < 1 ? lerp(1.5, 1, outCubic(slap)) : 1 + .05 * Math.sin(seg(t, 5.7, 6.1) * Math.PI);
    put(r, 'free', tf(lerp(200, 242, send), lerp(222, 246, send), lerp(4, -3, slap) * (1 - send), k * lerp(1, .6, send)));
    show($k(r, 'boom'), t > 5.62 && t < 6.25);
    $k(r, 'boom').setAttribute('transform', `translate(200 220) scale(${lerp(.86, 1.04, outCubic(seg(t, 5.62, 6))).toFixed(3)})`);
    pose($k(r, 'girl'), { head: about(0, 190, 0, 1, 1 - nod * .035, 0, nod * 7), arms: about(0, 300, 0, 1, 1, 0, nod * 2.5) });
    const w = seg(t, 6.4, 6.75);
    show($k(r, 'txt'), w > 0); put(r, 'txt', tf(200, 394, -5 + (nod ? (nod - 1) * 1.5 : 0), w < 1 ? lerp(2.2, 1, outCubic(w)) : 1));
    const e = seg(t, 7.2, 7.5);
    show($k(r, 'emo'), e > 0); put(r, 'emo', tf(330, 118 - nod * 5, 12, outBack(e) || .001));
    const g = seg(t, 8.2, 8.5);
    show($k(r, 'gif'), g > 0); put(r, 'gif', tf(76, 92, -12, outBack(g) || .001));
    show($k(r, 'chat'), send * (1 - bye)); put(r, 'chat', `translate(0 ${((1 - outCubic(seg(t, 11, 11.7))) * 60).toFixed(1)})`);
  };
  return { html, draw, dur: 14, poster: 9.2, cut: [1.5, 3.7],
    steps: [0, 1.5, 4, 6.3, 8.2, 11].map((at, i) => [at, W.demoSteps[i]]) };
}


const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const onScreen = el => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };
const ICON = { pause: '<path d="M5 3h4v14H5zM12 3h4v14h-4z"/>', play: '<path d="M5 2L18 10L5 18Z"/>' };
function player(root, scene) {
  const ends = scene.steps.map((s, i) => i + 1 < scene.steps.length ? scene.steps[i + 1][0] : scene.dur);
  root.innerHTML = `<div class="segs">${scene.steps.map(s => `<button type="button" aria-label="${W.demoGo(s[1])}"><i><u></u></i></button>`).join('')}</div><div class="screen">${scene.html}</div><div class="cap"><b></b><button type="button" class="pp"><svg viewBox="0 0 20 20" aria-hidden="true"></svg></button></div>`;
  const screen = root.querySelector('.screen'), fills = $$('.segs u', root), cap = root.querySelector('.cap b'), pp = root.querySelector('.pp');
  let t = calm ? scene.poster : 0, on = !calm, step = -1;
  const paint = () => {
    scene.draw(screen, t);
    let now = 0; scene.steps.forEach((s, i) => { if (t >= s[0]) now = i; fills[i].style.transform = `scaleX(${seg(t, s[0], ends[i]).toFixed(3)})`; });
    if (now !== step) { step = now; cap.textContent = scene.steps[now][1]; }
  };
  const mark = () => { pp.firstElementChild.innerHTML = on ? ICON.pause : ICON.play; pp.setAttribute('aria-label', on ? W.pause : W.play); };
  pp.onclick = () => { on = !on; mark(); };
  $$('.segs button', root).forEach((b, i) => { b.onclick = () => { t = scene.steps[i][0] + .01; paint(); }; });
  mark(); paint();
  return dt => { if (on && onScreen(screen)) { t = (t + dt) % scene.dur; paint(); } };
}

// ---------- the sticker sheet ----------
function stickerSheet(sheet, buttons) {
  const word = (w, f) => `<svg viewBox="-110 -60 220 90" aria-hidden="true">${words(w, { font: 'Bagel Fat One', size: 62, fill: f })}</svg>`;
  const fig = f => `<svg viewBox="-150 -40 330 430" aria-hidden="true">${figure(f)}</svg>`;
  const dance = `<svg viewBox="-130 -20 260 370" aria-hidden="true">${MOVES.map((m, i) => `<g data-k="m${i}">${figure(dancer(m))}</g>`).join('')}</svg>`;
  // picture, then width, left and top on a phone, then the same on a wide screen
  const lay = [[fig(thanksGirl()), '42%', '2%', '3%', '19%', '2%', '6%'], [fig(waveBoy()), '44%', '50%', '2%', '21%', '27%', '30%'], [fig(coolNani()), '42%', '5%', '50%', '20%', '53%', '5%'], [dance, '37%', '58%', '47%', '17%', '79%', '22%'],
    [word('OMG', '#ff5a3c'), '36%', '32%', '42%', '17%', '29%', '8%'], [word('CHAI?', '#5cc8ff'), '37%', '30%', '84%', '18%', '56%', '78%']];
  sheet.innerHTML = lay.map(s => `<div class="st" style="--w:${s[1]};--l:${s[2]};--t:${s[3]};--W:${s[4]};--L:${s[5]};--T:${s[6]}">${s[0]}</div>`).join('');
  const st = $$('.st', sheet); let gif = false, t = 0, z = 1;
  const paint = () => {
    const f = Math.floor(t * 6), b = gif ? [0, 1, 0, -1][f % 4] : 0;
    pose(st[0], { head: about(0, 190, 0, 1, 1 - Math.abs(b) * .05, 0, Math.abs(b) * 12) });
    pose(st[1], { arm: about(150, 206, b * 17), head: about(0, 190, b * 4) });
    pose(st[2], { head: about(0, 190, b * 6), arm: about(118, 250, b * 10) });
    for (let i = 0; i < 3; i++) show($k(st[3], 'm' + i), i === (gif ? f % 3 : 0));
    st.forEach((e, i) => { e.style.transform = `translate(${e.dx || 0}px,${e.dy || 0}px) rotate(${[-5, 4, -3, 5, -8, 6][i] + (i > 3 ? b * 5 : 0)}deg)${e.up ? ' scale(1.1)' : ''}`; });
  };
  st.forEach(e => {
    let from = null;
    e.addEventListener('pointerdown', v => { v.preventDefault(); try { e.setPointerCapture(v.pointerId); } catch (_) {} from = [v.clientX - (e.dx || 0), v.clientY - (e.dy || 0)]; e.up = true; e.style.zIndex = ++z; paint(); });
    e.addEventListener('pointermove', v => {
      if (!from) return; const w = sheet.clientWidth, h = sheet.clientHeight;
      e.dx = Math.max(-e.offsetLeft - 30, Math.min(w - e.offsetLeft - e.offsetWidth + 30, v.clientX - from[0]));
      e.dy = Math.max(-e.offsetTop - 30, Math.min(h - e.offsetTop - e.offsetHeight + 30, v.clientY - from[1])); paint();
    });
    ['pointerup', 'pointercancel'].forEach(n => e.addEventListener(n, () => { from = null; e.up = false; paint(); }));
  });
  // turning the phone changes the sheet's size, so put moved stickers back on it
  addEventListener('resize', () => { st.forEach(e => { e.dx = e.dy = 0; }); paint(); });
  buttons.forEach(b => { b.onclick = () => { gif = b.dataset.mode === 'gif'; buttons.forEach(x => x.setAttribute('aria-pressed', x === b)); paint(); }; });
  paint();
  let drawn = -1;
  return dt => { if (!gif || !onScreen(sheet)) return; t += dt; const f = Math.floor(t * 6); if (f !== drawn) { drawn = f; paint(); } };
}

const film = player(document.getElementById('film'), peelScene());
const sheet = stickerSheet(document.getElementById('sheet'), $$('#sheetMode button'));
let front = true, last = 0;
document.addEventListener('smash:view', e => { front = e.detail === 'photo'; });
const tick = now => {
  const dt = Math.min(.1, (now - last) / 1000);
  if (dt > .024) { last = now; if (front) { film(dt); sheet(dt); } }
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
}
