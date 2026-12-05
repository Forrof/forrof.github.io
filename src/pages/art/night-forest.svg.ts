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
    place(x, fireY - 5 - n, pick('~:.'), n < 9 ? 9 : 2);
    if (n % 3 !== 0) place(x + 1, fireY - 5 - n, '.', 2);
  }
  for (const [dy, row] of ['   )', '  ( )', '  )(|', ' (vV))', '(vMWVv)', '==xxx=='].entries())
    [...row].forEach((ch, dx) => { if (ch !== ' ') place(fireX - 3 + dx, fireY - 4 + dy, ch, dy === 5 ? 6 : /[MWV]/.test(ch) ? 8 : 7); });
  const palette = ['#354c48', '#466256', '#648572', '#85a38a', '#b0c9a0', '#e1e9fa', '#976443', '#ed9656', '#ffe8ac', '#a8adb8', '#393e50', '#334d69', '#789cb4', '#56463e', '#917962'];
  // Four fine marks per terrain cell: bark, grass and ripples have different
  // grain. Keep delicate sky points, smoke and the outline of the fire sparse.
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
      if (text.trim()) runs += `<tspan x="${start * 6}" fill="${palette[tint[y][start >> 1]]}">${text}</tspan>`;
      start = x;
    }
    return `<text y="${sy * 10 + 9}">${runs}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * 12} ${rows * 20}" font-family="monospace" font-size="10" xml:space="preserve">${lines.join('')}</svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
