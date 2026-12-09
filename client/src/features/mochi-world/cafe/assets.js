// Asset integration point for the final artwork.
//
// Each key is an asset key used by the server map legend ("floor", "wall",
// "table", "counter"), a companion trait value (coat-*, eyes-*) or a reward
// catalogue item id. Set `src` to an image URL (for example under
// /public/mochi-world/) to replace the temporary placeholder drawing.
// Placeholders take their colours from design tokens, never literal colours.
//
// Image requirements for final art: square, transparent PNG/WebP. Tiles are
// drawn to fill one tile; avatars and accessories are drawn centred on the
// avatar's tile, accessories layered in slot order (back, neck, head).
export const ASSETS = {
    'coat-ginger-green': { src: '/mochi-world/coat-ginger-green.png', token: '--primary' },
    'coat-ginger-blue': { src: '/mochi-world/coat-ginger-blue.png', token: '--primary' },
    'coat-ginger-hazel': { src: '/mochi-world/coat-ginger-hazel.png', token: '--primary' },
    'backpack-mini': { src: '/mochi-world/backpack-mini.png', token: '--primary' },
    'glasses-round': { src: '/mochi-world/glasses-round.png', token: '--primary' },
    'coat-grey-green': { src: '/mochi-world/coat-grey-green.png', token: '--primary' },
    'coat-grey-amber': { src: '/mochi-world/coat-grey-amber.png', token: '--primary' },
    'beanie-cozy': { src: '/mochi-world/beanie-cozy.png', token: '--primary' },
    'coat-white-amber': { src: '/mochi-world/coat-white-amber.png', token: '--primary' },
    'bow-ribbon': { src: '/mochi-world/bow-ribbon.png', token: '--primary' },
    'coat-tabby-blue': { src: '/mochi-world/coat-tabby-blue.png', token: '--primary' },
    'coat-white-hazel': { src: '/mochi-world/coat-white-hazel.png', token: '--primary' },
    'scarf-study': { src: '/mochi-world/scarf-study.png', token: '--primary' },
    'coat-grey-hazel': { src: '/mochi-world/coat-grey-hazel.png', token: '--primary' },
    'cap-graduation': { src: '/mochi-world/cap-graduation.png', token: '--primary' },
    'coat-tabby-hazel': { src: '/mochi-world/coat-tabby-hazel.png', token: '--primary' },
    'coat-calico-blue': { src: '/mochi-world/coat-calico-blue.png', token: '--primary' },
    'coat-black-hazel': { src: '/mochi-world/coat-black-hazel.png', token: '--primary' },
    'coat-black-amber': { src: '/mochi-world/coat-black-amber.png', token: '--primary' },
    'coat-tabby-green': { src: '/mochi-world/coat-tabby-green.png', token: '--primary' },
    'coat-tabby-amber': { src: '/mochi-world/coat-tabby-amber.png', token: '--primary' },
    'coat-white-blue': { src: '/mochi-world/coat-white-blue.png', token: '--primary' },
    'coat-grey-blue': { src: '/mochi-world/coat-grey-blue.png', token: '--primary' },
    'coat-calico-green': { src: '/mochi-world/coat-calico-green.png', token: '--primary' },
    'coat-black-green': { src: '/mochi-world/coat-black-green.png', token: '--primary' },
    'coat-black-blue': { src: '/mochi-world/coat-black-blue.png', token: '--primary' },
    'coat-calico-amber': { src: '/mochi-world/coat-calico-amber.png', token: '--primary' },
    'coat-white-green': { src: '/mochi-world/coat-white-green.png', token: '--primary' },
    'coat-ginger-amber': { src: '/mochi-world/coat-ginger-amber.png', token: '--primary' },
    'coat-calico-hazel': { src: '/mochi-world/coat-calico-hazel.png', token: '--primary' },

    floor: { src: '/mochi-world/floor.png', token: '--muted' },
    wall: { src: '/mochi-world/wall.png', token: '--chart-4' },
    table: { src: '/mochi-world/table.png', token: '--chart-2' },
    counter: { src: '/mochi-world/counter.png', token: '--chart-3' },
    seat: { src: '/mochi-world/seat.png', token: '--accent' },
    'coat-ginger': { src: '/mochi-world/coat-ginger.png', token: '--chart-1' },
    'coat-black': { src: '/mochi-world/coat-black.png', token: '--chart-5' },
    'coat-white': { src: '/mochi-world/coat-white.png', token: '--card' },
    'coat-grey': { src: '/mochi-world/coat-grey.png', token: '--chart-2' },
    'coat-calico': { src: '/mochi-world/coat-calico.png', token: '--chart-1' },
    'coat-tabby': { src: '/mochi-world/coat-tabby.png', token: '--chart-3' },
    // Personal room (provisional, token-coloured until room art is supplied).
    'room-floor': { src: null, token: '--muted' },
    'room-wall': { src: null, token: '--chart-4' },
    'room-door': { src: null, token: '--chart-2' },
    furniture: { src: null, token: '--chart-3' },
    'furniture-floor': { src: null, token: '--accent' },
    accessory: { src: null, token: '--primary' },
    self: { src: null, token: '--ring' },
    outline: { src: null, token: '--foreground' },
    label: { src: null, token: '--foreground' },
    // Halo behind labels so they stay legible over artwork in light and dark themes.
    labelHalo: { src: null, token: '--background' },
};

export const SLOT_ORDER = ['back', 'neck', 'head'];

const images = new Map();
const loadListeners = new Set();
// Notified whenever an image finishes loading, so the canvas can repaint.
export function onAssetLoaded(listener) {
    loadListeners.add(listener);
    return () => loadListeners.delete(listener);
}
// Lazily load configured images; returns null until an image is ready.
export function imageFor(key) {
    return imageForSrc(ASSETS[key]?.src);
}

export function imageForSrc(src) {
    if (!src) return null;
    if (!images.has(src)) {
        const image = new Image();
        image.onload = () => loadListeners.forEach(listener => listener());
        image.src = src;
        images.set(src, image);
    }
    const image = images.get(src);
    return image.complete && image.naturalWidth > 0 ? image : null;
}

// Resolve token colours from the live stylesheet (respects theme changes).
export function readTheme(element = document.documentElement) {
    const styles = getComputedStyle(element);
    const theme = {};
    for (const [key, asset] of Object.entries(ASSETS)) theme[key] = styles.getPropertyValue(asset.token).trim() || 'currentColor';
    return theme;
}
