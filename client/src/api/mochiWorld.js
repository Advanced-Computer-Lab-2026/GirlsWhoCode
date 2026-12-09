import http from './http.js';

// Mochi's World Phase 1 API. Uses the shared Axios instance, so session
// cookies and CSRF tokens are handled exactly as everywhere else.
const base = '/mochi-world';
const data = response => response.data.data;
const objectId = value => {
    if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new Error('Invalid identifier.');
    return value;
};

export const newRequestId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`)
    .replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

export const mochiWorldApi = {
    courses: () => http.get(`${base}/courses`).then(data),

    goals: () => http.get(`${base}/goals`).then(data),
    createGoal: goal => http.post(`${base}/goals`, goal).then(data),
    updateGoal: (id, patch) => http.patch(`${base}/goals/${objectId(id)}`, patch).then(data),
    deleteGoal: id => http.delete(`${base}/goals/${objectId(id)}`).then(data),

    activeSession: () => http.get(`${base}/sessions/active`).then(data),
    startSession: input => http.post(`${base}/sessions`, input).then(data),
    sessionAction: (id, action, body) => http.post(`${base}/sessions/${objectId(id)}/${action}`, body).then(data),
    history: cursor => http.get(`${base}/sessions/history`, { params: cursor ? { cursor } : {} }).then(data),

    stats: () => http.get(`${base}/stats`).then(data),

    preferences: () => http.get(`${base}/preferences`).then(data),
    savePreferences: prefs => http.put(`${base}/preferences`, prefs).then(data),

    suggestions: () => http.get(`${base}/suggestions`).then(data),
    plan: () => http.get(`${base}/plan`).then(data),
    acceptPlan: item => http.post(`${base}/plan`, item).then(data),
    dismissSuggestion: item => http.post(`${base}/plan/dismissals`, item).then(data),
    removePlan: id => http.delete(`${base}/plan/${objectId(id)}`).then(data),

    // Phase 2
    companion: () => http.get(`${base}/companion`).then(data),
    companionOptions: () => http.get(`${base}/companion/options`).then(data),
    updateCompanion: patch => http.patch(`${base}/companion`, patch).then(data),
    feedCompanion: body => http.post(`${base}/companion/feed`, body).then(data),
    claimRewards: () => http.post(`${base}/companion/rewards/claim`, {}).then(data),
    blocks: () => http.get(`${base}/safety/blocks`).then(data),
    unblock: id => http.delete(`${base}/safety/blocks/${objectId(id)}`).then(data),
    cafeMap: () => http.get(`${base}/cafe/map`).then(data),
    // Personal room
    room: () => http.get(`${base}/room`).then(data),
    placeFurniture: body => http.post(`${base}/room/items`, body).then(data),
    moveFurniture: (placementId, body) => http.patch(`${base}/room/items/${encodeURIComponent(placementId)}`, body).then(data),
    removeFurniture: (placementId, expectedVersion) => http.delete(`${base}/room/items/${encodeURIComponent(placementId)}`, { params: { expectedVersion } }).then(data),
    // Phase 3
    voiceStatus: () => http.get(`${base}/voice/status`).then(data),
    library: () => http.get(`${base}/library`).then(data),
    material: id => http.get(`${base}/library/${objectId(id)}`).then(data),
    createMaterial: body => http.post(`${base}/library`, body).then(data),
    renameMaterial: (id, title) => http.patch(`${base}/library/${objectId(id)}`, { title }).then(data),
    deleteMaterial: id => http.delete(`${base}/library/${objectId(id)}`).then(data),
    // AI generation can take a while; allow up to two minutes.
    generateMaterial: (id, kind) => http.post(`${base}/library/${objectId(id)}/generate`, { kind }, { timeout: 120_000 }).then(data),
};

// Socket endpoint on the same origin as the REST API (works with the Vite
// proxy in development and an absolute VITE_API_URL in other deployments).
export function cafeSocketTarget() {
    const apiBase = http.defaults.baseURL ?? '/api';
    const origin = /^https?:\/\//.test(apiBase) ? new URL(apiBase).origin : window.location.origin;
    return { origin, path: '/api/mochi-world/socket' };
}

export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
    return error?.response?.data?.error?.message ?? fallback;
}

export const minutesToClock = minute => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const clockToMinutes = value => {
    const match = /^(\d{2}):(\d{2})$/.exec(value ?? '');
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
export const formatMinutes = minutes => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`);
