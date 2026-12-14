import type { Bubble } from './mind-games';

// Keep arrival order. Fit shelves of circles, then center each shelf.
// A common radius multiplier preserves exact frequency ratios on a page.
export function pack(items: Bubble[], width = 960, height = 500) {
  function shelves(scale: number) {
    const rows: { width: number; height: number; items: { bubble: Bubble; r: number }[] }[] = [];
    for (const bubble of items) {
      const r = Math.sqrt(bubble.count || 1) * scale;
      if (2 * r > width) return null;
      let row = rows.at(-1);
      if (!row || row.width + 12 + 2 * r > width) {
        row = { width: 0, height: 0, items: [] };
        rows.push(row);
      }
      row.width += 2 * r + (row.items.length ? 12 : 0);
      row.height = Math.max(row.height, 2 * r);
      row.items.push({ bubble, r });
    }
    const used = rows.reduce((n, row) => n + row.height + 12, 0) - 12;
    if (used > height) return null;
    let y = (height - used) / 2;
    return rows.flatMap((row) => {
      let x = (width - row.width) / 2;
      const cy = y + row.height / 2;
      y += row.height + 12;
      return row.items.map(({ bubble, r }) => {
        const cx = x + r;
        x += 2 * r + 12;
        return { ...bubble, x: cx, y: cy, r };
      });
    });
  }
  let low = 0,
    high = Math.min(width, height) / 2;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (shelves(mid)) low = mid;
    else high = mid;
  }
  return shelves(low)!;
}
