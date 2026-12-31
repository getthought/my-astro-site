// Cloudflare's check that a visitor is a person. Only loaded for someone who is about to put something on the server.
export const SITE_KEY = /(^|\.)(getthought\.com|g-251\.workers\.dev)$/.test(location.hostname) ? '0x4AAAAAAHJ9IxCfJ_NUSfCU' : '1x00000000000000000000AA'; // the second is Cloudflare's own for testing
const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let loading = null;
export const loadCheck = () =>
  (loading ??= new Promise((done, fail) => {
    const script = document.createElement('script');
    script.src = CHECK;
    script.onload = () => done(window.turnstile);
    script.onerror = () => {
      loading = null;
      script.remove();
      fail(new Error('The check that you’re a person couldn’t load. An ad blocker may be stopping it.'));
    };
    document.head.append(script);
  }));

/** Run the check once in a spot on the page. It only shows there if it has a question. Resolves to a token for the server. */
export async function checkPerson(spot) {
  const turnstile = await loadCheck();
  let widget;
  try {
    return await new Promise((done, fail) => {
      const failed = () => {
        fail(new Error('The check that you’re a person didn’t go through. Reload the page and try again.'));
        return true;
      };
      widget = turnstile.render(spot, { sitekey: SITE_KEY, action: 'join', appearance: 'interaction-only', callback: done, 'error-callback': failed, 'timeout-callback': failed });
    });
  } finally {
    turnstile.remove(widget);
  }
}
