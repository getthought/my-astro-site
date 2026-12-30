// Posting a picture on social sites from a computer. Links can't carry a picture, so it goes along on the clipboard,
// or as a saved file where pasting isn't an option.
export const SITE = 'https://getthought.com';

const COPIED = 'Your picture is copied.';
const PLACES = [
  { name: 'Instagram', url: () => 'https://www.instagram.com/', saved: true, then: 'Your picture is saved. In Instagram, press Create and choose it.' },
  { name: 'Facebook', url: () => 'https://www.facebook.com/', then: `${COPIED} Start a post on Facebook and paste it in.` },
  { name: 'X', url: (text, link) => `https://x.com/intent/tweet?text=${text}&url=${link}`, then: `${COPIED} Paste it into the post on X.` },
  { name: 'Threads', url: (text, link) => `https://www.threads.com/intent/post?text=${text}&url=${link}`, then: `${COPIED} Paste it into the post on Threads.` },
  { name: 'Bluesky', url: (text, link) => `https://bsky.app/intent/compose?text=${text}%20${link}`, then: `${COPIED} Paste it into the post on Bluesky.` },
];
export const PLACE_NAMES = PLACES.map(({ name }) => name);

export const canCopy = () => !!navigator.clipboard?.write && !!window.ClipboardItem;
export const copyPicture = (file) => navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);

/** Open a place with the words filled in, where it allows that. Call it straight from the press. saveLink downloads the picture. */
export async function postTo(name, { text, link, file, saveLink, status }) {
  const { url, saved, then } = PLACES.find((place) => place.name === name);
  const address = url(encodeURIComponent(text), encodeURIComponent(link));
  // Safari only allows a new tab during the press itself. Other browsers only copy while this page is in front,
  // so there the copy has to finish first.
  const safari = navigator.vendor.startsWith('Apple');
  const open = () => {
    const tab = window.open(address, '_blank');
    if (tab) tab.opener = null;
    return tab;
  };
  let tab = null,
    done = then;
  try {
    const ready = saved ? saveLink.click() : copyPicture(file);
    if (safari) tab = open();
    await ready;
  } catch {
    saveLink.click();
    done = `Your picture is saved. Add it to your post on ${name}.`;
  }
  if (!safari) tab = open();
  status.textContent = done;
  if (tab) return;
  // The browser blocked the new tab, so leave a link to it.
  const way = document.createElement('a');
  way.href = address;
  way.target = '_blank';
  way.rel = 'noopener';
  way.textContent = `Open ${name}`;
  status.append(' ', way);
}
