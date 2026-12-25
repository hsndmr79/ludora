// Haftalik ozet: haftanin ilk isteginde, biten haftada oynayan herkese mesaj kutusu ozeti gider.
// @ts-nocheck
import { lastWeek } from '../_shared/games.js';
import { admin } from './lib.ts';
import { notify } from './push.ts';

export async function sendWeeklyIfNeeded() {
  const w = lastWeek(Date.now());
  const { data, error } = await admin.rpc('weekly_summary', { p_week: w.week, p_current: w.current, p_from: w.from, p_to: w.to });
  if (error) throw error;
  if (!data?.length) return;
  const best = new Map(data.map((r) => [r.user_id, r.best]));
  // Bildirimi acik olanlara telefon bildirimi de gider
  const { data: subs } = await admin.from('push_subscriptions').select('user_id');
  for (const id of new Set((subs ?? []).map((s) => s.user_id))) if (best.has(id)) notify(id, 'weekly', { game: best.get(id) }, {});
}
