// B Sweet — "Krijo kutinë": çdo shije e zgjedhur mbush një rresht të kutisë, si në kutitë e vërteta.
// Kur plotësohen rreshtat, kapaku mbyllet vetë dhe përgatitet mesazhi për DM.
// Nuk ruan dhe nuk dërgon asnjë të dhënë: mesazhi vetëm kopjohet.
'use strict';

(() => {
  const root = document.getElementById('krijo');
  if (!root) return;

  /** Sa shije merr çdo kuti (si te menuja) dhe sa feta duken në një rresht (si në foto). */
  const BOXES = Object.freeze({
    M: { flavours: 3, slices: 5 },
    L: { flavours: 4, slices: 5 },
    XL: { flavours: 6, slices: 4 },
  });
  const RATIO = 1.12; // gjerësia / lartësia e një fete
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const box = $('kr-kutia'), inner = $('kr-in'), hint = $('kr-hint'), lid = $('kr-kapaku'), say = $('kr-say');
  const edit = $('kr-edit'), send = $('kr-send'), close = $('kr-mbyll'), msg = $('kr-msg'), dm = $('kr-dm');
  const buttons = [...root.querySelectorAll('.kr-l')];
  const sizes = [...root.querySelectorAll('input[name="kr-size"]')];

  /** @type {{no:string,name:string,src:string,el:HTMLButtonElement}[]} rreshtat, nga e majta */
  let rows = [];
  let closed = false;

  const size = () => sizes.find((s) => s.checked).value;
  const room = () => BOXES[size()].flavours;
  const shije = (n) => (n === 1 ? 'edhe 1 shije' : `edhe ${n} shije`);

  /** Vendi i çdo fete: rreshti zë gjerësinë e vet dhe fetat mbivendosen nga lart poshtë. */
  function layout() {
    const W = inner.clientWidth, H = inner.clientHeight;
    if (!W || !H) return;
    const { flavours, slices } = BOXES[size()];
    const w = W / flavours, h = Math.min(w / RATIO, H / 2), step = (H - h - 4) / (slices - 1);
    rows.forEach((row, i) => {
      row.el.style.width = w + 'px';
      row.el.style.left = i * w + 'px';
      [...row.el.children].forEach((img, k) => {
        img.style.height = h + 'px';
        img.style.top = 2 + k * step + 'px';
      });
    });
  }

  function update(text) {
    const left = room() - rows.length;
    hint.hidden = rows.length > 0;
    hint.textContent = `Zgjidh ${room()} shije`;
    close.disabled = left > 0;
    $('kr-zbraz').hidden = rows.length === 0;
    buttons.forEach((b) => {
      const c = rows.filter((r) => r.no === b.dataset.no).length;
      const badge = b.querySelector('b');
      badge.hidden = c === 0;
      badge.textContent = c;
    });
    say.textContent = [text, left > 0 && rows.length ? `Zgjidh ${shije(left)}.` : ''].filter(Boolean).join(' ');
    layout();
  }

  /** Një fetë mblidhet, kërcen në hark dhe ulet në vendin e vet. */
  function jump(from, slice) {
    const land = () => {
      slice.classList.remove('wait');
      if (!calm.matches && slice.animate) slice.animate([{ transform: 'scale(1.14,.8)' }, { transform: 'scale(.96,1.06)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
    };
    const a = from.getBoundingClientRect(), z = slice.getBoundingClientRect();
    if (calm.matches || !from.animate || !z.width) { land(); return Promise.resolve(); }
    const fly = from.cloneNode();
    fly.className = 'kr-fly';
    fly.style.width = a.width + 'px';
    fly.style.height = a.height + 'px';
    document.body.append(fly);
    const end = z.width / a.width;
    const lift = Math.min(170, 70 + Math.abs(z.top - a.top) * 0.25);
    const frames = [{ offset: 0, transform: `translate(${a.left}px,${a.top}px)` },
      { offset: 0.14, transform: `translate(${a.left - a.width * 0.06}px,${a.top + a.height * 0.2}px) scale(1.12,.8)` }];
    for (let i = 1; i <= 12; i += 1) {
      const t = i / 12, s = 1 + (end - 1) * t;
      const x = a.left + (z.left - a.left) * t, y = a.top + (z.top - a.top) * t - 4 * lift * t * (1 - t);
      frames.push({ offset: 0.14 + 0.86 * t, transform: `translate(${x}px,${y}px) scale(${s}) rotate(${Math.sin(t * Math.PI) * 14}deg)` });
    }
    const anim = fly.animate(frames, { duration: 560, easing: 'linear' });
    return new Promise((resolve) => {
      const done = () => { fly.remove(); land(); resolve(); };
      anim.onfinish = done;
      anim.oncancel = done;
    });
  }

  function remove(row) {
    if (closed) return;
    rows = rows.filter((r) => r !== row);
    row.el.remove();
    update(row.name + ' doli nga kutia.');
    box.focus({ preventScroll: true });
  }

  async function add(button) {
    if (closed) return;
    if (rows.length >= room()) { update('Kutia është plot. Prek një rresht për ta hequr.'); return; }
    const { no, name } = button.dataset;
    const img = button.querySelector('img');
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'kr-row';
    el.setAttribute('aria-label', 'Hiqe nga kutia: ' + name);
    const row = { no, name, src: img.src, el };
    fill(row);
    el.addEventListener('click', () => remove(row));
    rows.push(row);
    inner.append(el);
    update(name + ' u shtua.');

    await Promise.all([...el.children].map(async (slice, k) => {
      if (!calm.matches) await wait(k * 85);
      if (slice.isConnected) await jump(img, slice);
    }));
    if (!calm.matches && box.animate) box.animate([{ transform: 'none' }, { transform: 'translateY(5px)' }, { transform: 'none' }], { duration: 200 });
    // kutia u plotësua dhe asnjë fetë nuk është më në ajër: mbyllet vetë
    await wait(calm.matches ? 0 : 350);
    if (!closed && rows.length === room() && rows[rows.length - 1] === row && !inner.querySelector('.wait')) setClosed(true);
  }

  /** Mbush rreshtin me numrin e fetave të kutisë së zgjedhur. */
  function fill(row, shown) {
    row.el.replaceChildren(...Array.from({ length: BOXES[size()].slices }, () => {
      const i = document.createElement('img');
      i.src = row.src;
      i.alt = '';
      if (!shown) i.className = 'wait';
      return i;
    }));
  }

  function message() {
    const counts = new Map();
    [...rows].sort((a, b) => a.no.localeCompare(b.no)).forEach((r) => {
      const key = r.no + ' ' + r.name;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return `Përshëndetje! Dua Box ${size()} me: ` + [...counts].map(([k, c]) => (c > 1 ? `${k} x${c}` : k)).join(', ') + '.';
  }

  function setClosed(on) {
    closed = on;
    lid.hidden = !on;
    edit.hidden = on;
    send.hidden = !on;
    sizes.forEach((s) => { s.disabled = on; });
    buttons.forEach((b) => { b.disabled = on; });
    rows.forEach((r) => { r.el.disabled = on; });
    if (on) {
      msg.textContent = message();
      say.textContent = 'Kutia jote është gati';
      if (!calm.matches && lid.animate) {
        lid.animate([{ transform: 'translateY(-130px) rotate(-7deg)', opacity: 0 }, { transform: 'translateY(4px)', opacity: 1, offset: 0.8 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'ease-in' });
      }
      dm.focus({ preventScroll: true });
    } else {
      update('Prek një rresht për ta hequr.');
      close.focus({ preventScroll: true });
    }
  }

  function changeSize() {
    box.dataset.size = size();
    const extra = rows.slice(room());
    extra.forEach((r) => r.el.remove());
    rows = rows.slice(0, room());
    rows.forEach((r) => fill(r, true));
    update(`Box ${size()} merr ${room()} shije.`);
  }

  /** Kopjon para se të hapet Instagrami; mesazhi mbetet i dukshëm nëse shfletuesi nuk e lejon. */
  function copyMessage() {
    const range = document.createRange();
    range.selectNodeContents(msg);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    if (ok) selection.removeAllRanges();
    say.textContent = ok ? 'Mesazhi u kopjua. Ngjite në DM dhe dërgoje.' : 'Kopjo mesazhin poshtë dhe ngjite në DM.';
  }

  buttons.forEach((b) => b.addEventListener('click', () => { add(b); }));
  sizes.forEach((s) => s.addEventListener('change', changeSize));
  close.addEventListener('click', () => { if (rows.length === room()) setClosed(true); });
  $('kr-hap').addEventListener('click', () => setClosed(false));
  $('kr-zbraz').addEventListener('click', () => {
    rows.forEach((r) => r.el.remove());
    rows = [];
    update('Kutia u zbraz.');
    box.focus({ preventScroll: true });
  });
  $('kr-befaso').addEventListener('click', () => {
    if (rows.length === room()) { rows.forEach((r) => r.el.remove()); rows = []; }
    const free = buttons.filter((b) => !rows.some((r) => r.no === b.dataset.no));
    for (let i = room() - rows.length, k = 0; i > 0; i -= 1, k += 1) {
      const [b] = free.splice(Math.floor(Math.random() * free.length), 1);
      setTimeout(() => { if (rows.length < room()) add(b); }, calm.matches ? 0 : k * 260);
    }
  });
  dm.addEventListener('click', copyMessage);
  new ResizeObserver(layout).observe(inner);
})();
