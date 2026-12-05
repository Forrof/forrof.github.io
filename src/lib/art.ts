export const IRIS_ROWS = 25;
export const KNOT_ROWS = 24;

// Eight tapering, undulating rays around a still, engraved face.
export function irisFrame(phase = 0): string[] {
  const cells = Array.from({ length: IRIS_ROWS }, (_, y) => Array.from({ length: 57 }, (_, x) => {
    const u = (x - 28) / 27, v = (y - 12) / 12;
    const r = Math.hypot(u, v), a = Math.atan2(v, u);
    if (r < .42) return ' ';
    if (r < .49) return '@';
    const angle = a + .055 * Math.sin(r * 17 + .4 * Math.sin(phase));
    const along = Math.cos(8 * angle);
    if (r > .51 + .49 * Math.pow((1 + along) / 2, 2.8)) return ' ';
    return along > .86 ? '#' : along > .4 ? '+' : ':';
  }) as string[]);
  const face = [' ___   __ ', ' /o-   o\\ ', '     /    ', '    /_    ', '    --    ', '   `--    '];
  face.forEach((s, i) => [...s].forEach((ch, j) => { cells[9 + i][23 + j] = ch; }));
  return cells.map(row => row.join(''));
}

// The hilt and buried blade stay still; only sparks and tongues of flame move.
export function knotFrame(phase = 0, pointer = { x: 0, y: 0 }): string[] {
  const cells = Array.from({ length: KNOT_ROWS }, () => Array<string>(56).fill(' '));
  const stamp = (y: number, x: number, s: string) => [...s].forEach((c, i) => { if (c !== ' ' && x+i >= 0 && x+i < 56) cells[y][x+i] = c; });
  for (let y = 6; y < 22; y++) {
    const t = (y - 5) / 17;
    for (let x = 5; x < 51; x++) {
      const dx = x - 28 - (1-t) * pointer.x * 2;
      const curl = Math.sin(dx * .86 + y * .49 - phase * .7 + pointer.y) + .55 * Math.cos(dx * .29 - y * .7 + phase * .52);
      if (Math.abs(dx) < 1 + t * t * 20 && curl > .7 - t) cells[y][x] = t > .77 && curl > .85 ? '@' : curl > 1 ? 'S' : curl > .5 ? ')' : ':';
    }
  }
  for (let y = 1; y < 20; y++) {
    const x = 23 + Math.floor(y / 5);
    stamp(y, x, y === 1 ? '(*)' : y < 5 ? '[#]' : y === 5 ? '|=|' : '|/');
  }
  stamp(5, 18, '\\=====|=|=====/');
  stamp(21, 12, '._-=##====x####x====##=-_.');
  stamp(22, 8, '._:--===xxx==::===xxx===--:_.');
  stamp(23, 6, ' .   :..      .:    .:.     ..');
  return cells.map(row => row.join(''));
}

export function railFrame(phase = 0, offset = 0, woven = true): string {
  return Array.from({ length: 34 }, (_, row) => {
    const cells = Array<string>(15).fill(' ');
    const wave = row * 0.3 + phase * 0.7 + offset;
    const first = Math.round(7 + Math.sin(wave) * 5.5);
    const second = Math.round(7 + Math.sin(wave + Math.PI) * 5.5);
    if (row % 3 === 0) {
      for (let col = Math.min(first, second); col <= Math.max(first, second); col++) cells[col] = woven ? '·' : '─';
    }
    if (row % 7 === 0) { cells[0] = '┊'; cells[14] = '┊'; }
    cells[first] = Math.cos(wave) > 0 ? '▓' : '░';
    cells[second] = Math.cos(wave) > 0 ? '░' : '▓';
    if (Math.abs(first - second) < 2) cells[7] = '╳';
    if (!woven && row % 5 === 0) cells[7] = '◇';
    return cells.join('');
  }).join('\n');
}
