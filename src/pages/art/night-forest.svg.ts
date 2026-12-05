// A static, typeset landscape. Sample silhouettes on a glyph grid instead of
// painting polygons: tree needles, bark and the clearing each have their own ink.
export function GET() {
  const cols = 184, rows = 60;
  const grid = Array.from({ length: rows }, () => Array<string>(cols).fill(' '));
  const tint = grid.map(row => row.map(() => 0));
  let seed = 907;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const place = (x: number, y: number, glyph: string, ink: number) => {
    if (grid[y]?.[x] !== undefined) { grid[y][x] = glyph; tint[y][x] = ink; }
  };
  const pick = (chars: string) => chars[Math.floor(rand() * chars.length)];
  const farBank = (x: number) => 27 + Math.round(1.5 * Math.sin(x / 19));
  const nearBank = (x: number) => 43 + Math.round(4 * Math.sin((x - 26) / 30) + 1.4 * Math.cos(x / 9));
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (y < farBank(x)) {
        // A pale moon above a broken ridge, with distant scree below it.
        const moon = Math.hypot((x - 144) / 5.2, (y - 7) / 3.2);
        const ridge = 19 + 3 * Math.sin(x / 8) + 2 * Math.cos(x / 3.2);
        const shadow = Math.hypot((x - 146.4) / 5.2, (y - 5.9) / 3.2);
        if (moon < 1 && shadow > 1) place(x, y, pick('oO%'), 5);
        else if (moon < 1) continue;
        else if (y >= ridge && rand() < .8) place(x, y, pick('/.:^'), y - ridge < 1 ? 12 : 10);
        else if (rand() < .033) place(x, y, pick('..:+*'), rand() < .22 ? 5 : 3);
      } else if (y < nearBank(x)) {
        // Long, broken horizontal strokes read as still water, not grass.
        const wave = Math.sin(x / 5 + y * 2.3) + .5 * Math.cos(x / 2.8 - y * .6);
        const glint = Math.abs(x - 144 - 2 * Math.sin(y)) < 2 + (y - 25) * .32;
        if (wave > -.42) place(x, y, pick('._-~'), glint && wave > .4 ? 5 : wave > .92 ? 12 : 11);
      } else if (y === nearBank(x)) {
        place(x, y, pick('._o-'), 14);
      } else if (rand() < .83) {
        const tuft = Math.sin(x / 3 + y / 2) + Math.cos(x / 6 - y / 3);
        place(x, y, pick(tuft > 1.3 ? 'vY/' : '.,:;'), tuft > 1.3 ? 2 : tuft > .3 ? 14 : 13);
      }
    }
  }
  // Place pines by hand: open sky between crowns, open water between banks.
  const trees = [9, 20, 34, 52, 59, 74, 88, 104, 119, 130, 157, 170, 181]
    .map((x, i) => ({x, base: farBank(x) - 4, h: [9, 13, 11, 8, 12][i % 5], layer: 0}));
  trees.push(...[[9, 55, 33], [32, 49, 23], [69, 57, 16], [121, 51, 22], [173, 56, 35]]
    .map(([x, base, h]) => ({x, base, h, layer: 2})));
  for (const {x, base, h, layer} of trees) {
      for (let dy = 0; dy < h; dy++) {
        const y = base - h + dy;
        const span = Math.floor(dy * .42 * (.42 + .58 * ((dy % 5) / 4)));
        for (let dx = -span; dx <= span; dx++) {
          const lit = dx > span * .4;
          const needles = (dy % 5 === 4 || dx === span) && layer > 0;
          place(x + dx, y, dx === 0 && dy > h * .65 ? '|' : needles ? pick('/vY') : lit ? pick("/:'i") : pick('ix#|:'), needles && lit ? 4 : lit ? layer + 1 : layer === 0 ? 0 : 1);
        }
      }
      for (let n = 0; n < (layer ? 4 : 2); n++) {
        place(x, base + n, '|', 14);
        if (layer) place(x - 1, base + n, ':', 13);
      }
  }
  // Shore stones interrupt the low, warm earth texture.
  for (const [x, y] of [[37, 46], [42, 48], [122, 54], [130, 52]]) {
    for (const [dy, row] of ['.__', '/%%\\', '`--'].entries())
      [...row].forEach((ch, dx) => place(x + dx, y + dy, ch, dy === 0 ? 4 : 2));
  }
  // Ember light falls off across the bank; a ribbon of smoke drifts downwind.
  const fireX = 147, fireY = 48;
  for (let dy = -2; dy <= 4; dy++) for (let dx = -14; dx <= 14; dx++) {
    const radius = Math.hypot(dx / 14, dy / 4);
    if (radius < 1 && rand() > radius * .85) place(fireX + dx, fireY + dy, pick('.,v:'), radius < .5 ? 7 : 6);
  }
  for (let n = 0; n < 17; n++) {
    const x = fireX + Math.round(n * .42 + Math.sin(n * .56) * 1.8);
    place(x, fireY - 5 - n, pick('~:.'), 9);
    if (n % 3 !== 0) place(x + 1, fireY - 5 - n, '.', 9);
  }
  for (const [dy, row] of ['   )', '  ( )', '  )(|', ' (vV))', '(vMWVv)', '==xxx=='].entries())
    [...row].forEach((ch, dx) => { if (ch !== ' ') place(fireX - 3 + dx, fireY - 4 + dy, ch, dy === 5 ? 6 : /[MWV]/.test(ch) ? 16 : 15); });
  const palette = ['#354c48', '#466256', '#648572', '#85a38a', '#b0c9a0', '#e1e9fa', '#976443', '#ed9656', '#ffe8ac', '#a8adb8', '#393e50', '#334d69', '#789cb4', '#56463e', '#917962', '#ed9656', '#ffe8ac'];
  // Four fine marks per terrain cell: bark, grass and ripples have different
  // grain. Keep delicate sky points, smoke and the outline of the fire sparse.
  const stillFire: string[] = [], mist: string[] = [], reflections: string[][] = [[], []];
  const lines = Array.from({ length: rows * 2 }, (_, sy) => {
    const y = Math.floor(sy / 2);
    const row = grid[y].flatMap((g, x) => {
      if (g === ' ') return [' ', ' '];
      const ink = tint[y][x];
      if ((y < 17 && (g === '.' || g === '*' || g === '+')) || ink === 9) return sy % 2 ? [' ', ' '] : [g, ' '];
      const grain = g === '|' ? '|:' : '~-='.includes(g) ? '-~.' : 'vYi/'.includes(g) ? 'vi/:' : g + g + ':.';
      return [sy % 2 ? pick(grain) : g, pick(grain)];
    });
    let runs = '', start = 0;
    for (let x = 1; x <= row.length; x++) if (x === row.length || tint[y][x >> 1] !== tint[y][start >> 1]) {
      const text = row.slice(start, x).join('');
      if (text.trim()) {
        const ink = tint[y][start >> 1];
        const span = `<tspan x="${start * 6}" fill="${palette[ink]}">${text}</tspan>`;
        if (ink === 9 || ((ink === 12 || ink === 5) && y >= farBank(start >> 1) && y < nearBank(start >> 1))) {
          (ink === 9 ? mist : reflections[(y >> 1) % 2]).push(`<text y="${sy * 10 + 9}">${span}</text>`);
        } else if (ink === 15 || ink === 16) stillFire.push(`<text y="${sy * 10 + 9}">${span}</text>`);
        else runs += span;
      }
      start = x;
    }
    return `<text y="${sy * 10 + 9}">${runs}</text>`;
  });
  // Each mark lives once per cycle and resets only after it has disappeared.
  const timing = (duration: number) => `--life:${duration.toFixed(2)}s;--delay:-${(rand() * duration).toFixed(2)}s`;
  const wisps = Array.from({ length: 28 }, () => {
    const drift = Math.round(54 + rand() * 62), rise = Math.round(195 + rand() * 120);
    return `<text class="wisp" x="${fireX * 12 + Math.round(rand()*18)}" y="${(fireY-4)*20}" fill="#c3c4c7" style="${timing(4 + rand()*3)};--bend:${Math.round(rand()*29-12)}px;--dx:${drift}px;--dy:-${rise}px">${pick('~:.,')}${pick(' .:')}</text>`;
  });
  const waves: string[] = [];
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(rand() * (cols-6)), y = farBank(x) + 1 + Math.floor(rand() * (nearBank(x)-farBank(x)-3));
    // Leave gaps where foreground branches or the shoreline cut across the water.
    if (![0,1,2,3,4,5].every(n => [5,11,12].includes(tint[y][x+n]) && y < nearBank(x+n)-1)) continue;
    waves.push(`<text class="wave" x="${x*12}" y="${y*20+9}" fill="${Math.abs(x-144)<8 ? '#dce6ee' : '#93aec0'}" style="${timing(2.4+rand()*2.5)};--dx:${Math.round(16+rand()*20)}px">${pick('~_-')}${pick('~.-')}${pick(' .-')}</text>`);
  }
  // Redraw the entire silhouette, not particles over a fixed flame. Three
  // tongues share a fuel bed; their narrowing tips shear and merge as heat rises.
  const flames = Array.from({ length: 24 }, (_, frame) => {
    const t = frame * Math.PI / 12;
    const glyphs: string[] = [];
    for (let h = 0; h < 13; h++) for (let x = -7; x <= 7; x++) {
      let heat = 0, slope = 0;
      for (let k = -1; k <= 1; k++) {
        const height = 10.4 - 2.6*Math.abs(k) + 1.8*Math.sin(t*2 + k*2) + 1.2*Math.sin(t*3 + k);
        const u = h / height;
        if (u >= 1) continue;
        const bend = u*(1.9*Math.sin(t*2 - u*4 + k) + 1.3*Math.sin(t - u*2));
        const radius = (2.9 - .35*Math.abs(k)) * (1-u)**.64;
        const intensity = 1 - Math.abs(x - k*3 - bend)/radius;
        if (intensity > heat) { heat = intensity; slope = bend; }
      }
      if (heat <= 0) continue;
      const hot = heat * (1-h/15);
      glyphs.push(`<text x="${fireX*12+x*6}" y="${(fireY+1)*20-h*10}" fill="${hot>.58?'#fff0ad':hot>.25?'#ffb250':'#e87540'}">${hot>.58?'W':hot>.25?'v':slope>0?'/':'\\'}</text>`);
    }
    return `<g class="flame" style="animation-delay:-${((24-frame)%24 * .1).toFixed(1)}s">${glyphs.join('')}</g>`;
  });
  // Independent periods leave quiet stretches between crossings; silhouettes
  // pass behind the landscape instead of flying over foreground pines.
  const sky = Array.from({ length: 44 }, () => {
    const x = Math.floor(rand()*cols), y = Math.floor(rand()*15);
    if (grid[y][x] !== ' ' || Math.hypot((x-144)/6,(y-7)/4)<1) return '';
    return `<text class="star" x="${x*12}" y="${y*20+7}" fill="#c2d5ea" style="${timing(3.5+rand()*5)}">${pick('..+*')}</text>`;
  });
  const flocks = [31, 47, 71].map((period, i) => {
    const height = Math.round(65+i*58+rand()*35), reverse = i===1;
    const birds = Array.from({length: [2,1,4][i]}, (_, j) => {
      const x = j*(reverse?34:-34), y = Math.round(10*Math.sin(j*2.2));
      return `<g transform="translate(${x} ${y})"><text class="wings" style="${timing(.48+rand()*.28)}" font-size="17" fill="#aebbc4">\\_v_/</text></g>`;
    });
    const start = reverse ? cols*12+150 : -150, end = cols*12-start;
    return `<g transform="translate(0 ${height})"><g class="flock" style="--start:${start}px;--end:${end}px;--life:${period}s;--delay:-${[2,26,52][i]}s">${birds.join('')}</g></g>`;
  });
  const style = `.flow{display:none}
    @media(prefers-reduced-motion:no-preference){#motion:target .flow{display:inline}#motion:target .mist,#motion:target .still-fire{display:none}#motion:target .ripples{opacity:.68}
      .wisp,.wave{opacity:0;transform-box:fill-box;transform-origin:center;animation:rise var(--life) linear var(--delay) infinite}.wave{animation-name:crest}.flame{animation:burn 2.4s steps(1,end) infinite}}
    @media(prefers-reduced-motion:no-preference){.star{animation:twinkle var(--life) ease-in-out var(--delay) infinite}.flock{animation:cross var(--life) linear var(--delay) infinite}.wings{transform-box:fill-box;transform-origin:center 75%;animation:beat var(--life) ease-in-out var(--delay) infinite}}
    @keyframes twinkle{0%,100%{opacity:.18}48%{opacity:.9}72%{opacity:.46}}
    @keyframes cross{0%{transform:translate(var(--start),0)}12%{transform:translate(50%, -13px)}24%,100%{transform:translate(var(--end),8px)}}
    @keyframes beat{0%,100%{transform:scaleY(1)}45%{transform:scaleY(-.65)}75%{transform:scaleY(.25)}}
    @keyframes burn{0%{visibility:visible}4.16667%,100%{visibility:hidden}}
    @keyframes rise{0%{opacity:0}15%{opacity:.92}43%{transform:translate(var(--bend),calc(var(--dy)*.4)) scale(1.25);opacity:.78}100%{transform:translate(var(--dx),var(--dy)) scale(2.5);opacity:0}}
    @keyframes crest{0%{opacity:0;transform:scaleX(.25)}38%{opacity:.95}100%{opacity:0;transform:translate(var(--dx),5px) scaleX(1.65)}}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * 12} ${rows * 20}" font-family="monospace" font-size="10" xml:space="preserve"><style>${style}</style><g id="motion"><g class="flow">${sky.join('')}${flocks.join('')}</g>${lines.join('')}<g class="ripples">${reflections.flat().join('')}</g><g class="mist">${mist.join('')}</g><g class="still-fire">${stillFire.join('')}</g><g class="flow">${waves.join('')}${flames.join('')}${wisps.join('')}</g></g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
