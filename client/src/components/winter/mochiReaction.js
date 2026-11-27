// Render-only poses from the original sprite atlas. Never mutate movement physics.
const sequences = {
  loading: [[0,7],[300,3],[850,0],[1600,1],[2100,7]],
  idle: [[0,7],[450,3],[1100,7]],
  intro: [[0,1],[450,7]],
  guide: [[0,1],[450,3],[950,7]],
  pet: [[0,1],[350,3],[900,7]],
  annoyed: [[0,7],[400,0],[1100,1],[1550,7]],
  success: [[0,4],[200,5],[400,6],[650,4],[850,5],[1050,6],[1300,7]],
  error: [[0,7],[350,0],[1250,1],[1750,7]],
};
const stationary = state => ['sleep','rest','wake','stretch'].includes(state);
export function createReaction() {
  let active = null;
  return {
    start(kind, now, state) {
      if (!stationary(state) || !sequences[kind]) return false;
      active = { sequence: sequences[kind], at: now };
      return true;
    },
    frame(now, state) {
      if (!active || !stationary(state)) { active = null; return null; }
      const elapsed = now - active.at, seq = active.sequence;
      if (elapsed >= seq.at(-1)[0] + 350) { active = null; return null; }
      return seq.findLast(([time]) => time <= elapsed)?.[1] ?? null;
    },
    cancel() { active = null; },
  };
}
