// The sketchbook: every animal starts as a pencil drawing and gets painted in once you have met it.
// The pictures are in public/pink-elephant/book, and what you have met stays in this browser.
const PAGES = {
  jungle:['elephant', 'tiger', 'flamingo', 'toucan', 'frog', 'sloth', 'snake'],
  sea:['octopus', 'turtle', 'seahorse', 'puffer', 'angler', 'jelly', 'eel'],
};
const NAMES = {elephant:'Pink elephant', tiger:'Tiger', flamingo:'Flamingo', toucan:'Toucan', frog:'Tree frog', sloth:'Sloth', snake:'Snake',
  octopus:'Octopus', turtle:'Sea turtle', seahorse:'Seahorse', puffer:'Pufferfish', angler:'Anglerfish', jelly:'Jellyfish', eel:'Eel'};
const ALL = [...PAGES.jungle, ...PAGES.sea], KEY = 'jungle-met';
const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text != null) el.textContent = text; return el; };

export function sketchbook({button, strip, dialog, sheet, line, onClose}) {
  const met = new Set(); let dived = false;
  try { const kept = JSON.parse(localStorage.getItem(KEY)); for (const n of kept?.met ?? []) if (NAMES[n]) met.add(n); dived = !!kept?.sea; } catch { /* storage may be off, or empty */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({met:[...met], sea:dived})); } catch { /* it lasts until you leave */ } };
  // what each place has already shown in color, so only new ones get painted in front of you
  const shown = {strip:new Set(met), sheet:new Set(met)};

  function picture(name, where, order) {
    const got = met.has(name), fresh = got && !shown[where].has(name), el = make('span', `beast${got ? ' met' : ''}${fresh ? ' fresh' : ''}`);
    if (fresh) el.style.setProperty('--wait', `${350 + order*140}ms`);
    for (const kind of got ? ['-pencil', ''] : ['-pencil']) { const img = make('img', kind ? 'pencil' : 'paint'); img.src = `/pink-elephant/book/${name}${kind}.webp`; img.alt = ''; img.decoding = 'async'; el.append(img); }
    if (got) shown[where].add(name);
    return {el, fresh};
  }
  function count() {
    button.querySelector('b').textContent = `${met.size}/${ALL.length}`;
    button.setAttribute('aria-label', `Sketchbook, ${met.size} of ${ALL.length} animals met`);
  }
  function fill(world) {                     // the strip of paper on the ending
    let order = 0; const row = strip.querySelector('.row-of-beasts'), names = PAGES[world], got = names.filter(n => met.has(n)).length;
    row.replaceChildren(...names.map(n => { const p = picture(n, 'strip', order); if (p.fresh) order++; return p.el; }));
    strip.querySelector('.tally').textContent = got === names.length ? 'You met everyone in here.' : `${got} of ${names.length} in your sketchbook`;
    strip.setAttribute('aria-label', `Open your sketchbook. You have met ${got} of the ${names.length} animals in here.`);
  }
  function open() {
    let order = 0;
    line.textContent = met.size === ALL.length ? 'You met everyone. The whole book is painted.' : met.size ? `You have met ${met.size} of ${ALL.length}. The rest are still in pencil.` : 'Rest your light on an animal to meet it, and it gets painted in here.';
    sheet.replaceChildren(...Object.entries(PAGES).map(([world, names]) => {
      const part = make('section'), list = make('ul');
      part.append(make('h3', '', world === 'jungle' ? 'In the jungle' : dived ? 'In the ocean' : 'Somewhere else'), list);
      for (const n of names) { const li = make('li'), p = picture(n, 'sheet', order); if (p.fresh) order++; li.append(p.el, make('span', met.has(n) ? 'name' : 'unmet', met.has(n) ? NAMES[n] : 'Not met yet')); list.append(li); }
      return part;
    }));
    dialog.showModal(); dialog.scrollTop = 0;
  }
  button.addEventListener('click', open); strip.addEventListener('click', open);
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('.shut')) dialog.close(); });
  dialog.addEventListener('close', onClose);
  count();
  return {
    met, fill, get isOpen() { return dialog.open; },
    dive() { if (!dived) { dived = true; keep(); } },
    add(name) {
      if (!NAMES[name] || met.has(name)) return;
      met.add(name); keep(); count();
      button.classList.remove('new'); void button.offsetWidth; button.classList.add('new');
    },
  };
}
