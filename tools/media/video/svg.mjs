const C = {
  bg: '#080d18',
  ink: '#eef4ff',
  muted: '#9db0cb',
  line: '#22314c',
  teal: '#5eead4',
  amber: '#fbbf24',
  red: '#fb7185',
  blue: '#93c5fd',
  panel: '#131f33',
  panel2: '#0d1728',
};

const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const rect = (x, y, w, h, fill, stroke = 'none', rx = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" ${extra}/>`;

const text = (x, y, value, size, fill = C.ink, weight = 400, extra = '') =>
  `<text x="${x}" y="${y}" font-family="Inter" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(value)}</text>`;

const doc = (x, y, w, h, name, rotate = 0, meta = '') => {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const lines = Array.from({ length: 4 }, (_, index) =>
    rect(x + 24, y + 74 + index * 22, index === 3 ? w * 0.45 : w - 48, 9, '#cdd9e8', 'none', 5),
  ).join('');

  return `<g transform="rotate(${rotate} ${cx} ${cy})">
    ${rect(x, y, w, h, '#f2f6fc', 'none', 16)}
    ${text(x + 24, y + 40, 'DOCX', 12, '#4c6b93', 700, 'letter-spacing="1.5"')}
    ${lines}
    ${text(x + 24, y + h - 42, name, 20, '#0b1220', 600)}
    ${meta ? text(x + 24, y + h - 20, meta, 13, '#6a819d') : ''}
  </g>`;
};

const node = (x, y, w, h, label, note = '', tone = C.line) =>
  `${rect(x, y, w, h, C.panel, tone, 16)}
   ${text(x + w / 2, y + h / 2 + (note ? -2 : 8), label, 24, C.ink, 600, 'text-anchor="middle"')}
   ${note ? text(x + w / 2, y + h / 2 + 22, note, 14, C.muted, 400, 'text-anchor="middle"') : ''}`;

const tile = (x, y, w, h, on = true, color = C.teal) =>
  rect(x, y, w, h, on ? '#1d3249' : '#1a2638', on ? color : C.line, 7, 'stroke-opacity="0.35"');

const grid = (x, y, w, h, cols, rows, gap = 10, empties = [], colors = {}) => {
  const cw = (w - gap * (cols - 1)) / cols;
  const ch = (h - gap * (rows - 1)) / rows;
  const cells = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const index = row * cols + col;
      cells.push(tile(x + col * (cw + gap), y + row * (ch + gap), cw, ch, !empties.includes(index), colors[index] ?? C.teal));
    }
  }

  return cells.join('');
};

const frame = (x, y, w, h, label, note, inner) =>
  `${rect(x, y, w, h, C.panel2, C.line, 20)}
   ${text(x + 22, y + 36, label, 15, C.teal, 600, 'letter-spacing="2"')}
   ${note ? text(x + w - 22, y + 36, note, 13, C.muted, 400, 'text-anchor="end"') : ''}
   ${inner}`;

const arrowLine = (x1, y1, x2, y2, color = C.muted, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2.5" ${dash ? `stroke-dasharray="${dash}"` : ''} marker-end="url(#arrow)"/>`;

const motif = {
  title: () => `
    ${frame(80, 70, 300, 230, 'SNAPSHOT 01', 'root', grid(102, 108, 256, 150, 3, 2))}
    ${frame(250, 210, 300, 230, 'SNAPSHOT 02', 'main', grid(272, 248, 256, 150, 3, 2))}
    ${frame(420, 350, 300, 230, 'SNAPSHOT 03', 'HEAD', grid(442, 388, 256, 150, 3, 2, 10, [], { 0: C.teal, 2: C.amber }))}`,

  report: () => `${doc(300, 100, 300, 420, 'report final', 0, 'saved · no history')}`,

  versions: () => `
    ${doc(90, 150, 220, 320, 'final', -8, 'Monday')}
    ${doc(330, 110, 220, 340, 'version two', 0, 'Tuesday')}
    ${doc(570, 150, 220, 320, 'really final', 8, 'next week')}`,

  copies: () => `
    <g opacity="0.35">${doc(60, 150, 210, 290, 'final')}${doc(290, 120, 210, 290, 'v2')}${doc(520, 150, 210, 290, 'v3')}</g>
    ${rect(560, 30, 300, 100, 'none', C.amber, 14, 'stroke-dasharray="8 8"')}
    ${text(590, 72, 'what changed?', 26, C.amber, 600)}
    ${text(590, 104, 'only you remember', 16, C.muted)}`,

  deltaChain: () => `
    ${[0, 1, 2, 3].map((index) => {
      const x = 40 + index * 205;
      return `${index ? `<line x1="${x - 45}" y1="300" x2="${x}" y2="300" stroke="${C.line}" stroke-width="3"/>` : ''}
        ${node(x, 240, 120, 120, `v${index + 1}`, index ? `+${[0, 12, 3, 7][index]} −${[0, 2, 0, 4][index]}` : 'original', index ? C.line : C.teal)}`;
    }).join('')}
    ${text(450, 440, 'store once, then record the change', 20, C.muted, 400, 'text-anchor="middle"')}`,

  tinyDelta: () => `
    ${node(40, 200, 270, 190, 'original', 'stored once', C.teal)}
    ${[0, 1, 2].map((index) => {
      const y = 190 + index * 80;
      const width = [200, 90, 140][index];
      const color = [C.teal, C.red, C.blue][index];
      return `${rect(430, y, width, 16, color, 'none', 8)}${text(430, y + 42, ['+2 files', '−1 line', '+1 rename'][index], 17, C.muted)}`;
    }).join('')}`,

  fragileChain: () => `
    ${[0, 1, 2, 3, 4].map((index) => {
      const x = 30 + index * 170;
      return `${index ? `<line x1="${x - 62}" y1="260" x2="${x}" y2="260" stroke="${C.line}" stroke-width="3"/>` : ''}
        ${node(x, 210, 100, 100, `v${index + 1}`)}`;
    }).join('')}
    <path d="M 740 390 C 800 470, 110 470, 140 404" fill="none" stroke="${C.amber}" stroke-width="2.5" stroke-dasharray="7 7" marker-end="url(#arrowAmber)"/>
    ${text(450, 510, 'replay every change from the start', 20, C.amber, 400, 'text-anchor="middle"')}`,

  brokenLink: () => `
    ${[0, 1, 2, 3].map((index) => {
      const x = 30 + index * 190;
      const broken = index === 2;
      return `${index ? `<line x1="${x - 80}" y1="230" x2="${x}" y2="230" stroke="${index > 2 ? C.red : C.line}" stroke-width="3" ${index > 1 ? 'stroke-dasharray="7 7"' : ''}/>` : ''}
        ${node(x, 180, 110, 100, `v${index + 1}`, broken ? 'damaged' : '', broken ? C.red : C.line)}`;
    }).join('')}
    ${rect(120, 360, 660, 110, 'rgba(251,113,133,0.08)', C.red, 12)}
    ${text(150, 404, 'what did this look like last Tuesday?', 26, C.ink, 600)}
    ${text(150, 438, 'replay everything after the break', 17, C.muted)}`,

  snapshot: () => `${frame(120, 40, 660, 540, 'SNAPSHOT', 'whole project', grid(146, 80, 608, 460, 4, 3, 14, [], { 2: C.teal, 5: C.amber, 9: C.blue }))}
    ${['tl', 'tr', 'bl', 'br'].map((corner) => {
      const x = corner.includes('l') ? 106 : 766;
      const y = corner.startsWith('t') ? 26 : 566;
      return `<path d="M ${x} ${y + 16} L ${x} ${y} L ${x + 16} ${y}" stroke="${C.teal}" stroke-width="3" fill="none"/>`;
    }).join('')}`,

  complete: () => `
    ${rect(20, 110, 340, 380, C.panel2, C.line, 18)}
    ${text(44, 150, 'DELTA', 14, C.muted, 600, 'letter-spacing="2"')}
    ${text(70, 250, '+ 2', 34, C.teal, 600)}
    ${text(70, 300, '− 1', 34, C.red, 600)}
    ${text(44, 448, 'a description of the change', 17, C.muted)}
    ${text(390, 310, '→', 40, C.muted)}
    ${rect(470, 110, 380, 380, C.panel2, C.teal, 18, 'stroke-opacity="0.4"')}
    ${text(494, 150, 'SNAPSHOT', 14, C.teal, 600, 'letter-spacing="2"')}
    ${grid(494, 180, 332, 240, 3, 3, 10)}
    ${text(494, 452, 'every file and directory', 17, C.muted)}`,

  hash: () => `
    ${doc(30, 130, 170, 240, 'a.txt', -6)}
    ${doc(90, 230, 170, 240, 'a.txt copy', 5)}
    ${text(300, 330, '→', 34, C.muted)}
    ${rect(360, 270, 190, 70, 'rgba(94,234,212,0.1)', C.teal, 14)}
    ${text(455, 315, '9f2c…d1', 25, C.teal, 600, 'text-anchor="middle"')}
    ${text(555, 330, '→', 34, C.muted)}
    ${rect(610, 150, 250, 300, C.panel, C.line, 18)}
    ${text(634, 190, 'packed objects', 16, C.muted)}
    ${[0, 1, 2, 3].map((index) => rect(634, 220 + index * 48, 200, 16, 'rgba(94,234,212,0.3)', 'none', 8)).join('')}`,

  jump: () => `
    <line x1="60" y1="300" x2="850" y2="300" stroke="${C.line}" stroke-width="2"/>
    ${[0, 1, 2, 3, 4].map((index) => {
      const x = 80 + index * 180;
      const active = index === 1;
      return `${circle(x, 300, active ? 12 : 9, active ? C.teal : '#1b2a42', active ? C.teal : C.line)}
        ${text(x, 350, `v${index + 1}`, 17, active ? C.teal : C.muted, 400, 'text-anchor="middle"')}`;
    }).join('')}
    <path d="M 770 260 C 720 80, 180 80, 180 272" fill="none" stroke="${C.teal}" stroke-width="3" marker-end="url(#arrowTeal)"/>
    ${text(450, 480, 'open the snapshot directly', 21, C.muted, 400, 'text-anchor="middle"')}`,

  branch: () => `
    ${frame(60, 90, 300, 300, '03', 'HEAD', grid(84, 126, 252, 216, 2, 2, 10))}
    ${[
      ['main', C.teal, 150],
      ['feature', C.amber, 250],
      ['fix', C.blue, 350],
    ].map(([label, color, y]) => `${arrowLine(380, 330, 470, y, color)}${rect(480, y - 26, 170, 52, C.panel, color, 26)}${text(565, y + 8, label, 20, color, 500, 'text-anchor="middle"')}`).join('')}
    ${text(60, 470, 'a label points at a commit', 19, C.muted)}`,

  tree: () => `
    ${node(20, 220, 170, 130, 'commit', 'a1b2c3', C.teal)}
    ${arrowLine(200, 285, 270, 285)}
    ${node(280, 220, 160, 130, 'tree', 'root')}
    ${arrowLine(450, 285, 520, 285)}
    ${['README.md', 'index.html', 'app.js'].map((name, index) => `${node(530, 120 + index * 120, 200, 90, 'blob', name)}`).join('')}
    ${arrowLine(450, 285, 500, 165)}${arrowLine(450, 285, 500, 405)}`,

  parents: () => `
    ${[0, 1, 2, 3].map((index) => {
      const x = 80 + index * 200;
      const head = index === 3;
      return `${index ? `<line x1="${x - 5}" y1="300" x2="${x - 95}" y2="300" stroke="${C.muted}" stroke-width="2.5" marker-end="url(#arrow)"/>` : ''}
        ${circle(x + 50, 300, 55, C.panel, head ? C.teal : C.line)}
        ${text(x + 50, 298, `c${index + 1}`, 22, C.ink, 600, 'text-anchor="middle"')}
        ${head ? text(x + 50, 326, 'HEAD', 12, C.teal, 600, 'text-anchor="middle" letter-spacing="2"') : ''}`;
    }).join('')}
    ${text(450, 480, 'parent links form the history you see in git log', 19, C.muted, 400, 'text-anchor="middle"')}`,

  equation: () => `
    ${rect(30, 250, 200, 100, C.panel, C.line, 16)}${text(130, 313, 'snapshot', 26, C.ink, 600, 'text-anchor="middle"')}
    ${text(260, 318, '+', 34, C.muted, 400, 'text-anchor="middle"')}
    ${rect(300, 250, 170, 100, C.panel, C.line, 16)}${text(385, 313, 'parent', 26, C.ink, 600, 'text-anchor="middle"')}
    ${text(505, 318, '≠', 36, C.muted, 400, 'text-anchor="middle"')}
    ${rect(540, 250, 150, 100, C.panel, C.line, 16, 'stroke-dasharray="6 6"')}${text(615, 313, 'diff', 26, C.muted, 600, 'text-anchor="middle" text-decoration="line-through"')}
    ${text(450, 440, 'git diff compares snapshots later', 19, C.muted, 400, 'text-anchor="middle"')}`,

  diffView: () => `
    ${frame(10, 140, 250, 300, 'SNAPSHOT A', '', grid(32, 180, 206, 230, 3, 2, 10, [], { 1: C.amber }))}
    ${frame(280, 140, 250, 300, 'SNAPSHOT B', '', grid(302, 180, 206, 230, 3, 2, 10, [1], { 1: C.blue }))}
    ${text(550, 300, '→', 34, C.muted)}
    ${rect(610, 170, 250, 240, C.panel, C.line, 16)}
    ${text(634, 210, 'DIFF', 14, C.muted, 600, 'letter-spacing="2"')}
    ${text(634, 270, '+ 2 lines', 24, C.teal, 600)}
    ${text(634, 316, '− 1 line', 24, C.red, 600)}
    ${text(634, 372, 'a view, not storage', 15, C.muted)}`,

  states: () => `
    <line x1="80" y1="300" x2="840" y2="300" stroke="${C.line}" stroke-width="2"/>
    ${[0, 1, 2].map((index) => {
      const x = 140 + index * 280;
      return `${circle(x, 300, 12, C.bg, C.teal)}${circle(x, 300, 6, C.teal, C.teal)}${text(x, 350, `state ${index + 1}`, 18, C.muted, 400, 'text-anchor="middle"')}`;
    }).join('')}
    <path d="M 700 270 C 700 120, 240 120, 240 274" fill="none" stroke="${C.amber}" stroke-width="3" marker-end="url(#arrowAmber)"/>
    ${text(450, 475, 'restore · compare · recover', 21, C.amber, 400, 'text-anchor="middle"')}`,

  copiesVsCommits: () => `
    ${text(190, 100, 'COPIES', 15, C.muted, 600, 'text-anchor="middle" letter-spacing="2"')}
    ${doc(40, 150, 160, 230, 'final', -6)}
    ${doc(90, 230, 160, 230, 'v2', 0)}
    ${doc(140, 310, 160, 230, 'v3', 6)}
    ${text(190, 600, 'files preserved', 17, C.muted, 400, 'text-anchor="middle"')}
    <line x1="450" y1="120" x2="450" y2="580" stroke="${C.line}"/>
    ${text(700, 100, 'COMMITS', 15, C.muted, 600, 'text-anchor="middle" letter-spacing="2"')}
    ${frame(520, 150, 340, 330, 'HEAD', 'state', grid(542, 186, 296, 260, 3, 3, 10))}
    ${text(700, 600, 'state + history', 17, C.muted, 400, 'text-anchor="middle"')}`,

  endCard: () => `
    ${frame(40, 130, 360, 360, 'SNAPSHOT', 'HEAD', grid(64, 168, 312, 290, 3, 3, 12))}
    <line x1="490" y1="470" x2="790" y2="190" stroke="${C.teal}" stroke-width="2.5" marker-end="url(#arrowTeal)"/>
    ${circle(490, 470, 9, C.teal, C.teal)}
    ${circle(610, 370, 9, C.teal, C.teal)}
    ${circle(700, 286, 9, C.amber, C.amber)}
    ${circle(790, 190, 9, C.teal, C.teal)}
    ${text(560, 560, 'a history you can walk', 18, C.muted)}`,
};

export function renderSvg(beat, index, total, brand = '') {
  const progress = total > 1 ? (index / (total - 1)) * 860 : 860;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
    <defs>
      <radialGradient id="glowA" cx="80%" cy="20%" r="60%">
        <stop offset="0%" stop-color="${C.teal}" stop-opacity="0.13"/>
        <stop offset="100%" stop-color="${C.teal}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowB" cx="10%" cy="90%" r="55%">
        <stop offset="0%" stop-color="${C.amber}" stop-opacity="0.1"/>
        <stop offset="100%" stop-color="${C.amber}" stop-opacity="0"/>
      </radialGradient>
      <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
        <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#94b2db" stroke-opacity="0.05" stroke-width="1"/>
      </pattern>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="${C.muted}"/>
      </marker>
      <marker id="arrowTeal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="${C.teal}"/>
      </marker>
      <marker id="arrowAmber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="${C.amber}"/>
      </marker>
    </defs>
    <rect width="1920" height="1080" fill="${C.bg}"/>
    <rect width="1920" height="1080" fill="url(#grid)"/>
    <rect width="1920" height="1080" fill="url(#glowA)"/>
    <rect width="1920" height="1080" fill="url(#glowB)"/>

    ${beat.kicker ? `<rect x="110" y="286" width="34" height="3" rx="2" fill="${C.teal}"/>
      ${text(160, 296, beat.kicker, 19, C.teal, 600, 'letter-spacing="4.5"')}` : ''}
    ${beat.heading.map((line, lineIndex) => text(110, 404 + lineIndex * 96, line, 88, C.ink, 600, 'letter-spacing="-3"')).join('')}
    ${beat.body.map((line, lineIndex) => text(110, 640 + lineIndex * 48, line, 32, C.muted)).join('')}

    <g transform="translate(910 220)">${motif[beat.motif]()}</g>

    ${text(110, 1030, brand, 17, C.muted, 400, 'letter-spacing="1"')}
    ${text(1810, 1030, `${String(index + 1).padStart(2, '0')} / ${total}`, 17, C.muted, 400, 'text-anchor="end" letter-spacing="1"')}
    <rect x="110" y="1064" width="1700" height="5" rx="2" fill="${C.line}" fill-opacity="0.7"/>
    <rect x="110" y="1064" width="${progress}" height="5" rx="2" fill="${C.teal}"/>
  </svg>`;
}

function circle(cx, cy, r, fill, stroke = 'none') {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
}
