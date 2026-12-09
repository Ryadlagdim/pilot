// Teach mode, corrections, facts and forgetting. Pure text commands, FR + EN, no model needed.
import { norm } from './text.js';

const unq = (s) =>
  String(s ?? '')
    .trim()
    .replace(/^["'«“”‘]+|["'»“”’]+$/g, '')
    .trim();
const cap = (s) => unq(s).replace(/[.!]+$/, '').slice(0, 60);

const RX = {
  teachAnswerEn: /^(?:when|if)\s+(?:i|someone|a user|the user|people|they|a customer)\s+(?:say|says|type|types|ask|asks|write|writes)\s+(.+?)[,;:]?\s+(?:then\s+)?(?:you\s+)?(?:should\s+)?(?:answer|reply|respond|say)(?:\s+with|\s+by)?[:,]?\s+(.+)$/is,
  teachAnswerFr: /^(?:quand|si|lorsque)\s+(?:je|on|quelqu'un|un client|l'utilisateur)\s+(?:dis|dit|demande|tape|[ée]cris|[ée]crit)\s+(.+?)[,;:]?\s+(?:alors\s+)?(?:tu\s+)?(?:dois\s+)?(?:r[ée]ponds?|r[ée]pondras|r[ée]pondre|dis|diras)(?:\s+que|\s+par|\s+avec)?[:,]?\s+(.+)$/is,
  teachDoEn: /^(?:when|if)\s+i\s+(?:say|type|ask)\s+(.+?)[,;:]?\s+(?:then\s+)?(?:(?:you\s+)?(?:should\s+)?(?:do|run|treat (?:it )?as|understand)|i mean|it means|that means)[:,]?\s+(.+)$/is,
  teachDoFr: /^(?:quand|si|lorsque)\s+je\s+(?:dis|tape|demande)\s+(.+?)[,;:]?\s+(?:alors\s+)?(?:(?:tu\s+)?(?:dois\s+)?(?:fais|faire|ex[ée]cute|comprends?)|je veux dire|[çc]a veut dire|c'est comme|[çc]a signifie)[:,]?\s+(.+)$/is,
  teachPrefix: /^(?:teach|learn|apprends|apprendre|retiens)(?:\s+(?:you|toi))?\s*:\s*(.+?)\s*(?:=>|->|→|=)\s*(.+)$/is,
  means: /^["'«“](.+?)["'»”]\s+(?:means|=|veut dire|signifie)\s+["'«“]?(.+?)["'»”]?$/is,
  fixAnswerEn: /^(?:no|nope|wrong|that'?s wrong|that is wrong|incorrect|not right|that'?s not right|bad answer)[,.!:;\s-]*(?:it|you|the answer|you should|that)?\s*(?:should|must|ought to|is)\s+(?:be|say|answer|reply|respond)\s*(?:with|:)?\s*(.+)$/is,
  fixAnswerEn2: /^(?:no|nope|wrong|that'?s wrong|incorrect|bad answer)[,.!:;\s-]+(?:the answer is|the right answer is|say|answer|reply)[:\s]+(.+)$/is,
  fixAnswerFr: /^(?:non|faux|c'est faux|ce n'est pas [çc]a|c'est pas [çc]a|mauvaise r[ée]ponse|erreur)[,.!:;\s-]*(?:il faut|tu dois|[çc]a devrait [êe]tre|[çc]a doit [êe]tre|la r[ée]ponse (?:est|devrait [êe]tre|c'est)|r[ée]ponds|dis)\s*(?:que|:)?\s*(.+)$/is,
  meantEn: /^(?:no|nope|wrong|that'?s wrong|incorrect)[,.!:;\s-]*(?:i\s+(?:meant|mean|was asking (?:about|for)|wanted|am asking (?:about|for))|what i meant (?:was|is)|i was talking about)\s+(.+)$/is,
  meantFr: /^(?:non|faux|c'est faux|pas [çc]a)[,.!:;\s-]*(?:je voulais dire|je veux dire|je voulais|je parlais de|je demandais|je cherchais)\s+(.+)$/is,
  badOnly: /^(?:that'?s wrong|that is wrong|wrong|bad answer|not what i asked|that'?s not what i (?:asked|meant)|incorrect|c'est faux|mauvaise r[ée]ponse|pas ce que je demandais|ce n'est pas ce que je demandais|[çc]a ne r[ée]pond pas)[.!\s]*$/i,
  goodOnly: /^(?:good (?:answer|bot|job)|that'?s (?:right|correct)|correct|exactly|well done|bonne r[ée]ponse|c'est (?:bon|correct|exact)|exactement|bien jou[ée])[.!\s]*$/i,
  forgetAll: /^(?:forget everything|forget all|reset (?:your )?memory|wipe (?:your )?memory|oublie tout|efface (?:ta )?m[ée]moire)[.!\s]*$/i,
  forgetMy: /^(?:forget|oublie)\s+(?:my|mon|ma)\s+(.+?)[.!\s]*$/i,
  forget: /^(?:forget|unlearn|oublie|supprime)\s+(?:about\s+|what i taught (?:you )?about\s+|ce que je t'ai appris sur\s+)?(.+?)[.!\s]*$/i,
  name: /^(?:my name is|my name's|i am called|i'm called|call me|je m'appelle|je m appelle|appelle[- ]moi|mon nom est|mon pr[ée]nom est)\s+(.+?)[.!\s]*$/i,
  remember: /^(?:remember|souviens[- ]toi|retiens|n'oublie pas|note)\s*(?:that|que|qu'|:)?\s*(.+)$/is,
  factEn: /^my\s+(.+?)\s+(?:is|are)\s+(.+)$/is,
  factFr: /^(?:mon|ma|mes)\s+(.+?)\s+(?:est|sont|c'est)\s+(.+)$/is,
  factEnOpen: /^my\s+((?:favou?rite\s+)?(?:email|phone|city|company|shop|store|role|job|birthday|language|supplier|budget|currency|colou?r|product)[a-z ]{0,15}?)\s+(?:is|are)\s+(.+)$/i,
  factFrOpen: /^(?:mon|ma)\s+((?:email|mail|t[ée]l[ée]phone|ville|entreprise|boutique|magasin|m[ée]tier|poste|anniversaire|langue|fournisseur|budget|devise|couleur|produit)(?:\s+pr[ée]f[ée]r[ée]e?)?[a-zéèê ]{0,12}?)\s+(?:est|c'est)\s+(.+)$/i,
  langPref: /^(?:i prefer (?:you to )?(?:answer|reply|respond|speak)?\s*(?:in )?|always (?:answer|reply|respond|speak) in |toujours (?:r[ée]pondre |parler )?en |r[ée]ponds toujours en |parle toujours en |je pr[ée]f[èe]re (?:que tu )?(?:r[ée]ponds? |parles? )?en )(french|english|fran[cç]ais|anglais)[.!\s]*$/i,
  recallWhat: /^(?:what(?:'s| is)|whats|quel(?:le)? (?:est|c'est))\s+(?:my|mon|ma)\s+(.+?)\s*\??$/i,
  recallAll: /^(?:what do you (?:know|remember)(?: about me)?|do you remember(?: me| anything)?|que sais[- ]tu(?: de moi)?|qu'est[- ]ce que tu (?:sais|retiens)(?: de moi)?|de quoi te souviens[- ]tu)\s*\??$/i,
  recallTaught: /^(?:what (?:have you|did you) learn(?:ed)?|what did i teach you|qu'as[- ]tu appris|qu'est[- ]ce que je t'ai appris|show (?:what i taught|taught answers)|list (?:what i taught|taught answers))\s*\??$/i,
  whoAmI: /^(?:who am i|do you know my name|qui suis[- ]je|tu connais mon (?:nom|pr[ée]nom)|how do you call me|comment tu m'appelles)\s*\??$/i,
};

const FACT_KEYS = { nom: 'name', prenom: 'name', mail: 'email', telephone: 'phone', ville: 'city', entreprise: 'company', boutique: 'shop', magasin: 'shop', metier: 'job', poste: 'role', anniversaire: 'birthday', langue: 'language', fournisseur: 'supplier', devise: 'currency', couleur: 'color', produit: 'product', colour: 'color', favourite: 'favorite', preferee: 'favorite', prefere: 'favorite' };
export const factKey = (k) =>
  norm(k)
    .replace(/[^a-z0-9 ]/g, '')
    .split(' ')
    .filter(Boolean)
    .map((w) => FACT_KEYS[w] || w)
    .join(' ')
    .replace(/^favorite (.+)$/, 'favorite $1');

const lite = (s) => String(s).replace(/[’‘`]/g, "'").trim();

export async function handleMeta(ctx, a) {
  const mem = a.memory;
  const raw = lite(ctx.raw ?? ctx.text);
  const L = ctx.L;
  const session = ctx.session;
  const m = (re) => raw.match(re);
  let x;
  const reply = (intent, text, extra = {}) => ({ intent, text, meta: true, ...extra });

  // ----- teach: when I say X answer Y
  if ((x = m(RX.teachDoEn) || m(RX.teachDoFr))) return teachDo(ctx, a, unq(x[1]), unq(x[2]));
  if ((x = m(RX.teachAnswerEn) || m(RX.teachAnswerFr) || m(RX.teachPrefix))) {
    const q = unq(x[1]);
    const ans = unq(x[2]);
    if (q.length < 2 || !ans) return reply('meta.teach_help', L('Tell me like this: when I say "hello shop" answer "Welcome!"', 'Dites-moi par exemple : quand je dis « bonjour boutique » réponds « Bienvenue ! »'));
    const t = mem.addTaught(q, ans, ctx.lang);
    a.reindex();
    return reply('meta.taught', L(`Learned. From now on, when you say "${q}" I answer: ${ans}`, `Appris. Désormais, quand vous dites « ${q} », je réponds : ${ans}`), { taughtId: t.id, suggestions: [q] });
  }
  if ((x = m(RX.means))) return teachDo(ctx, a, unq(x[1]), unq(x[2]));

  // ----- corrections about the last answer
  const last = session.lastTurn;
  if ((x = m(RX.meantEn) || m(RX.meantFr))) {
    if (!last) return reply('meta.nothing', L('There is nothing to correct yet.', 'Il n\'y a rien à corriger pour le moment.'));
    const y = unq(x[1]);
    const cand = a.rankText(y, session)[0];
    if (cand && cand.s >= 2) {
      a.learnFrom(last.q, cand.it.id, 'correction');
      if (last.intent && last.intent !== cand.it.id) a.penalize(last.q, last.intent);
      mem.stat('corrected');
      mem.logEvent({ type: 'correction', q: last.q, from: last.intent, to: cand.it.id });
      mem.changed();
      const out = await a.route({ ...a.makeCtx(y, session), raw: y });
      return { ...out, text: L('Got it, I will remember that. ', 'Compris, je m\'en souviendrai. ') + (out.text || ''), learned: true };
    }
    // not an intent: treat as the right answer text
    return teachFromLast(ctx, a, last, y);
  }
  if ((x = m(RX.fixAnswerEn) || m(RX.fixAnswerEn2) || m(RX.fixAnswerFr))) {
    if (!last) return reply('meta.nothing', L('There is nothing to correct yet.', 'Il n\'y a rien à corriger pour le moment.'));
    return teachFromLast(ctx, a, last, unq(x[1]));
  }
  if (RX.badOnly.test(raw)) {
    if (!last) return reply('meta.nothing', L('There is nothing to correct yet.', 'Il n\'y a rien à corriger pour le moment.'));
    return a.feedback({ session, turn: last.turn, rating: -1 });
  }
  if (RX.goodOnly.test(raw) && last) return a.feedback({ session, turn: last.turn, rating: 1 });

  // ----- forgetting
  if (RX.forgetAll.test(raw)) {
    session.pending = {
      intent: 'meta.forget_all',
      run: async (c) => {
        c.assistant.memory.clear();
        c.assistant.reindex();
        return { text: c.L('Done. I forgot everything I had learned.', 'C\'est fait. J\'ai tout oublié.') };
      },
    };
    return reply('meta.forget_all', L(`This erases ${mem.summary().taught} taught answers, ${mem.summary().examples} learned phrasings and ${mem.summary().facts} facts.\nConfirm? (yes / no)`, `Cela efface ${mem.summary().taught} réponses apprises, ${mem.summary().examples} formulations et ${mem.summary().facts} faits.\nConfirmer ? (oui / non)`), { needsConfirmation: true, suggestions: [L('yes', 'oui'), L('no', 'non')] });
  }
  if ((x = m(RX.forgetMy))) {
    const k = factKey(x[1]);
    if (mem.forgetFact(k)) return reply('meta.forget', L(`Okay, I forgot your ${k}.`, `D'accord, j'ai oublié votre ${k}.`));
  }
  if ((x = m(RX.forget))) {
    const target = unq(x[1]);
    if (!/^(everything|tout)$/i.test(target)) {
      const n = a.forget(target);
      if (n) return reply('meta.forget', L(`Forgotten (${n} item${n > 1 ? 's' : ''}).`, `Oublié (${n} élément${n > 1 ? 's' : ''}).`));
    }
  }

  // ----- facts / preferences
  if ((x = m(RX.langPref))) {
    const l = /^(fr|fran)/i.test(x[1]) ? 'fr' : 'en';
    mem.setFact('language', l);
    session.lang = l;
    session.locked = true;
    return reply('meta.fact', l === 'fr' ? 'Noté, je répondrai toujours en français.' : 'Noted, I will always answer in English.');
  }
  if ((x = m(RX.name))) {
    const nm = cap(x[1]);
    if (nm && nm.split(/\s+/).length <= 4) {
      mem.setFact('name', nm);
      return reply('meta.fact', L(`Nice to meet you, ${nm}. I will remember your name.`, `Enchanté, ${nm}. Je retiens votre prénom.`));
    }
  }
  if ((x = m(RX.remember))) {
    const body = unq(x[1]);
    const f = body.match(RX.factEn) || body.match(RX.factFr);
    if (f) {
      const k = factKey(f[1]);
      mem.setFact(k, cap(f[2]));
      return reply('meta.fact', L(`Okay, I will remember that your ${k} is ${cap(f[2])}.`, `D'accord, je retiens que votre ${k} est ${cap(f[2])}.`));
    }
    mem.addNote(body);
    return reply('meta.note', L(`Noted: "${body}".`, `Noté : « ${body} ».`));
  }
  if ((x = m(RX.factEnOpen) || m(RX.factFrOpen))) {
    const k = factKey(x[1]);
    mem.setFact(k, cap(x[2]));
    return reply('meta.fact', L(`Okay, I will remember that your ${k} is ${cap(x[2])}.`, `D'accord, je retiens que votre ${k} est ${cap(x[2])}.`));
  }

  // ----- recall
  if (RX.whoAmI.test(raw)) {
    const nm = mem.fact('name');
    return reply('meta.recall', nm ? L(`You are ${nm}.`, `Vous êtes ${nm}.`) : L('I do not know your name yet. Say "my name is ..." and I will remember it.', 'Je ne connais pas encore votre prénom. Dites « je m\'appelle ... » et je le retiendrai.'));
  }
  if ((x = m(RX.recallWhat))) {
    const k = factKey(x[1]);
    const v = mem.fact(k);
    if (v) return reply('meta.recall', L(`Your ${k} is ${v}.`, `Votre ${k} est ${v}.`));
  }
  if (RX.recallAll.test(raw)) {
    const facts = Object.entries(mem.data.facts).map(([k, v]) => `• ${k}: ${v.value}`);
    const notes = mem.data.notes.slice(-8).map((n) => `• ${n.text}`);
    const s = mem.summary();
    if (!facts.length && !notes.length) return reply('meta.recall', L('Nothing about you yet. Tell me "my name is ..." or "remember that ...".', 'Rien sur vous pour le moment. Dites « je m\'appelle ... » ou « retiens que ... ».'));
    return reply('meta.recall', [L('What I remember about you:', 'Ce que je retiens sur vous :'), ...facts, ...notes, L(`Plus ${s.taught} taught answers and ${s.examples} learned phrasings.`, `Et ${s.taught} réponses apprises et ${s.examples} formulations apprises.`)].join('\n'));
  }
  if (RX.recallTaught.test(raw)) {
    const t = mem.data.taught.slice(-12);
    const s = mem.summary();
    if (!t.length && !s.examples) return reply('meta.recall', L('You have not taught me anything yet. Try: when I say "ping" answer "pong".', 'Vous ne m\'avez encore rien appris. Essayez : quand je dis « ping » réponds « pong ».'));
    return reply('meta.recall', [L(`I learned ${s.taught} answers and ${s.examples} new phrasings from you.`, `J'ai appris ${s.taught} réponses et ${s.examples} formulations grâce à vous.`), ...t.map((r) => `• "${r.q}" → ${r.a}`)].join('\n'));
  }
  return null;
}

async function teachDo(ctx, a, from, to) {
  const L = ctx.L;
  if (!from || !to) return { intent: 'meta.teach_help', meta: true, text: L('Tell me like this: when I say "low" do "what is low on stock".', 'Dites par exemple : quand je dis « bas » fais « qu\'est-ce qui est bas en stock ».') };
  a.memory.addAlias(norm(from), norm(to));
  const cand = a.rankText(to, ctx.session, { skipAlias: true })[0];
  let learned = '';
  if (cand && cand.s >= 2) {
    a.learnFrom(from, cand.it.id, 'taught');
    learned = L(` (I understand it as: ${cand.it.id})`, ` (je le comprends comme : ${cand.it.id})`);
  }
  a.reindex();
  return { intent: 'meta.alias', meta: true, text: L(`Okay. "${from}" now means "${to}"${learned}.`, `D'accord. « ${from} » veut maintenant dire « ${to} »${learned}.`), suggestions: [from] };
}

async function teachFromLast(ctx, a, last, answer) {
  const L = ctx.L;
  if (!answer) return { intent: 'meta.teach_help', meta: true, text: L('What should I have answered?', 'Que devais-je répondre ?') };
  if (last.intent && a.byId.has(last.intent)) a.penalize(last.q, last.intent);
  const t = a.memory.addTaught(last.q, answer, ctx.lang);
  a.memory.stat('corrected');
  a.memory.logEvent({ type: 'correction', q: last.q, from: last.intent, to: 'taught' });
  a.reindex();
  return { intent: 'meta.taught', meta: true, learned: true, taughtId: t.id, text: L(`Thanks, corrected. Next time you ask "${last.q}" I will answer: ${answer}`, `Merci, corrigé. La prochaine fois que vous demandez « ${last.q} », je répondrai : ${answer}`) };
}
