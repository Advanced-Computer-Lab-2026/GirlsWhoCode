import sharp from 'sharp';

export const picturePresets = ['winter-cat', 'campus', 'evergreen'];
export const maxPictureBytes = 5 * 1024 * 1024;
const imageFormats = new Map([
    ['image/jpeg', 'jpeg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
]);

export const pictureMimeTypes = [...imageFormats.keys()];

export function readPictureCrop(query) {
    const entries = [
        ['zoom', 1, 1, 3],
        ['horizontal', 0, -100, 100],
        ['vertical', 0, -100, 100],
    ];
    const crop = {};
    for (const [key, fallback, min, max] of entries) {
        const raw = query[key];
        if (raw !== undefined && (typeof raw !== 'string' || raw.trim() === '')) return null;
        const value = raw === undefined ? fallback : Number(raw);
        if (!Number.isFinite(value) || value < min || value > max) return null;
        crop[key] = value;
    }
    return crop;
}

export async function normalizeProfilePhoto(bytes, mimeType, crop = readPictureCrop({})) {
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > maxPictureBytes) return null;
    const expectedFormat = imageFormats.get(mimeType);
    if (!expectedFormat) return null;

    try {
        const image = sharp(bytes, { limitInputPixels: 20_000_000, failOn: 'warning' });
        const { format, pages, autoOrient } = await image.metadata();
        if (format !== expectedFormat || (pages ?? 1) > 1) return null;
        const { width, height } = autoOrient;
        const size = Math.max(1, Math.floor(Math.min(width, height) / crop.zoom));
        const left = Math.round((width - size) * (crop.horizontal + 100) / 200);
        const top = Math.round((height - size) * (crop.vertical + 100) / 200);
        const thumbnail = await image.autoOrient().extract({ left, top, width: size, height: size })
            .resize(384, 384).webp({ quality: 85 }).toBuffer();
        return `data:image/webp;base64,${thumbnail.toString('base64')}`;
    } catch {
        return null;
    }
}
