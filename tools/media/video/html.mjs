const palette = {
  bg: '#080d18',
  ink: '#eef4ff',
  muted: '#9db0cb',
  line: '#22314c',
  teal: '#5eead4',
  amber: '#fbbf24',
  red: '#fb7185',
  blue: '#93c5fd',
};

const doc = (name, meta = '', extra = '') => `
  <div class="doc ${extra}">
    <span class="tag">DOCX</span>
    <div class="doc-lines"><i></i><i></i><i></i><i></i><i class="short"></i></div>
    <span class="doc-name">${name}</span>
    ${meta ? `<span class="doc-meta">${meta}</span>` : ''}
  </div>`;

const chip = (label, note = '', tone = '') =>
  `<div class="chip ${tone}"><span>${label}</span>${note ? `<em>${note}</em>` : ''}</div>`;

const tile = (filled = true, tone = '') => `<i class="tile ${filled ? 'on' : ''} ${tone}"></i>`;

const grid = (cols, rows, opts = {}) =>
  `<div class="grid" style="--cols:${cols};--rows:${rows}">${Array.from({ length: cols * rows }, (_, index) =>
    tile(
      opts.empty ? opts.empty(index) !== false : true,
      opts.tone ? opts.tone(index) : '',
    ),
  ).join('')}</div>`;

const motif = {
  title: () => `
    <div class="stack">
      <div class="frame small"><div class="frame-head"><span>SNAPSHOT 03</span><em>HEAD</em></div>${grid(3, 2)}</div>
      <div class="frame small mid"><div class="frame-head"><span>SNAPSHOT 02</span><em>main</em></div>${grid(3, 2)}</div>
      <div class="frame small"><div class="frame-head"><span>SNAPSHOT 01</span><em>root</em></div>${grid(3, 2)}</div>
    </div>`,

  report: () => `<div class="center">${doc('report final', 'saved · no history')}</div>`,

  versions: () => `
    <div class="fan">
      ${doc('final', 'Monday', 'left')}
      ${doc('version two', 'Tuesday', 'mid')}
      ${doc('really final', 'next week', 'right')}
    </div>`,

  copies: () => `
    <div class="copies">
      <div class="faded">${doc('final')}${doc('v2')}${doc('v3')}</div>
      <div class="bubble">what changed?<br /><span>only you remember</span></div>
    </div>`,

  deltaChain: () => `
    <div class="chain">
      ${['v1', 'v2', 'v3', 'v4']
        .map((label, index) => `${index ? '<i class="link"></i>' : ''}${chip(label, index ? `+${[0, 12, 3, 7][index]} −${[0, 2, 0, 4][index]}` : 'original')}`)
        .join('')}
    </div>
    <div class="caption">store once, then record the change</div>`,

  tinyDelta: () => `
    <div class="tiny">
      <div class="big-box">original<span>stored once</span></div>
      <div class="bars">
        <div><i style="width:64%"></i><span>+2 files</span></div>
        <div><i style="width:28%;background:var(--red)"></i><span>−1 line</span></div>
        <div><i style="width:44%;background:var(--blue)"></i><span>+1 rename</span></div>
      </div>
    </div>`,

  fragileChain: () => `
    <div class="chain fragile">
      ${['v1', 'v2', 'v3', 'v4', 'v5']
        .map((label, index) => `${index ? '<i class="link"></i>' : ''}${chip(label)}`)
        .join('')}
    </div>
    <div class="rewind">
      <svg viewBox="0 0 860 90" width="100%">
        <path d="M 700 10 C 760 70, 120 70, 150 12" fill="none" stroke="${palette.amber}" stroke-width="2" stroke-dasharray="7 7" />
        <path d="M 150 12 l 16 10 l 2 -18 z" fill="${palette.amber}" />
      </svg>
      <span>replay every change from the start</span>
    </div>`,

  brokenLink: () => `
    <div class="chain broken">
      ${chip('v1')}<i class="link"></i>${chip('v2')}<i class="link"></i>${chip('v3', 'damaged', 'bad')}<i class="link dead"></i>${chip('v4')}<i class="link dead"></i>${chip('v5')}
    </div>
    <div class="question">what did this look like last Tuesday?
      <span>replay everything after the break</span>
    </div>`,

  snapshot: () => `
    <div class="frame">
      <div class="frame-head"><span>SNAPSHOT</span><em>whole project</em></div>
      ${grid(4, 3)}
      <span class="corner tl"></span><span class="corner tr"></span>
      <span class="corner bl"></span><span class="corner br"></span>
    </div>`,

  complete: () => `
    <div class="compare">
      <div class="panel">
        <span class="panel-label">delta</span>
        <div class="mini-diff"><i class="plus">+</i><i class="minus">−</i></div>
        <span class="panel-note">a description of the change</span>
      </div>
      <div class="arrow">→</div>
      <div class="panel accent">
        <span class="panel-label">snapshot</span>
        ${grid(3, 3)}
        <span class="panel-note">every file and directory</span>
      </div>
    </div>`,

  hash: () => `
    <div class="hash">
      <div class="hash-docs">${doc('a.txt')}${doc('a.txt copy')}</div>
      <div class="hash-arrow">→</div>
      <div class="hash-key">9f2c…d1</div>
      <div class="hash-arrow">→</div>
      <div class="packed"><span>packed objects</span><i></i><i></i><i></i></div>
    </div>`,

  jump: () => `
    <div class="timeline">
      <div class="tl-line"></div>
      ${['v1', 'v2', 'v3', 'v4', 'v5'].map((label, index) => `<div class="tl-node ${index === 1 ? 'active' : ''}" style="left:${8 + index * 20}%"><i></i><span>${label}</span></div>`).join('')}
      <svg class="jump-arc" viewBox="0 0 860 220">
        <path d="M 740 170 C 700 20, 190 20, 175 150" fill="none" stroke="${palette.teal}" stroke-width="3" />
        <path d="M 175 150 l 22 -8 l -6 22 z" fill="${palette.teal}" />
      </svg>
      <div class="tl-note">open the snapshot directly</div>
    </div>`,

  branch: () => `
    <div class="branches">
      <div class="frame tiny-frame"><div class="frame-head"><span>03</span></div>${grid(2, 2)}</div>
      <div class="branch-labels">
        <span class="label main">main</span>
        <span class="label feature">feature</span>
        <span class="label fix">fix</span>
      </div>
      <div class="branch-note">a label points at a commit</div>
    </div>`,

  tree: () => `
    <div class="tree">
      <div class="node commit"><span>commit</span><em>a1b2c3</em></div>
      <div class="tree-arrow">→</div>
      <div class="node tree-node"><span>tree</span><em>root</em></div>
      <div class="tree-arrow">→</div>
      <div class="blobs">
        <div class="node blob"><span>blob</span><em>README.md</em></div>
        <div class="node blob"><span>blob</span><em>index.html</em></div>
        <div class="node blob"><span>blob</span><em>app.js</em></div>
      </div>
    </div>`,

  parents: () => `
    <div class="parents">
      ${['c1', 'c2', 'c3', 'c4'].map((label, index) => `${index ? '<i class="parent-arrow">←</i>' : ''}<div class="commit-dot ${index === 3 ? 'head' : ''}"><span>${label}</span>${index === 3 ? '<em>HEAD</em>' : ''}</div>`).join('')}
    </div>
    <div class="caption">parent links form the history you see in git log</div>`,

  equation: () => `
    <div class="equation">
      <div class="eq-box">snapshot</div>
      <span class="op">+</span>
      <div class="eq-box">parent</div>
      <span class="op">≠</span>
      <div class="eq-box diff">diff</div>
    </div>
    <div class="caption">git diff compares snapshots later</div>`,

  diffView: () => `
    <div class="diff">
      <div class="panel small-panel">
        <span class="panel-label">snapshot A</span>
        ${grid(3, 2, { tone: (index) => (index === 1 ? 'warm' : '') })}
      </div>
      <div class="panel small-panel">
        <span class="panel-label">snapshot B</span>
        ${grid(3, 2, { empty: (index) => index !== 1, tone: (index) => (index === 1 ? 'cool' : '') })}
      </div>
      <div class="arrow">→</div>
      <div class="diff-card">
        <div class="diff-head">diff</div>
        <i class="plus">+ 2 lines</i>
        <i class="minus">− 1 line</i>
      </div>
    </div>`,

  states: () => `
    <div class="states">
      <div class="state-line"></div>
      ${['state 1', 'state 2', 'state 3'].map((label, index) => `<div class="state" style="left:${12 + index * 30}%"><i></i><span>${label}</span></div>`).join('')}
      <svg class="undo-arc" viewBox="0 0 860 180">
        <path d="M 660 40 C 660 150, 250 150, 250 44" fill="none" stroke="${palette.amber}" stroke-width="3" />
        <path d="M 250 44 l 18 8 l -2 -20 z" fill="${palette.amber}" />
      </svg>
      <div class="state-note">restore · compare · recover</div>
    </div>`,

  copiesVsCommits: () => `
    <div class="two-up">
      <div class="col">
        <span class="col-label">copies</span>
        <div class="stack-mini">${doc('final')}${doc('v2')}${doc('v3')}</div>
        <span class="col-note">files preserved</span>
      </div>
      <div class="divider"></div>
      <div class="col">
        <span class="col-label">commits</span>
        <div class="frame tiny-frame">${grid(3, 3)}</div>
        <span class="col-note">state + history</span>
      </div>
    </div>`,

  endCard: () => `
    <div class="end">
      <div class="frame small-frame">${grid(3, 3)}</div>
      <div class="end-graph">
        <i class="dot d1"></i><i class="dot d2"></i><i class="dot d3"></i>
        <svg viewBox="0 0 320 120"><path d="M 20 90 L 130 60 L 240 30" fill="none" stroke="${palette.teal}" stroke-width="2" /><path d="M 240 30 l -14 4 l 5 13 z" fill="${palette.teal}" /></svg>
      </div>
    </div>`,
};

const css = `
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1920px; height: 1080px; }
  body {
    background:
      radial-gradient(900px 620px at 82% 18%, rgba(94, 234, 212, 0.13), transparent 70%),
      radial-gradient(760px 520px at 12% 88%, rgba(251, 191, 36, 0.10), transparent 72%),
      ${palette.bg};
    color: ${palette.ink};
    font-family: Inter, 'DejaVu Sans', sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
  .page {
    position: relative;
    width: 1920px;
    height: 1080px;
    padding: 96px 110px 84px;
    display: grid;
    grid-template-columns: 780px 1fr;
    gap: 60px;
  }
  .page::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(148, 178, 219, 0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(148, 178, 219, 0.045) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: radial-gradient(circle at 60% 45%, black, transparent 78%);
    pointer-events: none;
  }
  .text { position: relative; display: flex; flex-direction: column; justify-content: center; gap: 26px; }
  .kicker {
    display: flex; align-items: center; gap: 14px;
    font-size: 19px; font-weight: 600; letter-spacing: 0.24em;
    text-transform: uppercase; color: ${palette.teal};
  }
  .kicker::before { content: ''; width: 34px; height: 3px; border-radius: 2px; background: ${palette.teal}; }
  h1 { margin: 0; font-size: 92px; line-height: 1.04; letter-spacing: -0.035em; font-weight: 600; }
  h1 span { display: block; }
  .body { margin: 0; font-size: 32px; line-height: 1.5; color: ${palette.muted}; font-weight: 400; }
  .body span { display: block; }
  .footer {
    position: absolute; left: 110px; right: 110px; bottom: 46px;
    display: flex; justify-content: space-between; align-items: center;
    font-size: 17px; letter-spacing: 0.08em; color: rgba(157, 176, 203, 0.7);
  }
  .progress { position: absolute; left: 0; right: 0; bottom: 0; height: 5px; background: rgba(34, 49, 76, 0.7); }
  .progress i { display: block; height: 100%; background: linear-gradient(90deg, ${palette.teal}, ${palette.amber}); }

  .motif { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; }

  .doc {
    width: 300px; min-height: 372px; padding: 26px 26px 24px;
    background: #f2f6fc; color: #0b1220; border-radius: 18px;
    box-shadow: 0 30px 70px rgba(0, 0, 0, 0.45);
    display: flex; flex-direction: column; gap: 14px;
  }
  .tag { align-self: flex-start; font-size: 13px; font-weight: 700; letter-spacing: 0.12em; color: #4c6b93; }
  .doc-lines { display: flex; flex-direction: column; gap: 11px; }
  .doc-lines i { height: 9px; border-radius: 5px; background: #cdd9e8; }
  .doc-lines i.short { width: 56%; }
  .doc-name { margin-top: auto; font-size: 25px; font-weight: 600; }
  .doc-meta { font-size: 15px; color: #6a819d; }
  .center { display: flex; align-items: center; justify-content: center; }

  .fan { position: relative; width: 100%; height: 560px; }
  .fan .doc { position: absolute; top: 84px; width: 250px; min-height: 320px; }
  .fan .doc.left { left: 40px; transform: rotate(-9deg) translateY(26px); }
  .fan .doc.mid { left: 305px; z-index: 2; }
  .fan .doc.right { left: 570px; transform: rotate(9deg) translateY(26px); }

  .copies { position: relative; width: 100%; height: 600px; }
  .faded { position: relative; height: 100%; }
  .faded .doc { position: absolute; width: 230px; min-height: 300px; opacity: 0.33; }
  .faded .doc:nth-child(1) { left: 40px; top: 120px; }
  .faded .doc:nth-child(2) { left: 300px; top: 90px; }
  .faded .doc:nth-child(3) { left: 560px; top: 120px; }
  .bubble {
    position: absolute; right: 20px; top: 20px; padding: 24px 28px;
    border: 1px dashed ${palette.amber}; border-radius: 16px;
    color: ${palette.amber}; font-size: 27px; line-height: 1.35;
  }
  .bubble span { color: ${palette.muted}; font-size: 19px; }

  .chain { display: flex; align-items: center; justify-content: center; gap: 0; width: 100%; }
  .chip {
    width: 132px; min-height: 132px; border: 1px solid ${palette.line}; border-radius: 16px;
    background: rgba(19, 31, 51, 0.9); display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 8px;
    font-size: 24px; font-weight: 600;
  }
  .chip em { font-style: normal; font-size: 16px; color: ${palette.amber}; letter-spacing: 0.02em; }
  .chip.bad { border-color: ${palette.red}; background: rgba(251, 113, 133, 0.12); }
  .chip.bad em { color: ${palette.red}; }
  .link { width: 46px; height: 2px; background: ${palette.line}; }
  .link.dead { background: repeating-linear-gradient(90deg, ${palette.red} 0 6px, transparent 6px 12px); }
  .caption { margin-top: 40px; text-align: center; color: ${palette.muted}; font-size: 22px; }

  .tiny { display: flex; align-items: center; gap: 46px; width: 100%; }
  .big-box {
    width: 300px; height: 230px; border: 1px solid ${palette.line}; border-radius: 18px;
    background: rgba(19, 31, 51, 0.9); display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 10px; font-size: 30px; font-weight: 600;
  }
  .big-box span { font-size: 17px; color: ${palette.muted}; font-weight: 400; }
  .bars { flex: 1; display: flex; flex-direction: column; gap: 22px; }
  .bars div { display: flex; flex-direction: column; gap: 8px; }
  .bars i { display: block; height: 16px; border-radius: 8px; background: ${palette.teal}; }
  .bars span { font-size: 18px; color: ${palette.muted}; }

  .fragile .chip { width: 110px; min-height: 110px; }
  .rewind { margin-top: 34px; text-align: center; color: ${palette.amber}; font-size: 21px; }

  .broken .chip { width: 105px; min-height: 105px; }
  .broken .link { width: 30px; }
  .question {
    margin-top: 42px; padding: 22px 26px; border-left: 3px solid ${palette.red};
    background: rgba(251, 113, 133, 0.08); border-radius: 0 12px 12px 0;
    font-size: 26px; line-height: 1.4;
  }
  .question span { display: block; margin-top: 6px; font-size: 18px; color: ${palette.muted}; }

  .frame {
    width: 620px; padding: 22px; border: 1px solid ${palette.line};
    border-radius: 20px; background: rgba(13, 23, 40, 0.85); position: relative;
  }
  .frame.small { width: 340px; padding: 16px; position: absolute; }
  .frame.small.mid { z-index: 2; transform: translate(-6px, -22px); }
  .stack { position: relative; width: 100%; height: 580px; }
  .stack .frame:nth-child(1) { right: 40px; top: 60px; transform: rotate(3deg); }
  .stack .frame:nth-child(2) { right: 150px; top: 200px; }
  .stack .frame:nth-child(3) { right: 260px; top: 340px; transform: rotate(-3deg); }
  .frame-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .frame-head span { font-size: 16px; letter-spacing: 0.18em; color: ${palette.teal}; font-weight: 600; }
  .frame-head em { font-style: normal; font-size: 14px; color: ${palette.muted}; }
  .grid { display: grid; grid-template-columns: repeat(var(--cols), 1fr); gap: 10px; }
  .tile { display: block; height: 74px; border-radius: 8px; background: rgba(34, 49, 76, 0.55); }
  .tile.on { background: linear-gradient(140deg, #2c4a63, #1d3249); border: 1px solid rgba(94, 234, 212, 0.22); }
  .tile.warm { background: rgba(251, 191, 36, 0.22); border-color: rgba(251, 191, 36, 0.45); }
  .tile.cool { background: rgba(147, 197, 253, 0.22); border-color: rgba(147, 197, 253, 0.45); }
  .corner { position: absolute; width: 26px; height: 26px; border: 2px solid ${palette.teal}; }
  .corner.tl { top: -2px; left: -2px; border-right: 0; border-bottom: 0; border-radius: 8px 0 0 0; }
  .corner.tr { top: -2px; right: -2px; border-left: 0; border-bottom: 0; border-radius: 0 8px 0 0; }
  .corner.bl { bottom: -2px; left: -2px; border-right: 0; border-top: 0; border-radius: 0 0 0 8px; }
  .corner.br { bottom: -2px; right: -2px; border-left: 0; border-top: 0; border-radius: 0 0 8px 0; }

  .compare { display: flex; align-items: center; gap: 24px; width: 100%; }
  .panel {
    flex: 1; padding: 26px; border: 1px solid ${palette.line}; border-radius: 18px;
    background: rgba(13, 23, 40, 0.85); display: flex; flex-direction: column; gap: 18px;
  }
  .panel.accent { border-color: rgba(94, 234, 212, 0.35); }
  .panel-label { font-size: 16px; letter-spacing: 0.18em; text-transform: uppercase; color: ${palette.muted}; }
  .panel-note { font-size: 16px; color: ${palette.muted}; line-height: 1.4; }
  .mini-diff { display: flex; flex-direction: column; gap: 12px; }
  .mini-diff i { font-style: normal; font-size: 30px; font-weight: 600; }
  .plus { color: ${palette.teal}; }
  .minus { color: ${palette.red}; }
  .arrow { font-size: 42px; color: ${palette.muted}; }

  .hash { display: flex; align-items: center; gap: 18px; width: 100%; }
  .hash-docs { position: relative; width: 240px; height: 400px; }
  .hash-docs .doc { position: absolute; width: 190px; min-height: 240px; }
  .hash-docs .doc:nth-child(1) { left: 0; top: 20px; transform: rotate(-6deg); }
  .hash-docs .doc:nth-child(2) { left: 46px; top: 120px; transform: rotate(5deg); }
  .hash-docs .doc-name { font-size: 18px; }
  .hash-arrow { font-size: 32px; color: ${palette.muted}; }
  .hash-key {
    padding: 20px 24px; border-radius: 14px; border: 1px solid rgba(94, 234, 212, 0.5);
    background: rgba(94, 234, 212, 0.1); color: ${palette.teal}; font-size: 26px; font-weight: 600;
  }
  .packed {
    flex: 1; min-height: 300px; padding: 24px; border: 1px solid ${palette.line};
    border-radius: 18px; background: rgba(19, 31, 51, 0.8);
    display: flex; flex-direction: column; justify-content: center; gap: 12px;
  }
  .packed span { font-size: 17px; color: ${palette.muted}; margin-bottom: 8px; }
  .packed i { height: 16px; border-radius: 8px; background: rgba(94, 234, 212, 0.3); }

  .timeline { position: relative; width: 100%; height: 470px; }
  .tl-line { position: absolute; left: 4%; right: 4%; top: 150px; height: 2px; background: ${palette.line}; }
  .tl-node { position: absolute; top: 128px; transform: translateX(-50%); text-align: center; }
  .tl-node i { display: block; width: 22px; height: 22px; border-radius: 50%; background: #1b2a42; border: 2px solid ${palette.line}; margin: 0 auto 12px; }
  .tl-node span { font-size: 17px; color: ${palette.muted}; }
  .tl-node.active i { background: ${palette.teal}; border-color: ${palette.teal}; box-shadow: 0 0 26px rgba(94, 234, 212, 0.7); }
  .tl-node.active span { color: ${palette.teal}; }
  .jump-arc { position: absolute; left: 0; top: 10px; width: 100%; }
  .tl-note { position: absolute; bottom: 40px; width: 100%; text-align: center; font-size: 22px; color: ${palette.muted}; }

  .branches { position: relative; width: 100%; height: 560px; display: flex; align-items: center; }
  .tiny-frame { width: 250px; }
  .branch-labels { display: flex; flex-direction: column; gap: 20px; margin-left: 40px; }
  .label { padding: 12px 22px; border-radius: 999px; font-size: 22px; border: 1px solid ${palette.line}; }
  .label.main { color: ${palette.teal}; border-color: rgba(94, 234, 212, 0.55); }
  .label.feature { color: ${palette.amber}; border-color: rgba(251, 191, 36, 0.5); }
  .label.fix { color: ${palette.blue}; border-color: rgba(147, 197, 253, 0.5); }
  .branch-note { position: absolute; bottom: 30px; left: 0; font-size: 20px; color: ${palette.muted}; }

  .tree { display: flex; align-items: center; gap: 20px; width: 100%; }
  .node {
    min-width: 150px; padding: 22px; border: 1px solid ${palette.line}; border-radius: 16px;
    background: rgba(19, 31, 51, 0.9); display: flex; flex-direction: column; gap: 8px;
  }
  .node span { font-size: 20px; font-weight: 600; }
  .node em { font-style: normal; font-size: 14px; color: ${palette.muted}; }
  .tree-arrow { font-size: 34px; color: ${palette.muted}; }
  .blobs { display: flex; flex-direction: column; gap: 12px; }
  .blobs .node { min-width: 190px; padding: 14px 18px; }
  .blobs .node span { font-size: 16px; color: ${palette.teal}; }
  .blobs .node em { font-size: 14px; }

  .parents { display: flex; align-items: center; justify-content: center; width: 100%; }
  .commit-dot {
    width: 128px; height: 128px; border-radius: 50%; border: 1px solid ${palette.line};
    background: rgba(19, 31, 51, 0.9); display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 4px; font-size: 22px; font-weight: 600;
  }
  .commit-dot em { font-style: normal; font-size: 13px; letter-spacing: 0.14em; color: ${palette.teal}; }
  .commit-dot.head { border-color: ${palette.teal}; box-shadow: 0 0 30px rgba(94, 234, 212, 0.25); }
  .parent-arrow { font-style: normal; font-size: 28px; color: ${palette.muted}; margin: 0 14px; }

  .equation { display: flex; align-items: center; justify-content: center; gap: 24px; width: 100%; }
  .eq-box {
    padding: 30px 34px; border-radius: 16px; border: 1px solid ${palette.line};
    background: rgba(19, 31, 51, 0.9); font-size: 32px; font-weight: 600;
  }
  .eq-box.diff { color: ${palette.muted}; text-decoration: line-through; border-style: dashed; }
  .op { font-size: 40px; color: ${palette.muted}; }

  .diff { display: flex; align-items: center; gap: 18px; width: 100%; }
  .small-panel { flex: 1; }
  .diff-card {
    width: 210px; padding: 24px; border: 1px solid ${palette.line}; border-radius: 16px;
    background: rgba(19, 31, 51, 0.9); display: flex; flex-direction: column; gap: 14px;
  }
  .diff-head { font-size: 16px; letter-spacing: 0.18em; text-transform: uppercase; color: ${palette.muted}; }
  .diff-card i { font-style: normal; font-size: 22px; font-weight: 600; }

  .states { position: relative; width: 100%; height: 440px; }
  .state-line { position: absolute; left: 10%; right: 10%; top: 150px; height: 2px; background: ${palette.line}; }
  .state { position: absolute; top: 128px; transform: translateX(-50%); text-align: center; }
  .state i { display: block; width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${palette.teal}; background: ${palette.bg}; margin: 0 auto 12px; }
  .state span { font-size: 18px; color: ${palette.muted}; }
  .undo-arc { position: absolute; left: 0; top: 0; width: 100%; }
  .state-note { position: absolute; bottom: 26px; width: 100%; text-align: center; font-size: 21px; color: ${palette.amber}; }

  .two-up { display: flex; align-items: stretch; gap: 34px; width: 100%; }
  .col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 22px; }
  .col-label { font-size: 16px; letter-spacing: 0.2em; text-transform: uppercase; color: ${palette.muted}; }
  .col-note { font-size: 18px; color: ${palette.muted}; text-align: center; }
  .divider { width: 1px; background: ${palette.line}; }
  .stack-mini { position: relative; width: 260px; height: 330px; }
  .stack-mini .doc { position: absolute; width: 170px; min-height: 220px; }
  .stack-mini .doc:nth-child(1) { left: 0; top: 0; transform: rotate(-7deg); }
  .stack-mini .doc:nth-child(2) { left: 44px; top: 54px; }
  .stack-mini .doc:nth-child(3) { left: 88px; top: 108px; transform: rotate(7deg); }
  .stack-mini .doc-name { font-size: 17px; }

  .end { display: flex; align-items: center; gap: 40px; width: 100%; }
  .small-frame { width: 340px; }
  .end-graph { position: relative; flex: 1; height: 260px; }
  .end-graph svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .dot { position: absolute; width: 18px; height: 18px; border-radius: 50%; background: ${palette.teal}; }
  .dot.d1 { left: 12%; bottom: 22%; }
  .dot.d2 { left: 44%; bottom: 44%; }
  .dot.d3 { left: 74%; bottom: 70%; }
`;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderHtml(beat, index, total, brand = '') {
  const progress = total > 1 ? (index / (total - 1)) * 100 : 100;

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<style>${css}</style></head>
<body><div class="page">
  <div class="text">
    ${beat.kicker ? `<div class="kicker">${beat.kicker}</div>` : ''}
    <h1>${beat.heading.map((line) => `<span>${line}</span>`).join('')}</h1>
    <p class="body">${beat.body.map((line) => `<span>${line}</span>`).join('')}</p>
  </div>
  <div class="motif">${motif[beat.motif]()}</div>
  <div class="footer"><span>${escapeHtml(brand)}</span><span>${String(index + 1).padStart(2, '0')} / ${total}</span></div>
  <div class="progress"><i style="width:${progress}%"></i></div>
</div></body></html>`;
}
