// Appointments pack: availability, booking, cancelling. Works for clinics, salons, garages, tutors...
import { norm, isoDate, addDays, rng } from '../core/text.js';
import { appointmentExamples } from './ecommerce/examples.js';
import { parseDate, parseTime, dayName } from '../core/when.js';

function slotsFor(store, date, cfg) {
  const open = cfg.open ?? 9, close = cfg.close ?? 17, step = cfg.slotMinutes ?? 30;
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  if ((cfg.closedDays ?? [0]).includes(dow)) return [];
  const taken = new Set(store.col('appointments').filter((a) => a.date === date && a.status === 'booked').map((a) => a.time));
  const out = [];
  for (let m = open * 60; m + step <= close * 60; m += step) {
    const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    if (!taken.has(t) && !(date === (cfg._today || '') && t < (cfg._nowTime || '00:00'))) out.push(t);
  }
  return out;
}

export function makeAppointmentsPack(cfg = {}) {
  const c = { open: 9, close: 17, slotMinutes: 30, closedDays: [0], service: { en: 'appointment', fr: 'rendez-vous' }, ...cfg };
  const withNow = (ctx) => ({ ...c, _today: isoDate(ctx.now), _nowTime: `${String(ctx.now.getUTCHours()).padStart(2, '0')}:${String(ctx.now.getUTCMinutes()).padStart(2, '0')}` });
  return {
    id: 'appointments',
    examples: appointmentExamples,
    name: { en: 'Appointments', fr: 'Rendez-vous' },
    suggestions: {
      en: ['Which slots are free tomorrow?', 'Book tomorrow at 10:00 for Sara', 'My appointments', 'Cancel appointment 2'],
      fr: ['Quels créneaux sont libres demain ?', 'Réserver demain à 10h pour Sara', 'Mes rendez-vous', 'Annuler le rendez-vous 2'],
    },
    seed(store, now, seed = 7) {
      const r = rng(seed);
      store.data.appointments = [];
      const names = ['Amine', 'Salma', 'Youssef', 'Imane', 'Reda'];
      for (let d = 1; d <= 5; d++) {
        const date = isoDate(addDays(now, d));
        for (const t of slotsFor(store, date, c)) if (r() < 0.35) store.insert('appointments', { date, time: t, name: names[Math.floor(r() * names.length)], status: 'booked' });
      }
      return store;
    },
    intents: [
      {
        id: 'appt.availability',
        patterns: [[/(slots?|creneaux?|disponibilites?|available|libres?|free|availability|horaires? disponibles?|when can)/, 3], [/(rendez.?vous|appointment).*(libre|free|available|dispo)/, 2]],
        handler: async (ctx) => {
          const date = parseDate(ctx.text, ctx.now) || isoDate(ctx.now);
          const slots = slotsFor(ctx.store, date, withNow(ctx));
          const label = `${dayName(date, ctx.lang)} ${date}`;
          if (!slots.length) return { text: ctx.L(`Nothing available on ${label}. Try another day.`, `Rien de disponible ${label}. Essayez un autre jour.`) };
          return { text: ctx.L(`Free slots on ${label}:\n${slots.join(', ')}`, `Créneaux libres ${label} :\n${slots.join(', ')}`), data: { date, slots } };
        },
      },
      {
        id: 'appt.book',
        patterns: [[/(book|reserve|reserver|prendre|prends|fixer|schedule|planifier|je veux un|i want an?|i.d like an?)[^.]*(rendez.?vous|appointment|slot|creneau|rdv)?/, 3], [/\b(rdv|rendez.?vous|appointment)\b/, 1.5], [/\b\d{1,2}\s*(h|:)\d{0,2}\b|\b\d{1,2}\s*(am|pm)\b/, 1]],
        handler: async (ctx) => {
          if (/(cancel|annul|my appointments|mes rendez)/.test(ctx.norm)) return null;
          const date = parseDate(ctx.text, ctx.now);
          const time = parseTime(ctx.text);
          if (!date || !time) return { text: ctx.L('For which day and time? For example: "tomorrow at 10:00".', 'Quel jour et quelle heure ? Par exemple : « demain à 10h ».') };
          const nm = ctx.text.match(/(?:for|pour|name is|je m'appelle|au nom de)\s+([A-Za-zÀ-ÿ'-]{2,}(?:\s+[A-Za-zÀ-ÿ'-]{2,})?)/i);
          const name = nm ? nm[1] : ctx.session.last.name || 'Guest';
          const free = slotsFor(ctx.store, date, withNow(ctx));
          if (!free.includes(time)) {
            const near = free.slice().sort((a, b) => Math.abs(toMin(a) - toMin(time)) - Math.abs(toMin(b) - toMin(time))).slice(0, 3);
            return { text: near.length ? ctx.L(`${time} on ${date} is not available. Closest free slots: ${near.join(', ')}.`, `${time} le ${date} n'est pas disponible. Créneaux proches : ${near.join(', ')}.`) : ctx.L(`No availability on ${date}.`, `Aucune disponibilité le ${date}.`), suggestions: near.map((t) => `${ctx.L('Book', 'Réserver')} ${date} ${t} ${ctx.L('for', 'pour')} ${name}`) };
          }
          ctx.session.last.name = name;
          return {
            confirm: {
              summary: ctx.L(`Book ${ctx.pick(c.service)} on ${dayName(date)} ${date} at ${time} for ${name}.`, `Réserver un ${ctx.pick(c.service)} le ${dayName(date, 'fr')} ${date} à ${time} pour ${name}.`),
              run: async (cc) => {
                if (!slotsFor(cc.store, date, withNow(cc)).includes(time)) return { text: cc.L('Sorry, that slot was just taken.', 'Désolé, ce créneau vient d\'être pris.') };
                const a = cc.store.insert('appointments', { date, time, name, status: 'booked' });
                return { text: cc.L(`Booked! Appointment #${a.id}: ${date} at ${time} for ${name}.`, `Réservé ! Rendez-vous n°${a.id} : le ${date} à ${time} pour ${name}.`) };
              },
            },
          };
        },
      },
      {
        id: 'appt.mine',
        patterns: [[/(my appointments|mes rendez.?vous|mes rdv|upcoming appointments|prochains rendez)/, 4]],
        handler: async (ctx) => {
          const today = isoDate(ctx.now);
          const rows = ctx.store.col('appointments').filter((a) => a.status === 'booked' && a.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
          const nm = ctx.session.last.name;
          const mine = nm ? rows.filter((a) => a.name === nm) : rows;
          const show = (mine.length ? mine : rows).slice(0, 8);
          if (!show.length) return { text: ctx.L('No upcoming appointments.', 'Aucun rendez-vous à venir.') };
          return { text: show.map((a) => `#${a.id} ${a.date} ${a.time} - ${a.name}`).join('\n') };
        },
      },
      {
        id: 'appt.cancel',
        patterns: [[/(cancel|annul)[^.]*(appointment|rendez.?vous|rdv)/, 5]],
        handler: async (ctx) => {
          const m = ctx.norm.match(/(\d+)/);
          const a = m && ctx.store.get('appointments', Number(m[1]));
          if (!a || a.status !== 'booked') return { text: ctx.L('Which appointment? Give me its number (see "my appointments").', 'Quel rendez-vous ? Donnez-moi son numéro (voir « mes rendez-vous »).') };
          return {
            confirm: {
              summary: ctx.L(`Cancel appointment #${a.id} (${a.date} ${a.time}, ${a.name})?`, `Annuler le rendez-vous n°${a.id} (${a.date} ${a.time}, ${a.name}) ?`),
              run: async (cc) => { cc.store.update('appointments', a.id, { status: 'cancelled' }); return { text: cc.L('Cancelled.', 'Annulé.') }; },
            },
          };
        },
      },
    ],
  };
}

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
