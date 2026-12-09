// Ready-made businesses. A preset = config + packs + demo data.
import { Assistant } from './core/engine.js';
import { Store } from './core/store.js';
import { ecommercePack } from './packs/ecommerce/index.js';
import { supportPack } from './packs/support.js';
import { makeAppointmentsPack } from './packs/appointments.js';
import { schoolPack } from './packs/school.js';

export const PACKS = { ecommerce: ecommercePack, support: supportPack, school: schoolPack };

const baseVars = {
  hours: { en: 'Monday to Saturday, 9:00 to 18:00', fr: 'du lundi au samedi, de 9h à 18h' },
  email: 'contact@example.com',
  phone: '+212 5 00 00 00 00',
  return_days: 14,
  delivery_days: { en: '2 to 4 business days in Morocco', fr: '2 à 4 jours ouvrés au Maroc' },
  free_shipping: '300 MAD',
  payment: { en: 'credit cards and cash on delivery', fr: 'cartes bancaires et paiement à la livraison' },
};

export const PRESETS = {
  shop: {
    label: { en: 'Online shop (stock + orders + support)', fr: 'Boutique en ligne (stock + commandes + support)' },
    config: { name: 'Atlas Shop', currency: 'MAD', vars: baseVars },
    packs: () => [ecommercePack, supportPack],
  },
  clinic: {
    label: { en: 'Clinic (appointments + FAQ)', fr: 'Cabinet médical (rendez-vous + FAQ)' },
    config: {
      name: 'Cabinet Dr Alaoui',
      vars: { ...baseVars, hours: { en: 'Monday to Friday, 9:00 to 17:00', fr: 'du lundi au vendredi, de 9h à 17h' } },
      faq: [
        { id: 'clinic.insurance', q: { en: 'Do you accept health insurance? CNSS CNOPS', fr: 'Acceptez-vous les assurances ? CNSS CNOPS' }, a: { en: 'Yes, we accept CNSS, CNOPS and most private insurers. Bring your card.', fr: 'Oui, nous acceptons la CNSS, la CNOPS et la plupart des assurances privées. Apportez votre carte.' }, tags: ['assurance', 'insurance', 'mutuelle'] },
        { id: 'clinic.price', q: { en: 'How much is a consultation?', fr: 'Combien coûte une consultation ?' }, a: { en: 'A standard consultation is 300 MAD.', fr: 'Une consultation standard coûte 300 MAD.' }, tags: ['tarif', 'prix', 'price', 'consultation'] },
        { id: 'clinic.docs', q: { en: 'What should I bring to my appointment?', fr: 'Que dois-je apporter à mon rendez-vous ?' }, a: { en: 'Your ID, insurance card and previous test results.', fr: 'Votre pièce d\'identité, votre carte d\'assurance et vos analyses précédentes.' }, tags: ['apporter', 'bring', 'documents'] },
      ],
    },
    packs: () => [makeAppointmentsPack({ open: 9, close: 17, slotMinutes: 30, closedDays: [0, 6], service: { en: 'consultation', fr: 'consultation' } }), supportPack],
  },
  school: {
    label: { en: 'School (timetable + deadlines + FAQ)', fr: 'École (emploi du temps + échéances + FAQ)' },
    config: {
      name: 'École Supérieure',
      vars: baseVars,
      faq: [
        { id: 'school.exam', q: { en: 'When are the exams?', fr: 'Quand sont les examens ?' }, a: { en: 'Final exams start on January 12. The detailed calendar is on the student portal.', fr: 'Les examens finaux commencent le 12 janvier. Le calendrier détaillé est sur le portail étudiant.' }, tags: ['examens', 'exams', 'controle'] },
        { id: 'school.absence', q: { en: 'What if I miss a class? absence justification', fr: 'Que faire si je manque un cours ? justificatif d\'absence' }, a: { en: 'Send a justification to the administration within 3 days.', fr: 'Envoyez un justificatif à l\'administration sous 3 jours.' }, tags: ['absence', 'justificatif', 'miss'] },
      ],
    },
    packs: () => [schoolPack, supportPack],
  },
  support: {
    label: { en: 'Support desk (FAQ + tickets)', fr: 'Support client (FAQ + tickets)' },
    config: { name: 'Acme Support', vars: baseVars },
    packs: () => [supportPack],
  },
};

/** Build an assistant from a preset name or a custom {config, packs}. */
export function createAssistant(presetOrConfig = 'shop', { now = new Date(), clock, llm = null, data = null, onChange = null, memory = null, ai = null } = {}) {
  const preset = typeof presetOrConfig === 'string' ? PRESETS[presetOrConfig] : presetOrConfig;
  if (!preset) throw new Error(`Unknown preset ${presetOrConfig}`);
  const packs = typeof preset.packs === 'function' ? preset.packs() : preset.packs;
  const store = new Store(data || {}, onChange);
  if (!data) for (const p of packs) if (p.seed) p.seed(store, now);
  const a = new Assistant({ config: preset.config, packs, store, clock: clock || (() => new Date()), llm, memory, ai });
  return a;
}
