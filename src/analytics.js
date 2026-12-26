// Google Analytics, loaded only after the player says yes. Nothing is sent to Google before that.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const GA_ID = import.meta.env.VITE_GA_ID || (LOCAL ? '' : 'G-G2FQV55EWH'); // the GA4 Measurement ID (public); off on a developer's machine
const KEY = 'shred-analytics';
let on = false;
const waiting = []; // events from before the player answered

export function track(name, params) {
  if (!GA_ID) return;
  if (on) window.gtag('event', name, params); else if (waiting.length < 20) waiting.push([name, params]);
}

function start() {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
  document.head.append(s);
  on = true;
  for (const [name, params] of waiting.splice(0)) window.gtag('event', name, params);
}

export function initAnalytics() {
  if (!GA_ID) return;
  let answer = null; try { answer = localStorage.getItem(KEY); } catch {}
  if (answer === 'yes') return start();
  if (answer === 'no') return;
  const bar = document.createElement('div');
  bar.id = 'consent'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Analytics choice');
  const text = document.createElement('span'); text.textContent = 'Allow Google Analytics cookies, so we can see what to improve?';
  const button = (label, value) => {
    const b = document.createElement('button'); b.textContent = label;
    b.addEventListener('click', () => { try { localStorage.setItem(KEY, value); } catch {} bar.remove(); if (value === 'yes') start(); else waiting.length = 0; });
    return b;
  };
  bar.addEventListener('keydown', (e) => e.stopPropagation()); // Enter here must not start the game
  bar.append(text, button('Allow', 'yes'), button('No thanks', 'no'));
  document.body.append(bar);
}
