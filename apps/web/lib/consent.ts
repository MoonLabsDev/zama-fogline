// Consent record, same scheme as the other Moon Labs apps: versioned, timestamped, valid for
// 6 months, kept in localStorage. Fogline stores only what it needs to work, so the record only
// says the visitor has seen the notice; there are no optional categories to switch on.

export const CONSENT_KEY = "fogline_consent";
const VERSION = 1;
const MAX_AGE = 182 * 864e5;
export const OPEN_SETTINGS_EVENT = "fogline:open-cookie-settings";

/** true when a valid decision is stored */
export function hasDecision(): boolean {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return false;
    const p = JSON.parse(raw);
    return !!p && p.v === VERSION && Date.now() - p.t < MAX_AGE;
  } catch {
    return false;
  }
}

export function writeDecision() {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: VERSION, s: [], t: Date.now() }));
  } catch {
    // storage blocked
  }
}

/** open the storage dialog from anywhere (footer, privacy policy) */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}
