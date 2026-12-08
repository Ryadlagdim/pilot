// Parse "tomorrow at 10", "demain 14h30", "lundi", "12/12", "in 3 days" into {date, time}.
import { norm, addDays, isoDate, pad } from './text.js';

const DAYS = {
  sunday: 0, dimanche: 0, monday: 1, lundi: 1, tuesday: 2, mardi: 2, wednesday: 3, mercredi: 3,
  thursday: 4, jeudi: 4, friday: 5, vendredi: 5, saturday: 6, samedi: 6,
};

export function parseDate(text, now = new Date()) {
  const t = norm(text);
  if (/apres.?demain|day after tomorrow/.test(t)) return isoDate(addDays(now, 2));
  if (/\bdemain\b|tomorrow/.test(t)) return isoDate(addDays(now, 1));
  if (/aujourd|today|ce jour/.test(t)) return isoDate(now);
  let m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return m[0];
  m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : now.getUTCFullYear();
    return `${y}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  }
  m = t.match(/(?:dans|in)\s+(\d+)\s*(jours?|days?)/);
  if (m) return isoDate(addDays(now, Number(m[1])));
  for (const [name, dow] of Object.entries(DAYS)) {
    if (new RegExp(`\\b${name}\\b`).test(t)) {
      let diff = (dow - now.getUTCDay() + 7) % 7;
      if (diff === 0) diff = 7;
      if (/next|prochain/.test(t) && diff < 7) diff += 0;
      return isoDate(addDays(now, diff));
    }
  }
  return null;
}

export function parseTime(text) {
  const t = norm(text);
  let m = t.match(/\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
  if (m) {
    let h = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    if (h <= 23 && min <= 59) return `${pad(h)}:${pad(min)}`;
  }
  m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (m) {
    let h = Number(m[1]) % 12;
    if (m[3] === 'pm') h += 12;
    return `${pad(h)}:${pad(Number(m[2] || 0))}`;
  }
  return null;
}

export const dayName = (iso, lang = 'en') => {
  const d = new Date(`${iso}T12:00:00Z`);
  const en = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const fr = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  return (lang === 'fr' ? fr : en)[d.getUTCDay()];
};
