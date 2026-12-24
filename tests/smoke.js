// Teste automatike për website-in (Node + puppeteer-core; nisen edhe në GitHub, .github/workflows/tests.yml).
//
// Si ta nisësh:
//   npm ci   (vetëm herën e parë)
//   BROWSER_EXE=<rruga te Chrome> npm test
//
// Ngre një server lokal që imiton GitHub Pages (faqja nën /bsweet-website/, 404.html për adresa të panjohura)
// dhe kontrollon: gabime në console / shkelje CSP, imazhe që nuk ngarkohen, lidhje të prishura,
// navigimin, menunë në telefon, tastierën, fallback-un pa JavaScript dhe daljen anash të faqes.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require(process.env.PUPPETEER_PATH || 'puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const BASE = '/bsweet-website/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let rel = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : null;
    if (rel === '') rel = 'index.html';
    const file = rel === null ? null : path.resolve(ROOT, decodeURIComponent(rel));
    const ok = file && file.startsWith(ROOT + path.sep) && !rel.startsWith('_') && !rel.startsWith('.')
      && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!ok) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      return res.end(fs.readFileSync(path.join(ROOT, '404.html')));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass });
  console.log(`${pass ? 'OK  ' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const server = await startServer();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const site = origin + BASE;
  const browser = await puppeteer.launch({ executablePath: process.env.BROWSER_EXE, headless: true,
    // vetëm në GitHub Actions: Ubuntu atje nuk e lejon sandbox-in e Chrome (hapet vetëm faqja jonë lokale)
    args: process.env.CI ? ['--no-sandbox'] : [] });

  try {
    const page = await browser.newPage();
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(e.message));
    const external = new Set();
    page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(origin)) external.add(new URL(r.url()).host); });
    page.on('requestfailed', (r) => problems.push('request failed: ' + r.url()));
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(origin)) problems.push(`${r.status()} ${r.url()}`); });

    // ---- Kompjuter ----
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(site, { waitUntil: 'networkidle0' });

    const views = await page.$$eval('.view', (els) => els.map((e) => e.id));
    const notWebp = [];
    for (const id of views) {
      await page.goto(site + '#' + id, { waitUntil: 'networkidle0' });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      const info = await page.evaluate((viewId) => {
        const visible = [...document.querySelectorAll('.view')].filter((v) => getComputedStyle(v).display !== 'none');
        const imgs = [...document.querySelectorAll('#' + viewId + ' img')];
        return { visible: visible.map((v) => v.id), title: document.title, imgCount: imgs.length };
      }, id);
      // kalon te çdo foto si një vizitor (fotot "lazy" ngarkohen kur afrohen në ekran) dhe pret ngarkimin real;
      // një imazh "lazy" që s'ka nisur ende mund të ketë complete=true por naturalWidth=0
      for (const img of await page.$$('#' + id + ' img')) {
        await img.evaluate((i) => i.scrollIntoView({ block: 'center' }));
        await page.waitForFunction((i) => i.complete && i.naturalWidth > 0, { timeout: 8000, polling: 50 }, img).catch(() => {});
      }
      notWebp.push(...await page.$$eval('#' + id + ' picture img', (is) => is.filter((i) => !i.currentSrc.endsWith('.webp')).map((i) => i.src)));
      const broken = await page.$$eval(`#${id} img`, (imgs) => imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
      check(`faqja #${id} shfaqet vetëm ajo`, info.visible.length === 1 && info.visible[0] === id, info.visible.join(','));
      check(`faqja #${id} imazhet ngarkohen (${info.imgCount})`, broken.length === 0, broken.join(', '));
    }

    await page.goto(site, { waitUntil: 'networkidle0' });
    // fontet dhe fotot vijnë nga vetë website-i
    const fonts = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/['"]/g, '')); });
    check('fontet e brendit ngarkohen nga website-i', fonts.includes('Cormorant Garamond') && fonts.includes('Jost'), [...new Set(fonts)].join(', '));
    check('fotot shërbehen në WebP në çdo faqe', notWebp.length === 0, notWebp.join(', '));
    const skipped = await page.evaluate(() => [...document.querySelectorAll('.view')].flatMap((v) => {
      const levels = [...v.querySelectorAll('h1,h2,h3,h4')].map((h) => Number(h.tagName[1]));
      return levels.some((l, i) => i > 0 && l > levels[i - 1] + 1) ? [v.id] : [];
    }));
    check('nivelet e titujve pa kapërcime', skipped.length === 0, skipped.join(', '));
    const h1Count = await page.$$eval('h1', (h) => h.length);
    check('vetëm një <h1> në faqe', h1Count === 1, String(h1Count));
    const altMissing = await page.$$eval('img', (imgs) => imgs.filter((i) => !i.hasAttribute('alt')).map((i) => i.src));
    check('çdo imazh ka atribut alt', altMissing.length === 0, altMissing.join(', '));
    const hashTargets = await page.$$eval('a[href^="#"]', (as) => as.map((a) => a.getAttribute('href').slice(1)).filter((h) => !document.getElementById(h)));
    check('çdo lidhje e brendshme ka destinacion', hashTargets.length === 0, hashTargets.join(', '));
    const unsafeBlank = await page.$$eval('a[target="_blank"]', (as) => as.filter((a) => !/noopener/.test(a.rel)).map((a) => a.href));
    check('lidhjet target=_blank kanë rel=noopener', unsafeBlank.length === 0, unsafeBlank.join(', '));
    // çdo buton që thotë "DM" hap bisedën direkte; "Hap Instagram-in" hap profilin
    const dmLinks = await page.$$eval('a', (as) => as.filter((a) => /\bDM/.test(a.textContent)).map((a) => a.getAttribute('href')));
    check(`çdo lidhje "DM" hap bisedën direkte (${dmLinks.length})`, dmLinks.length === 6 && dmLinks.every((h) => h === 'https://ig.me/m/bsweet.al'), dmLinks.join(', '));
    // çdo shije ka rreshtin e alergjenëve, dhe ka shënimin për gjurmët
    const alg = await page.evaluate(() => ({
      rows: document.querySelectorAll('#menu .row').length,
      withAllergens: [...document.querySelectorAll('#menu .row')].filter((r) => /^(Përmban: \S|Alergjenët: na pyet në DM$)/.test(r.querySelector('.alg')?.textContent || '')).length,
      note: !!document.querySelector('#menu .alg-note'),
    }));
    check('çdo shije ka alergjenët + shënimi për gjurmët', alg.rows > 0 && alg.rows === alg.withAllergens && alg.note, JSON.stringify(alg));
    const inlineStyles = await page.$$eval('[style]', (els) => els.length);
    check('pa atribute style inline (CSP)', inlineStyles === 0, String(inlineStyles));
    const inlineScripts = await page.$$eval('script:not([src])', (s) => s.filter((x) => x.type !== 'application/ld+json').length);
    check('pa script inline të ekzekutueshëm (CSP)', inlineScripts === 0, String(inlineScripts));
    const csp = await page.$eval('meta[http-equiv="Content-Security-Policy"]', (m) => m.content).catch(() => '');
    check('Content-Security-Policy ekziston', /default-src 'none'/.test(csp));

    // kontrasti i tekstit (WCAG AA): 4.5:1 për tekst normal, 3:1 për tekst të madh
    const lowContrast = [];
    for (const id of views) {
      await page.goto(site + '#' + id, { waitUntil: 'networkidle0' });
      await page.hover('#links a[href="#kontakt"]').catch(() => {});
      lowContrast.push(...await page.evaluate(() => {
        const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const bgOf = (el) => {
          for (let e = el; e; e = e.parentElement) {
            const c = parse(getComputedStyle(e).backgroundColor);
            if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) return c.slice(0, 3);
          }
          return [255, 255, 255];
        };
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        while (walker.nextNode()) {
          const el = walker.currentNode.parentElement;
          if (!walker.currentNode.textContent.trim() || seen.has(el)) continue;
          seen.add(el);
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || el.closest('.skip')) continue;
          const fg = parse(cs.color).slice(0, 3), bg = bgOf(el);
          const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
          const ratio = (a + 0.05) / (b + 0.05);
          const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10);
          const large = size >= 24 || (size >= 18.66 && weight >= 700);
          if (ratio < (large ? 3 : 4.5)) out.push(`"${el.textContent.trim().slice(0, 25)}" ${ratio.toFixed(2)}`);
        }
        return out;
      }));
    }
    check('kontrasti i tekstit WCAG AA', lowContrast.length === 0, [...new Set(lowContrast)].slice(0, 6).join(' | '));

    // navigimi me klikim + aria-current + titulli + fokusi
    await page.goto(site, { waitUntil: 'networkidle0' });
    await page.click('#links a[href="#kontakt"]'); await wait(300);
    const nav = await page.evaluate(() => ({
      hash: location.hash, current: document.querySelector('#links a[aria-current="page"]')?.getAttribute('href'),
      title: document.title, focus: document.activeElement?.id,
    }));
    check('klikimi në menu hap faqen e duhur', nav.hash === '#kontakt' && nav.current === '#kontakt', JSON.stringify(nav));
    check('titulli i dritares ndryshon', nav.title.startsWith('Kontakt'), nav.title);
    check('fokusi kalon te titulli i faqes', nav.focus === 't-kontakt', String(nav.focus));
    await page.goto(site + '#nuk-ekziston', { waitUntil: 'networkidle0' });
    const fallback = await page.evaluate(() => document.querySelector('.view.on')?.id);
    check('hash i panjohur → Kreu', fallback === 'home', String(fallback));
    await page.goto(site + '#<img src=x onerror=alert(1)>', { waitUntil: 'networkidle0' });
    const xss = await page.evaluate(() => ({ on: document.querySelector('.view.on')?.id, injected: document.querySelectorAll('img[src="x"]').length }));
    check('hash me HTML nuk injektohet (XSS)', xss.on === 'home' && xss.injected === 0, JSON.stringify(xss));

    // "Kalo te përmbajtja" mbetet në faqen ku je dhe fokuson titullin e saj
    await page.goto(site + '#kontakt', { waitUntil: 'networkidle0' });
    await page.focus('.skip'); await page.keyboard.press('Enter'); await wait(300);
    const skip = await page.evaluate(() => ({ view: document.querySelector('.view.on')?.id, focus: document.activeElement?.id, hash: location.hash }));
    check('"Kalo te përmbajtja" mbetet në faqen aktuale', skip.view === 'kontakt' && skip.focus === 't-kontakt', JSON.stringify(skip));

    // etiketat e vogla (eyebrow) kanë të njëjtën madhësi kudo
    const eyebrowSizes = new Set();
    for (const id of views) {
      await page.goto(site + '#' + id, { waitUntil: 'networkidle0' });
      (await page.$$eval('.view.on .eyebrow', (els) => els.map((e) => getComputedStyle(e).fontSize))).forEach((s) => eyebrowSizes.add(s));
    }
    check('etiketat (eyebrow) kanë të njëjtin stil kudo', eyebrowSizes.size === 1, [...eyebrowSizes].join(', '));

    // ---- Telefon ----
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewport({ width, height: 800 });
      for (const id of views) {
        await page.goto(site + '#' + id, { waitUntil: 'networkidle0' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 0) check(`pa dalje anash ${width}px #${id}`, false, overflow + 'px');
      }
    }
    check('pa dalje anash në 360–1440px (të gjitha faqet)', !results.some((r) => r.name.startsWith('pa dalje anash ') && !r.pass));

    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(site, { waitUntil: 'networkidle0' });
    await page.tap('#burger'); await wait(300);
    const opened = await page.evaluate(() => ({ exp: document.getElementById('burger').getAttribute('aria-expanded'), vis: getComputedStyle(document.getElementById('links')).display }));
    check('butoni ☰ hap menunë', opened.exp === 'true' && opened.vis === 'flex', JSON.stringify(opened));
    await page.keyboard.press('Escape'); await wait(200);
    const closed = await page.$eval('#burger', (b) => b.getAttribute('aria-expanded'));
    check('Esc mbyll menunë', closed === 'false');
    await page.tap('#burger'); await wait(200);
    await page.tap('#links a[href="#menu"]'); await wait(300);
    const after = await page.evaluate(() => ({ hash: location.hash, exp: document.getElementById('burger').getAttribute('aria-expanded') }));
    check('lidhja në menunë e telefonit hap faqen dhe e mbyll menunë', after.hash === '#menu' && after.exp === 'false', JSON.stringify(after));
    await page.tap('#burger'); await wait(200);
    await page.tap('#links a[href="#menu"]'); await wait(300);
    check('menuja mbyllet kur prek faqen ku je tashmë', await page.$eval('#burger', (b) => b.getAttribute('aria-expanded')) === 'false');
    // sigurohu që menuja është e hapur, pavarësisht rezultatit të testit më lart
    if (await page.$eval('#burger', (b) => b.getAttribute('aria-expanded')) !== 'true') { await page.tap('#burger'); await wait(200); }
    await page.touchscreen.tap(200, 780); await wait(300);
    check('menuja mbyllet kur prek jashtë saj', await page.$eval('#burger', (b) => b.getAttribute('aria-expanded')) === 'false');

    // ---- Pa JavaScript ----
    // "Krijo kutinë": çdo shije mbush një rresht, kutia plot mbyllet vetë, mesazhi del i saktë
    await page.goto(site + '#krijo', { waitUntil: 'networkidle0' });
    const pick = async (nos) => { for (const no of nos) await page.$eval(`.kr-l[data-no="${no}"]`, (b) => b.click()); };
    const lidClosed = () => page.waitForFunction(() => !document.getElementById('kr-kapaku').hidden, { timeout: 5000 }).then(() => true, () => false);
    const boxState = () => page.evaluate(() => ({ rows: document.querySelectorAll('.kr-row').length, slices: document.querySelectorAll('.kr-row img:not(.wait)').length, msg: document.getElementById('kr-msg').textContent }));
    await pick(['16', '01']);
    await wait(1600);
    check('krijo kutinë: Box M nuk mbyllet me 2 shije', await page.$eval('#kr-kapaku', (l) => l.hidden) && await page.$eval('#kr-mbyll', (b) => b.disabled));
    await pick(['05', '07']);
    const shutM = await lidClosed(), m = await boxState();
    check('krijo kutinë: Box M merr vetëm 3 shije dhe mbyllet vetë', shutM && m.rows === 3 && m.slices === 15 && m.msg === 'Përshëndetje! Dua Box M me: 01 Oreo, 05 Bajame me karamel, 16 Lotus.', JSON.stringify(m));
    await page.$eval('#kr-hap', (b) => b.click());
    await page.$eval('.kr-row[aria-label$="Lotus"]', (b) => b.click());
    await page.$eval('input[name="kr-size"][value="L"]', (r) => r.click());
    await pick(['01', '18']);
    const shutL = await lidClosed(), l = await boxState();
    check('krijo kutinë: Box L merr 4 shije, me shije të përsëritur', shutL && l.rows === 4 && l.msg === 'Përshëndetje! Dua Box L me: 01 Oreo x2, 05 Bajame me karamel, 18 Bajame dhe boronicë e thatë.', JSON.stringify(l));
    await page.$eval('#kr-hap', (b) => b.click());
    await page.$eval('input[name="kr-size"][value="XL"]', (r) => r.click());
    await page.$eval('#kr-befaso', (b) => b.click());
    const shutXL = await lidClosed(), x = await boxState();
    check('krijo kutinë: "Më befaso" plotëson Box XL me 6 shije', shutXL && x.rows === 6 && x.slices === 24, JSON.stringify(x));

    // adresat e faqeve të hequra nuk prishen
    for (const gone of ['porosit', 'kutite']) {
      await page.goto(site + '#' + gone, { waitUntil: 'networkidle0' });
      const on = await page.$$eval('.view.on', (v) => v.map((e) => e.id).join());
      check(`lidhja e vjetër #${gone} çon te Krijo kutinë`, on === 'krijo', on);
    }

    const noJs = await browser.newPage();
    await noJs.setJavaScriptEnabled(false);
    await noJs.goto(site, { waitUntil: 'networkidle0' });
    const hiddenNoJs = await noJs.$$eval('.view', (v) => v.filter((x) => getComputedStyle(x).display === 'none').length);
    check('pa JavaScript të gjitha faqet janë të lexueshme', hiddenNoJs === 0, hiddenNoJs + ' të fshehura');
    await noJs.close();

    // ---- 404, robots, sitemap ----
    // (gabimi 404 më poshtë është i qëllimshëm, prandaj problemet e console mblidhen para tij)
    const real = [...problems];
    const r404 = await page.goto(site + 'faqe-qe-nuk-ekziston', { waitUntil: 'networkidle0' });
    const logo404 = await page.$eval('img', (i) => i.naturalWidth > 0).catch(() => false);
    check('faqja 404 shfaqet me stil dhe logo', r404.status() === 404 && logo404);
    for (const f of ['robots.txt', 'sitemap.xml', 'favicon-32.png', 'apple-touch-icon.png', 'img/og-image.jpg']) {
      const r = await page.goto(site + f);
      check(`${f} ekziston`, r.status() === 200);
    }

    check('asnjë kërkesë te palë të treta', external.size === 0, [...external].join(', '));
    check('pa gabime në console / CSP / rrjet', real.length === 0, real.slice(0, 5).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }

  const failed = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length - failed}/${results.length} kontrolle kaluan.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
