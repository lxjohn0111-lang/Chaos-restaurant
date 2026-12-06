// CrazyGames HTML5 SDK v3 wrapper.
// The SDK script tag lives in index.html. Every call is guarded so the game
// runs normally on localhost, in previews, or with an adblocker.
import { G } from './state.js';

const sdk = {
  ready: false,
  env: 'disabled',
  adPlaying: false,
  muted: false,
  _gameplay: false,
  _settingsListeners: [],

  get SDK() { return (window.CrazyGames && window.CrazyGames.SDK) || null; },

  async init() {
    const S = this.SDK;
    if (!S) { console.info('[sdk] CrazyGames SDK not present, running standalone'); return; }
    try {
      await Promise.race([S.init(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
      this.ready = true;
      this.env = S.environment || 'local';
      try {
        const st = S.game && S.game.settings;
        if (st) this.muted = !!st.muteAudio;
        S.game.addSettingsChangeListener((newSettings) => {
          this.muted = !!newSettings.muteAudio;
          G.audio && G.audio.applyMute();
        });
      } catch (e) { /* settings not available in this env */ }
      console.info('[sdk] CrazyGames SDK ready, env =', this.env);
    } catch (e) {
      console.warn('[sdk] init failed, continuing without SDK', e);
      this.ready = false;
    }
  },

  loadingStart() { try { this.ready && this.SDK.game.loadingStart(); } catch (e) {} },
  loadingStop() { try { this.ready && this.SDK.game.loadingStop(); } catch (e) {} },

  gameplayStart() {
    if (this._gameplay) return;
    this._gameplay = true;
    try { this.ready && this.SDK.game.gameplayStart(); } catch (e) {}
  },
  gameplayStop() {
    if (!this._gameplay) return;
    this._gameplay = false;
    try { this.ready && this.SDK.game.gameplayStop(); } catch (e) {}
  },
  happytime() { try { this.ready && this.SDK.game.happytime(); } catch (e) {} },

  // type: 'midgame' | 'rewarded'. Resolves true if the ad finished (reward should be granted).
  requestAd(type) {
    return new Promise((resolve) => {
      if (!this.ready || !this.SDK.ad) {
        // No SDK: midgame resolves immediately; rewarded grants the reward so testing works locally.
        resolve(type === 'rewarded');
        return;
      }
      let settled = false;
      const done = (ok) => {
        if (settled) return; settled = true;
        this.adPlaying = false;
        G.audio && G.audio.applyMute();
        resolve(ok);
      };
      try {
        this.SDK.ad.requestAd(type, {
          adStarted: () => { this.adPlaying = true; G.audio && G.audio.applyMute(); },
          adFinished: () => done(true),
          adError: (err) => { console.info('[sdk] ad error/unfilled', err); done(type !== 'rewarded' ? true : false); }
        });
      } catch (e) {
        console.warn('[sdk] requestAd threw', e);
        done(type !== 'rewarded');
      }
    });
  },

  // Progress is saved through the CrazyGames Data module (cloud-synced for logged-in players, stored by the SDK
  // for guests). localStorage is only used when the SDK isn't available (local testing, ad blockers).
  get hasData() { return !!(this.ready && this.SDK && this.SDK.data); },
  getItem(key) {
    if (this.hasData) {
      try {
        const v = this.SDK.data.getItem(key);
        if (v !== null && v !== undefined) return v;
        // one-time migration: progress saved locally by an older build -> move it into the Data module
        const old = window.localStorage.getItem(key);
        if (old) { this.SDK.data.setItem(key, old); return old; }
        return null;
      } catch (e) { console.warn('[sdk] data.getItem failed', e); }
    }
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  },
  setItem(key, value) {
    if (this.hasData) { try { this.SDK.data.setItem(key, value); return; } catch (e) { console.warn('[sdk] data.setItem failed', e); } }
    try { window.localStorage.setItem(key, value); } catch (e) {}
  },
  removeItem(key) {
    if (this.hasData) { try { this.SDK.data.removeItem(key); return; } catch (e) {} }
    try { window.localStorage.removeItem(key); } catch (e) {}
  }
};

export default sdk;
