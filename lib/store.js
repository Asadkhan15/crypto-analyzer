const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
export const tracks = () => rd('tracks', []);
export function saveTracks(a) { wr('tracks', a); window.dispatchEvent(new Event('tracks')); }
export function addTrack(t) {
  const a = tracks();
  a.unshift({ ...t, id: Date.now() + Math.random().toString(36).slice(2, 6), ts: Date.now(), due: Date.now() + t.min * 6e4, done: false });
  saveTracks(a);
}
// how far the price must move for the prediction to count as correct
export const thr = (m) => (m <= 60 ? 1 : m <= 240 ? 2 : m <= 1440 ? 3 : m <= 10080 ? 6 : 10);
