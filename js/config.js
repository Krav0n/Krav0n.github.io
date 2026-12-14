window.KRAV0N_CONFIG = {
  apiBase: 'https://krav0n-pets.tr1xergggg.workers.dev',

  /* Kick channel (emotes are loaded from here automatically) */
  kickSlug: 'krav0n',

  /* Business Inquiries — leave a value empty ('') to hide that row */
  contact: {
    discord: 'krav0n',
    discordUserId: '1446068764910157925', // opens a DM on Discord
    email:   'kravon0505@gmail.com'
  },

  /* Group canvas server (Cloudflare Worker, code kept on the PC). Empty = group canvas shows "not connected yet" */
  canvasApi: 'https://krav0n-canvas.tr1xergggg.workers.dev',

  /* Pets server (Cloudflare Worker "krav0n-pets", code in pets-worker/). Empty = pets page shows "coming soon" */
  petsApi: 'https://krav0n-pets.tr1xergggg.workers.dev',
  petPrice: 1000,                 // Kick channel points — only shown on the page; the real price is set in the Kick reward
  canvasPricePersonal: 650,
  canvasPriceAll: 1250,
  petReward: 'גדלו את החיה!' // name of the Kick reward
};
