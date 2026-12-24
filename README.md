# B Sweet — website

Live: https://enireida.github.io/bsweet-website/

Website statik për B Sweet (llokum artizanal). Porositë bëhen në DM në Instagram ose me telefon. Website-i nuk merr porosi, pagesa apo të dhëna personale.

## Arkitektura

```
index.html        faqja e vetme; 4 "faqe" (views): #home, #menu, #krijo, #kontakt (#porosit dhe #kutite ridrejtohen te #krijo)
404.html          faqja e gabimit (GitHub Pages e shfaq vetë)
css/style.css     të gjitha stilet (fontet → tokens → bazë → header → views → seksione → telefon)
js/boot.js        1 rresht në <head>: shënon që JS punon (klasa .js)
js/main.js        navigimi me hash dhe menuja në telefon
img/              imazhet e optimizuara që publikohen (WebP + JPEG si rezervë)
fonts/            Cormorant Garamond dhe Jost (woff2) me licencat OFL
tests/smoke.js    testet automatike
package.json      vetëm për testet (puppeteer-core); faqja vetë nuk ka varësi
.github/workflows/tests.yml   nis testet në GitHub pas çdo push-i
robots.txt, sitemap.xml, favicon-32.png, apple-touch-icon.png
_burime/          origjinalet e imazheve (NUK publikohen, janë në .gitignore)
```

**Pse statik, pa framework dhe pa backend:** website-i shfaq vetëm informacion. Nuk ka formularë, llogari, databazë apo pagesa. Një faqe statike nuk ka server për t'u sulmuar, nuk ka çfarë të vjedhë dhe nuk ka varësi që duhen përditësuar. Hostimi është falas. React, build tools apo TypeScript do të shtonin kompleksitet pa asnjë përfitim këtu.

**Lidhjet e Instagram-it:** çdo buton që thotë "DM" hap `https://ig.me/m/bsweet.al`, lidhjen zyrtare të Instagram-it që hap direkt bisedën. "Hap Instagram-in" dhe JSON-LD tregojnë profilin.

**Navigimi:** `main.js` lexon `location.hash` dhe e krahason me një listë të mbyllur faqesh (`VIEWS`). Çdo vlerë tjetër çon te Kreu. Kodi nuk shkruan kurrë HTML nga hash-i dhe nuk përdor `innerHTML`.

**Pa JavaScript:** CSS-ja i fsheh faqet vetëm kur `<html>` ka klasën `js`. Nëse JS nuk ngarkohet, të gjitha faqet shfaqen njëra pas tjetrës dhe lidhjet e menusë bëhen lidhje brenda faqes.

## Siguria — çfarë është verifikuar

| Rreziku | Gjendja |
|---|---|
| SQL injection, CSRF, SSRF, sesione, cookies, autentikim, upload, rate limiting | **Nuk aplikohen.** Nuk ka server, formular, databazë apo login. Nëse shtohet ndonjëherë një formular porosie, duhet backend me validim, rate limiting dhe mbrojtje CSRF. Ky është vendim më vete. |
| XSS | Pa input nga përdoruesi dhe pa `innerHTML`. Hash-i kontrollohet me listë të lejuar. CSP bllokon çdo script inline ose të huaj. E testuar me `#<img src=x onerror=...>`. |
| Content-Security-Policy | Në `<meta>`: `default-src 'none'`; script, stile, fonte dhe foto vetëm nga i njëjti domain. `form-action 'none'`, `object-src 'none'`, `base-uri 'none'`. Asnjë atribut `style=` ose script inline. |
| HTTPS | GitHub Pages: HTTPS i detyruar (`https_enforced: true`), HTTP → 301. HSTS dërgohet nga github.io. |
| Lidhjet e jashtme | `rel="noopener noreferrer"` te të gjitha lidhjet `target="_blank"`. |
| Sekrete / çelësa API | Nuk ka asnjë. Repo dhe historiku u kontrolluan. Commit-et përdorin email-in noreply të GitHub. |
| Metadata e fotove | Asnjë foto nuk ka EXIF/GPS. Imazhet rikodohen pa metadata, që të mos zbulohet vendndodhja. |
| Varësi | 0 varësi në website dhe 0 kërkesa te palë të treta (kontrollohet në teste). `puppeteer-core` përdoret vetëm për testet, me version të fiksuar në `package-lock.json`. Veprimet e GitHub Actions janë të fiksuara me SHA. |

**Kufizim i njohur:** GitHub Pages nuk lejon header-a HTTP të personalizuar. Prandaj nuk mund të vendosen `X-Frame-Options`/`frame-ancestors` (kundër clickjacking), `X-Content-Type-Options` dhe `Permissions-Policy`. Rreziku është i ulët, sepse faqja nuk ka veprime që mund të keqpërdoren me clickjacking (pa login, pa butona që ndryshojnë diçka). Nëse duhen patjetër, website-i mund të kalojë te Cloudflare Pages ose Netlify, që i lejojnë falas (`_headers`).

## Performanca

- Imazhet: nga ~7 MB (PNG) në ~0.8 MB gjithsej. Fotot e shijeve janë 760 px, kutitë 640 px, në WebP me JPEG progresiv si rezervë (`<picture>`). `og-image.jpg` mbetet JPEG për rrjetet sociale.
- Vetëm foto e Kreut ngarkohet menjëherë (`preload` + `fetchpriority="high"`). Të tjerat kanë `loading="lazy"`.
- Çdo `<img>` ka `width`/`height`, kështu faqja nuk "kërcen" (CLS ≈ 0.006 në test).
- Pa framework; JS-ja ka ~2 KB.

## SEO dhe aksesueshmëria

- `title`, `description`, canonical, Open Graph (foto 1200×630 për ndarje në rrjete sociale), `robots.txt`, `sitemap.xml`.
- Të dhëna të strukturuara JSON-LD (`Organization`: emri, telefoni, Instagram). Pa adresë, sipas rregullit të biznesit.
- Një `<h1>`, pastaj `<h2>` për faqet dhe `<h3>`/`<h4>` për shijet dhe kutitë. Elementet `nav`, `main`, `ol`/`ul` janë semantike.
- Lidhja "Kalo te përmbajtja", fokus i dukshëm me tastierë, `aria-current` në menu, `aria-expanded` te butoni ☰, Esc mbyll menunë. Pas çdo navigimi fokusi kalon te titulli i faqes.
- Përshkrime `alt` për çdo foto produkti. Fotot dekorative kanë `alt=""`.
- `prefers-reduced-motion` i ndalon animacionet.
- Kontrasti i tekstit plotëson WCAG AA dhe kontrollohet automatikisht në teste. Ari i brendit (`--gold` #B08A4F) përdoret për vija, kufij dhe sfonde. Për tekst përdoren dy nuanca pak më të errëta: `--gold-text` #866632 (4.65:1) për tekstin e vogël dhe `--gold-large` #9A7843 (3.58:1) për titujt e mëdhenj. Butonat e artë kanë tekst kafe (5.1:1).

## Testet

```powershell
npm ci
$env:BROWSER_EXE="<rruga te chrome.exe>"
npm test
```

Testet nisen edhe vetë në GitHub pas çdo push-i (skeda *Actions*). GitHub Pages publikon pavarësisht rezultatit, prandaj nisi testet edhe para push-it.

45 kontrolle: fontet dhe fotot nga vetë website-i, asnjë kërkesë te palë të treta, nivelet e titujve, alergjenët për çdo shije, lidhjet e DM-së, kontrasti i tekstit, stili i njëjtë i etiketave, lidhja "Kalo te përmbajtja", mbyllja e menusë në telefon, çdo faqe shfaqet e vetme, imazhet ngarkohen, lidhjet kanë destinacion, CSP, pa gabime në console, XSS te hash-i, navigimi, fokusi, menuja në telefon dhe tastiera, fallback pa JS, pa dalje anash në 360–1440 px, 404, robots, sitemap dhe ikonat.

## Publikimi

Çdo `git push` në `main` e publikon automatikisht (GitHub Pages, rreth 1 minutë). Commit-et duhet të përdorin email-in noreply të GitHub, sepse llogaria i bllokon push-et me email personal:

```powershell
git -c user.email="170094959+Enireida@users.noreply.github.com" commit -m "..."
```

## Si të shtosh një shije të re

1. Ruaj foton origjinale te `_burime/`, pastaj krijo `img/shija-<emri>.jpg` dhe `img/shija-<emri>.webp`: 760×760, pa metadata.
2. Kopjo një `<li class="row">` te `#menu` në `index.html`. Ndrysho numrin, emrin, përshkrimin, rreshtin e alergjenëve (`Përmban: …`, vetëm nga etiketa e furnitorit), `srcset`, `src` dhe `alt`.
3. Nise `npm test`, pastaj bëj push.
