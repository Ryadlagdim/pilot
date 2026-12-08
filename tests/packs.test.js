import test from 'node:test';
import assert from 'node:assert/strict';
import { make, ask, NOW } from './helpers.js';
import { createAssistant } from '../src/index.js';

test('support: FAQ uses business variables, in both languages', async () => {
  const a = make('support');
  assert.match((await ask(a, 'What are your opening hours?')).r.text, /Monday to Saturday/);
  assert.match((await ask(a, "Quels sont vos horaires d'ouverture ?")).r.text, /du lundi au samedi/);
  assert.match((await ask(a, 'can I pay cash on delivery?')).r.text, /cash on delivery/);
});

test('support: tickets and human hand-off', async () => {
  const a = make('support');
  const s = a.newSession();
  const r = await a.handle('open a ticket: my package arrived damaged', s);
  assert.match(r.text, /Ticket #1/);
  assert.match((await a.handle('ticket 1', s)).text, /open/);
  assert.match((await a.handle('I want to talk to a human', s)).text, /ticket #2/);
});

test('clinic: availability, booking with confirmation, double-booking refused', async () => {
  const a = make('clinic');
  const s = a.newSession();
  const av = await a.handle('which slots are free tomorrow?', s);
  assert.equal(av.intent, 'appt.availability');
  const slot = av.data.slots[2];
  const r = await a.handle(`book tomorrow at ${slot} for Sara`, s);
  assert.ok(r.needsConfirmation, r.text);
  const done = await a.handle('yes', s);
  assert.match(done.text, /Booked/);
  const again = await a.handle(`book tomorrow at ${slot} for Omar`, s);
  assert.match(again.text, /not available|n'est pas disponible/);
  assert.match((await a.handle('my appointments', s)).text, /Sara/);
});

test('clinic: FAQ from business config', async () => {
  const a = make('clinic');
  assert.match((await ask(a, 'do you accept CNSS insurance?')).r.text, /CNSS/);
  assert.match((await ask(a, 'combien coûte une consultation ?')).r.text, /300 MAD/);
});

test('school: timetable, deadlines, course info', async () => {
  const a = make('school');
  const s = a.newSession();
  assert.match((await a.handle('what classes do I have on monday?', s)).text, /Object-Oriented/);
  assert.match((await a.handle('upcoming deadlines', s)).text, /TP2/);
  assert.match((await a.handle('who teaches databases?', s)).text, /Alami/);
  assert.match((await a.handle("qui enseigne les bases de données ?", s)).text, /Alami/);
});

test('custom config: FAQ + custom intents without writing code', async () => {
  const a = createAssistant({
    config: {
      name: 'Café Atlas', vars: { wifi: 'AtlasGuest / 12345678' },
      faq: [{ q: { en: 'What is the wifi password?', fr: 'Quel est le mot de passe wifi ?' }, a: { en: 'WiFi: {wifi}', fr: 'WiFi : {wifi}' }, tags: ['wifi'] }],
      intents: [{ id: 'menu', patterns: ['\\b(menu|carte)\\b'], reply: { en: 'Today: tajine 60 MAD, mint tea 15 MAD.', fr: "Aujourd'hui : tajine 60 MAD, thé à la menthe 15 MAD." } }],
    },
    packs: [],
  }, { now: NOW });
  assert.match((await ask(a, "what's the wifi password")).r.text, /AtlasGuest/);
  const m = await ask(a, 'la carte svp');
  assert.equal(m.r.intent, 'menu');
  assert.match(m.r.text, /tajine/);
});

test('combined packs: shop answers stock AND FAQ in one conversation', async () => {
  const a = make('shop');
  const s = a.newSession();
  assert.equal((await a.handle('stock of yoga mat', s)).intent, 'ecom.stock');
  assert.equal((await a.handle('how do I return an item?', s)).intent, 'faq');
});
