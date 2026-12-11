// Integer pixel primitives (hard-edged, zero anti-aliasing blur)
export function pRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function pLine(ctx, x0, y0, x1, y1, color, thick = 1) {
  ctx.fillStyle = color;
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  const off = Math.floor(thick / 2);
  while (true) {
    ctx.fillRect(x0 - off, y0 - off, thick, thick);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

// Share the exact pixel spans between the table fill and its shadow mask.
export function quadRows(tl, tr, br, bl) {
  const rows = [];
  const yStart = Math.round(Math.min(tl.y, tr.y));
  const yEnd = Math.round(Math.max(bl.y, br.y));
  const span = Math.max(1, yEnd - yStart);
  for (let y = yStart; y <= yEnd; y++) {
    const t = (y - yStart) / span;
    const lx = Math.round(tl.x + (bl.x - tl.x) * t);
    const rx = Math.round(tr.x + (br.x - tr.x) * t);
    rows[y] = { left: lx, right: rx };
  }
  return rows;
}

export function pQuad(ctx, rows, color) {
  ctx.fillStyle = color;
  rows.forEach(({ left, right }, y) => ctx.fillRect(left, y, right - left + 1, 1));
}

export function pEllipse(ctx, cx, cy, rx, ry, color, clipRows) {
  ctx.fillStyle = color;
  cx = Math.round(cx); cy = Math.round(cy);
  rx = Math.max(1, Math.round(rx)); ry = Math.max(1, Math.round(ry));
  for (let dy = -ry; dy <= ry; dy++) {
    const y = cy + dy;
    const clip = clipRows?.[y];
    if (clipRows && !clip) continue;
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.25))));
    const left = clip ? Math.max(cx - half, clip.left) : cx - half;
    const right = clip ? Math.min(cx + half, clip.right) : cx + half;
    if (right >= left) ctx.fillRect(left, y, right - left + 1, 1);
  }
}

export function pEllipseRing(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  cx = Math.round(cx); cy = Math.round(cy);
  rx = Math.max(1, Math.round(rx)); ry = Math.max(1, Math.round(ry));
  const steps = Math.max(16, (rx + ry) * 4);
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}

// Crisp 3x5 pixel bitmap font
const PIXEL_FONT = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 7, 1, 7],
  '4': [5, 5, 7, 1, 1], '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 2, 2, 2],
  '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7],
  'A': [2, 5, 7, 5, 5], 'B': [6, 5, 6, 5, 6], 'C': [7, 4, 4, 4, 7], 'D': [6, 5, 5, 5, 6],
  'E': [7, 4, 6, 4, 7], 'F': [7, 4, 6, 4, 4], 'G': [7, 4, 5, 5, 7], 'H': [5, 5, 7, 5, 5],
  'I': [7, 2, 2, 2, 7], 'J': [1, 1, 1, 5, 7], 'K': [5, 5, 6, 5, 5], 'L': [4, 4, 4, 4, 7],
  'M': [5, 7, 7, 5, 5], 'N': [5, 7, 7, 7, 5], 'O': [7, 5, 5, 5, 7], 'P': [7, 5, 7, 4, 4],
  'Q': [7, 5, 5, 7, 1], 'R': [6, 5, 6, 5, 5], 'S': [7, 4, 7, 1, 7], 'T': [7, 2, 2, 2, 2],
  'U': [5, 5, 5, 5, 7], 'V': [5, 5, 5, 5, 2], 'W': [5, 5, 7, 7, 5], 'X': [5, 5, 2, 5, 5],
  'Y': [5, 5, 2, 2, 2], 'Z': [7, 1, 2, 4, 7],
  '!': [2, 2, 2, 0, 2], '+': [0, 2, 7, 2, 0], '-': [0, 0, 7, 0, 0], ':': [0, 2, 0, 2, 0],
  ' ': [0, 0, 0, 0, 0],
};

export function pText(ctx, text, cx, y, color, shadow = null) {
  const str = String(text).toUpperCase();
  const totalW = str.length * 4 - 1;
  let x = Math.round(cx - totalW / 2);
  y = Math.round(y);
  for (let i = 0; i < str.length; i++) {
    const rows = PIXEL_FONT[str[i]] || PIXEL_FONT[' '];
    for (let r = 0; r < 5; r++) {
      const bits = rows[r];
      for (let c = 0; c < 3; c++) {
        if ((bits >> (2 - c)) & 1) {
          if (shadow) {
            ctx.fillStyle = shadow;
            ctx.fillRect(x + c, y + r + 1, 1, 1);
          }
          ctx.fillStyle = color;
          ctx.fillRect(x + c, y + r, 1, 1);
        }
      }
    }
    x += 4;
  }
}
