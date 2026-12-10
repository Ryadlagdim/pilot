// School pack: timetable, assignments, teachers, rooms. Data is plain JSON, easy to replace.
import { norm, nameMatch, tokenize, isoDate, addDays } from '../core/text.js';
import { schoolExamples } from './ecommerce/examples.js';
import { parseDate, dayName } from '../core/when.js';

const COURSES = [
  { id: 1, name: 'Object-Oriented Programming (Java)', nameFr: 'Programmation orientée objet (Java)', teacher: 'Pr. Berka', room: 'B12', dow: 1, start: '09:00', end: '11:00' },
  { id: 2, name: 'Databases', nameFr: 'Bases de données', teacher: 'Pr. Alami', room: 'A03', dow: 2, start: '10:00', end: '12:00' },
  { id: 3, name: 'Data Science with Python', nameFr: 'Science des données avec Python', teacher: 'Pr. Idrissi', room: 'Lab 2', dow: 3, start: '14:00', end: '17:00' },
  { id: 4, name: 'Web Development', nameFr: 'Développement web', teacher: 'Pr. Tazi', room: 'Lab 1', dow: 4, start: '09:00', end: '12:00' },
  { id: 5, name: 'English for Engineers', nameFr: 'Anglais pour ingénieurs', teacher: 'Ms. Carter', room: 'C21', dow: 5, start: '10:00', end: '11:30' },
];

export const schoolPack = {
  id: 'school',
  examples: schoolExamples,
  name: { en: 'School', fr: 'École' },
  suggestions: {
    en: ['What classes do I have tomorrow?', 'Who teaches databases?', 'Upcoming deadlines', 'Where is the web development class?'],
    fr: ['Quels cours ai-je demain ?', 'Qui enseigne les bases de données ?', 'Prochaines échéances', 'Où est le cours de développement web ?'],
  },
  seed(store, now) {
    store.data.courses = COURSES.map((c) => ({ ...c }));
    store.data.assignments = [
      { id: 1, courseId: 1, title: 'TP2 - Exercise 3', titleFr: 'TP2 - Exercice 3', due: isoDate(addDays(now, 3)) },
      { id: 2, courseId: 2, title: 'SQL project', titleFr: 'Projet SQL', due: isoDate(addDays(now, 8)) },
      { id: 3, courseId: 3, title: 'Notebook: data cleaning', titleFr: 'Notebook : nettoyage des données', due: isoDate(addDays(now, 5)) },
    ];
    return store;
  },
  fallback: null,
  intents: [
    {
      id: 'school.timetable',
      patterns: [[/(emploi du temps|timetable|schedule|classes? (do i have|today|tomorrow)|quels cours|cours (de|du|d.aujourd|demain)|what.?s on|planning)/, 4]],
      handler: async (ctx) => {
        const date = parseDate(ctx.text, ctx.now) || isoDate(ctx.now);
        const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
        const list = ctx.store.col('courses').filter((c) => c.dow === dow).sort((a, b) => a.start.localeCompare(b.start));
        if (!list.length) return { text: ctx.L(`No classes on ${dayName(date)} ${date}.`, `Pas de cours ${dayName(date, 'fr')} ${date}.`) };
        return { text: ctx.L(`${dayName(date)} ${date}:`, `${dayName(date, 'fr')} ${date} :`) + '\n' + list.map((c) => `${c.start}-${c.end}  ${ctx.lang === 'fr' ? c.nameFr : c.name}  (${c.room}, ${c.teacher})`).join('\n') };
      },
    },
    {
      id: 'school.deadlines',
      patterns: [[/(deadline|echeances?|due|a rendre|devoirs?|assignments?|homework|tp\b|rendu)/, 3.5]],
      handler: async (ctx) => {
        const today = isoDate(ctx.now);
        const rows = ctx.store.col('assignments').filter((a) => a.due >= today).sort((a, b) => a.due.localeCompare(b.due));
        if (!rows.length) return { text: ctx.L('No upcoming deadlines. 🎉', 'Aucune échéance à venir. 🎉') };
        return { text: rows.map((a) => `${a.due}  ${ctx.lang === 'fr' ? a.titleFr : a.title} (${ctx.lang === 'fr' ? ctx.store.get('courses', a.courseId)?.nameFr : ctx.store.get('courses', a.courseId)?.name})`).join('\n') };
      },
    },
    {
      id: 'school.course_info',
      patterns: [[/(qui (enseigne|donne)|who teaches|teacher|prof(esseur)?|ou (est|se trouve)|where is|salle|room|quand (est|a lieu)|when is)/, 3]],
      handler: async (ctx) => {
        const qt = tokenize(ctx.text);
        const best = ctx.store.col('courses').map((c) => ({ c, s: Math.max(nameMatch(qt, c.name).score, nameMatch(qt, c.nameFr).score) })).sort((a, b) => b.s - a.s)[0];
        if (!best || best.s < 0.3) return { text: ctx.L('Which course?', 'Quel cours ?') };
        const c = best.c;
        return { text: ctx.L(`${c.name}: ${c.teacher}, room ${c.room}, ${dayName(isoDate(addDays(ctx.now, (c.dow - ctx.now.getUTCDay() + 7) % 7)))} ${c.start}-${c.end}.`, `${c.nameFr} : ${c.teacher}, salle ${c.room}, ${dayName(isoDate(addDays(ctx.now, (c.dow - ctx.now.getUTCDay() + 7) % 7)), 'fr')} ${c.start}-${c.end}.`) };
      },
    },
  ],
};
