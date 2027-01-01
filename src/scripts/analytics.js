// Google Analytics, only for visitors who accept it. Until then nothing is asked of Google and no Analytics cookie is set.
// The banner is in components/common/AnalyticsChoice.astro. What is collected is described on the privacy page, so change both together.
const ID = 'G-HPSXCS4CRH';
const STORE = 'getthought-analytics'; // { accepted, at }
const YEAR = 365 * 86400; // seconds. Both the answer and the cookies last this long.

// Previews and local copies show the banner, but their visits would only muddy the numbers.
const live = /(^|\.)getthought\.com$/.test(location.hostname);

let answer = null; // true, false, or null when they haven't been asked or it was over a year ago
let loaded = false;

function read() {
  try {
    const { accepted, at } = JSON.parse(localStorage.getItem(STORE)) ?? {};
    return typeof accepted === 'boolean' && Date.now() - at < YEAR * 1000 ? accepted : null;
  } catch {
    return null; // none, or none that can be read
  }
}

function gtag() {
  window.dataLayer.push(arguments); // Google's script needs the arguments object itself, not an array
}

function start() {
  window[`ga-disable-${ID}`] = false;
  if (loaded || !live) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  gtag('js', new Date());
  gtag('config', ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_expires: YEAR,
    page_location: location.origin + location.pathname + location.search, // without the mix or painting after the #
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
  document.head.append(script);
}

function stop() {
  window[`ga-disable-${ID}`] = true; // Google's own off switch, for a page where it is already running
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0].trim();
    if (!/^_ga(_|$)/.test(name)) continue;
    // Google sets them on the widest domain it can, so clear both.
    for (const domain of ['', '; domain=getthought.com']) document.cookie = `${name}=; max-age=0; path=/${domain}`;
  }
}

function apply(next) {
  answer = next;
  if (answer) start();
  else stop();
}

/** true, false, or null when there is no answer yet. A browser that sends Global Privacy Control has already said no. */
export const choice = () => answer ?? (navigator.globalPrivacyControl ? false : null);

export function choose(accepted) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ accepted, at: Date.now() }));
  } catch {
    // It counts for this page, and the next one asks again.
  }
  apply(accepted);
}

/** changed: they answered in another tab. */
export function mountAnalytics(changed = () => {}) {
  apply(read());
  addEventListener('storage', (e) => {
    if (e.key !== STORE && e.key !== null) return;
    apply(read());
    changed();
  });
}
