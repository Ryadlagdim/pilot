import { createAssistant } from '../src/index.js';
export const NOW = new Date('2026-12-08T12:00:00Z');
export const make = (preset = 'shop', extra = {}) => createAssistant(preset, { now: NOW, clock: () => NOW, ...extra });
export const ask = async (a, text, s = a.newSession()) => ({ r: await a.handle(text, s), s });
