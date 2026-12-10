// Tiny RGBA pixel-buffer helpers for the Mochi's World art build (no dependencies).
const hex = value => {
    const v = value.replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), v.length > 6 ? parseInt(v.slice(6, 8), 16) : 255];
};
const key = (data, i) => [data[i], data[i + 1], data[i + 2]].map(n => n.toString(16).padStart(2, '0')).join('');

class Pixels {
    constructor(width, height, data = null) {
        this.width = width;
        this.height = height;
        this.data = data ?? Buffer.alloc(width * height * 4);
    }
    index(x, y) { return (y * this.width + x) * 4; }
    inside(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
    alpha(x, y) { return this.inside(x, y) ? this.data[this.index(x, y) + 3] : 0; }
    colour(x, y) { return this.alpha(x, y) ? key(this.data, this.index(x, y)) : null; }
    set(x, y, colour) {
        if (!this.inside(x, y) || !colour) return;
        const [r, g, b, a] = Array.isArray(colour) ? colour : hex(colour);
        const i = this.index(x, y);
        this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = a;
    }
    clear(x, y) { if (this.inside(x, y)) this.data.fill(0, this.index(x, y), this.index(x, y) + 4); }
    rect(x, y, w, h, colour) { for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) this.set(i, j, colour); }
    // Draw a string map: one character per pixel, '.' or ' ' transparent.
    map(x, y, rows, palette, { mirror = false } = {}) {
        rows.forEach((row, j) => [...row].forEach((ch, i) => {
            if (ch === '.' || ch === ' ') return;
            this.set(mirror ? x + row.length - 1 - i : x + i, y + j, palette[ch]);
        }));
    }
    // Copy a region of another buffer (optionally mirrored) to (dx, dy).
    blit(src, sx, sy, w, h, dx, dy, { mirror = false } = {}) {
        for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
            const a = src.alpha(sx + i, sy + j);
            if (!a) continue;
            const s = src.index(sx + i, sy + j);
            this.set(mirror ? dx + w - 1 - i : dx + i, dy + j, [src.data[s], src.data[s + 1], src.data[s + 2], a]);
        }
    }
    bbox(x0 = 0, y0 = 0, w = this.width, h = this.height) {
        let left = Infinity, top = Infinity, right = -1, bottom = -1;
        for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) {
            if (!this.alpha(x, y)) continue;
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        return right < 0 ? null : { left, top, right, bottom };
    }
    // Draw a 1px outline around every opaque pixel cluster (used for our own props).
    outline(colour) {
        const copy = new Pixels(this.width, this.height, Buffer.from(this.data));
        for (let y = 0; y < this.height; y += 1) for (let x = 0; x < this.width; x += 1) {
            if (copy.alpha(x, y)) continue;
            if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => copy.alpha(x + dx, y + dy))) this.set(x, y, colour);
        }
    }
}

module.exports = { Pixels, hex };
