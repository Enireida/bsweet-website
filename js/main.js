// B Sweet — navigimi mes faqeve (hash routing) dhe menuja në telefon.
// Nuk merr asnjë të dhënë nga përdoruesi, nuk shkruan HTML dinamik (pa innerHTML)
// dhe nuk bën kërkesa në rrjet.
'use strict';

(() => {
  /** Faqet e lejuara: çdo hash tjetër çon te Kreu. */
  const VIEWS = Object.freeze({
    home:    { title: 'B Sweet — Llokum autentik turk, punuar me dorë', nav: 'home' },
    menu:    { title: 'Menu — B Sweet',              nav: 'menu' },
    krijo:   { title: 'Krijo kutinë tënde — B Sweet', nav: 'krijo' },
    kutite:  { title: 'Kutitë — B Sweet',            nav: 'porosit' },
    porosit: { title: 'Si të porosisësh — B Sweet',  nav: 'porosit' },
    kontakt: { title: 'Kontakt — B Sweet',           nav: 'kontakt' },
  });
  /** Adresa të vjetra që ridrejtohen. */
  const ALIASES = Object.freeze({ shijet: 'menu' });
  const DEFAULT_VIEW = 'home';

  const header = document.getElementById('hd');
  const burger = document.getElementById('burger');
  const linkList = document.getElementById('links');
  const navLinks = linkList.querySelectorAll('a');
  const skipLink = document.querySelector('.skip');
  const views = document.querySelectorAll('.view');

  /** @returns {string} id e faqes që duhet shfaqur, gjithmonë nga lista VIEWS */
  function resolveViewId(hash) {
    const raw = hash.replace(/^#/, '');
    const id = Object.prototype.hasOwnProperty.call(ALIASES, raw) ? ALIASES[raw] : raw;
    return Object.prototype.hasOwnProperty.call(VIEWS, id) ? id : DEFAULT_VIEW;
  }

  function setMenuOpen(open) {
    header.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Mbyll menunë' : 'Hap menunë');
  }

  /** @param {boolean} moveFocus  fokusi kalon te titulli i faqes (për lexuesit e ekranit) */
  function render(moveFocus) {
    const id = resolveViewId(location.hash);
    const config = VIEWS[id];

    views.forEach((view) => {
      const active = view.id === id;
      view.classList.toggle('on', active);
      view.hidden = !active;
    });
    navLinks.forEach((link) => {
      if (link.getAttribute('href') === '#' + config.nav) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    document.title = config.title;
    setMenuOpen(false);
    window.scrollTo(0, 0);

    if (moveFocus) {
      const heading = document.querySelector('#' + id + ' [data-view-title]');
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  burger.addEventListener('click', () => setMenuOpen(!header.classList.contains('open')));

  // Menuja në telefon mbyllet sa herë preket një lidhje (edhe ajo e faqes ku je tashmë,
  // që nuk ndryshon hash-in) ose diçka jashtë header-it.
  linkList.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenuOpen(false);
  });
  document.addEventListener('click', (event) => {
    if (header.classList.contains('open') && !header.contains(event.target)) setMenuOpen(false);
  });

  // "Kalo te përmbajtja": fokuson titullin e faqes aktuale pa ndryshuar adresën.
  // Pa JavaScript lidhja punon vetë (#main), sepse të gjitha faqet janë të dukshme.
  skipLink.addEventListener('click', (event) => {
    event.preventDefault();
    const heading = document.querySelector('.view.on [data-view-title]');
    if (heading) heading.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.classList.contains('open')) {
      setMenuOpen(false);
      burger.focus();
    }
  });
  window.addEventListener('hashchange', () => render(true));
  render(false);
})();
