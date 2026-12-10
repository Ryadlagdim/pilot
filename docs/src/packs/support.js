// Customer-support pack: FAQ answers (from the knowledge base), tickets, human hand-off.
import { norm } from '../core/text.js';
import { supportExamples } from './ecommerce/examples.js';
import { label as lab } from '../core/i18n.js';

export const supportPack = {
  id: 'support',
  examples: supportExamples,
  name: { en: 'Customer support', fr: 'Support client' },
  suggestions: {
    en: ['What are your opening hours?', 'How do I return an item?', 'Open a ticket: my package is damaged', 'Ticket 3', 'Talk to a human'],
    fr: ['Quels sont vos horaires ?', 'Comment retourner un article ?', 'Ouvrir un ticket : colis abîmé', 'Ticket 3', 'Parler à un humain'],
  },
  // Generic FAQ entries every business can override by adding its own `faq` in config.
  faq: [
    {
      id: 'faq.hours',
      q: { en: 'What are your opening hours? When are you open?', fr: 'Quels sont vos horaires d\'ouverture ? Quand êtes-vous ouvert ?' },
      a: { en: 'We are open {hours}.', fr: 'Nous sommes ouverts {hours}.' },
      tags: ['horaires', 'hours', 'open', 'ouvert', 'fermé', 'closed'],
    },
    {
      id: 'faq.contact',
      q: { en: 'How can I contact you? What is your phone number or email?', fr: 'Comment vous contacter ? Quel est votre téléphone ou email ?' },
      a: { en: 'Email {email} or call {phone}.', fr: 'Écrivez à {email} ou appelez le {phone}.' },
      tags: ['contact', 'phone', 'telephone', 'email', 'joindre'],
    },
    {
      id: 'faq.returns',
      q: { en: 'How do I return an item? What is the return and refund policy?', fr: 'Comment retourner un article ? Quelle est la politique de retour et de remboursement ?' },
      a: { en: 'You can return unused items within {return_days} days with the receipt. Refunds go back to the original payment method within 5 to 7 business days.', fr: 'Vous pouvez retourner un article non utilisé sous {return_days} jours avec le ticket. Le remboursement se fait sur le moyen de paiement d\'origine sous 5 à 7 jours ouvrés.' },
      tags: ['return', 'refund', 'retour', 'rembourser', 'remboursement', 'echange', 'exchange'],
    },
    {
      id: 'faq.shipping',
      q: { en: 'How long does delivery take? What are the shipping costs?', fr: 'Quels sont les délais et frais de livraison ?' },
      a: { en: 'Delivery takes {delivery_days}. Shipping is free above {free_shipping}.', fr: 'La livraison prend {delivery_days}. Livraison gratuite à partir de {free_shipping}.' },
      tags: ['delivery', 'shipping', 'livraison', 'expedition', 'delai', 'frais'],
    },
    {
      id: 'faq.payment',
      q: { en: 'Which payment methods do you accept? Can I pay cash on delivery?', fr: 'Quels moyens de paiement acceptez-vous ? Paiement à la livraison possible ?' },
      a: { en: 'We accept {payment}.', fr: 'Nous acceptons {payment}.' },
      tags: ['payment', 'pay', 'paiement', 'carte', 'card', 'cash', 'cod', 'livraison'],
    },
  ],
  intents: [
    {
      id: 'support.human',
      patterns: [[/(human|humain|agent|conseiller|advisor|real person|personne reelle|parler a quelqu|speak to (a )?(person|someone)|talk to (a )?(human|person|someone))/, 4]],
      handler: async (ctx) => {
        const t = ctx.store.insert('tickets', { subject: ctx.L('Human hand-off requested', 'Demande de conseiller humain'), status: 'open', priority: 'high', createdAt: ctx.now.toISOString(), history: ctx.session.history.slice(-5) });
        return {
          text: ctx.L(`Okay, I passed this to a person (ticket #${t.id}). They will reply during opening hours: ${ctx.assistant.fill('{hours}', ctx)}.`, `D'accord, je transmets à un conseiller (ticket n°${t.id}). Réponse pendant les horaires d'ouverture : ${ctx.assistant.fill('{hours}', ctx)}.`),
        };
      },
    },
    {
      id: 'support.new_ticket',
      patterns: [[/(open|create|new|ouvre|ouvrir|cree|creer|nouveau|submit|signaler|report)[^.]*(ticket|reclamation|complaint|issue|probleme|problem)/, 5], [/\b(ticket|reclamation)\s*:/, 4]],
      handler: async (ctx) => {
        const m = ctx.text.split(/[:\-–]/);
        const subject = (m.length > 1 ? m.slice(1).join(':') : ctx.text).trim().slice(0, 200);
        if (subject.length < 4) return { text: ctx.L('Tell me what the problem is, for example: "open a ticket: damaged package".', 'Dites-moi le problème, par exemple : « ouvrir un ticket : colis abîmé ».') };
        const t = ctx.store.insert('tickets', { subject, status: 'open', priority: /urgent|asap|vite|immediat/.test(norm(subject)) ? 'high' : 'normal', createdAt: ctx.now.toISOString() });
        ctx.session.last.ticketId = t.id;
        return { text: ctx.L(`Ticket #${t.id} created: "${subject}". We will get back to you.`, `Ticket n°${t.id} créé : « ${subject} ». Nous revenons vers vous.`) };
      },
    },
    {
      id: 'support.ticket_status',
      patterns: [[/(ticket|reclamation)\s*(n|no|number|numero)?\s*[°#:]?\s*#?\d+/, 5], [/(mes tickets|my tickets|open tickets|tickets ouverts)/, 4]],
      handler: async (ctx) => {
        const m = ctx.norm.match(/(\d+)/);
        if (!m) {
          const open = ctx.store.col('tickets').filter((t) => t.status !== 'closed').slice(-5);
          if (!open.length) return { text: ctx.L('No open tickets.', 'Aucun ticket ouvert.') };
          return { text: open.map((t) => `#${t.id} [${lab(ctx.lang, t.status)}] ${t.subject}`).join('\n') };
        }
        const t = ctx.store.get('tickets', Number(m[1]));
        if (!t) return { text: ctx.L(`No ticket #${m[1]}.`, `Pas de ticket n°${m[1]}.`) };
        return { text: ctx.L(`Ticket #${t.id} is ${lab(ctx.lang, t.status)}: "${t.subject}" (opened ${t.createdAt.slice(0, 10)}).`, `Le ticket n°${t.id} est ${lab(ctx.lang, t.status)} : « ${t.subject} » (ouvert le ${t.createdAt.slice(0, 10)}).`) };
      },
    },
    {
      id: 'support.greet',
      patterns: [[/^(bonjour|salut|hello|hi|hey|coucou|bonsoir|salam|slm|good (morning|evening))\b/, 3]],
      handler: async (ctx) => ({
        text: ctx.L(`Hello${ctx.fact('name') ? ' ' + ctx.fact('name') : ''}! I am the assistant of ${ctx.config.name}. How can I help?`, `Bonjour${ctx.fact('name') ? ' ' + ctx.fact('name') : ''} ! Je suis l'assistant de ${ctx.config.name}. Comment puis-je vous aider ?`),
        suggestions: ctx.assistant.suggestions(ctx.lang),
      }),
    },
    {
      id: 'support.thanks',
      patterns: [[/^(merci|thanks|thank you|thx|shukran|ok merci|super merci)\b/, 3]],
      handler: async (ctx) => ({ text: ctx.L('You are welcome!', 'Avec plaisir !') }),
    },
  ],
};
