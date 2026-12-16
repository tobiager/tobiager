// Draws the hero, social buttons and stack into assets/. Run `npm run static` after editing them.
import fs from 'node:fs';
import path from 'node:path';
import subsetFont from 'subset-font';
import * as brands from 'simple-icons';
import { faLinkedinIn } from '@fortawesome/free-brands-svg-icons';
import { hero, socials, stack } from '../profile.config.mjs';
import { ROOT, SANS, MONO, themes, asset, escapeXml, fontFaces, icon, outArrow, panel, round, save, svg } from './svg.mjs';

// ---- fonts and icons ----

const geist = (file) => fs.readFileSync(path.join(ROOT, 'node_modules/geist/dist/fonts', file));
const sources = {
  regular: ['geist-400.woff2', geist('geist-sans/Geist-Regular.woff2')],
  bold: ['geist-600.woff2', geist('geist-sans/Geist-SemiBold.woff2')],
  mono: ['geist-mono-400.woff2', geist('geist-mono/GeistMono-Regular.woff2')],
};
const subset = (font, text) => subsetFont(font, text, { targetFormat: 'woff2' });

// The daily Action uses these: printable ASCII plus Spanish letters and a few symbols.
const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + 'áéíóúñÁÉÍÓÚÑü¿¡·…–—’#';
fs.mkdirSync(asset('fonts'), { recursive: true });
for (const [file, font] of Object.values(sources)) fs.writeFileSync(asset('fonts', file), await subset(font, latin));

fs.mkdirSync(asset('icons'), { recursive: true });
const saveIcon = (name, w, h, inner) =>
  fs.writeFileSync(asset('icons', `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${inner}</svg>\n`);
const bySlug = Object.fromEntries(Object.values(brands).map((b) => [b.slug, b]));
const [lw, lh, , , lpath] = faLinkedinIn.icon;
saveIcon('linkedin', lw, lh, `<path d="${lpath}"/>`);
saveIcon('globe', 24, 24, '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.2" ry="10"/><path d="M2 12h20"/></g>');
for (const name of ['github', ...socials.map((s) => s.icon), ...stack.map((s) => s.icon)]) {
  if (name === 'linkedin' || name === 'globe') continue;
  if (!bySlug[name]) throw new Error(`Icon "${name}" is not in simple-icons.`);
  saveIcon(name, 24, 24, `<path d="${bySlug[name].path}"/>`);
}

// Each static SVG only carries the letters it uses.
async function slim(text) {
  const out = {};
  for (const [name, [, font]] of Object.entries(sources)) out[name] = await subset(font, `${text} `);
  return out;
}

// ---- hero ----

function typedRoles(x, y, size) {
  const char = size * 0.6; // Geist Mono advance width
  const steps = [[0, 0]];
  const perRole = [];
  let clock = 0.5;
  for (const role of hero.roles) {
    const n = [...role].length;
    const own = [[0, 0]];
    const at = (time, count) => { own.push([time, count]); steps.push([time, count]); };
    for (let i = 1; i <= n; i++) at(clock + i * 0.06, i);
    clock += n * 0.06 + 2;
    for (let i = n - 1; i >= 0; i--) at(clock + (n - i) * 0.025, i);
    clock += n * 0.025 + 0.4;
    perRole.push([role, own]);
  }
  const animate = (attr, frames, value) =>
    `<animate attributeName="${attr}" dur="${clock.toFixed(2)}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${frames.map(([s]) => (s / clock).toFixed(4)).join(';')}" values="${frames.map(([, n]) => round(value(n))).join(';')}"/>`;
  const defs = perRole.map(([, frames], i) =>
    `<clipPath id="r${i}"><rect x="${x}" y="${y - size}" width="0" height="${size * 1.5}">${animate('width', frames, (n) => n * char)}</rect></clipPath>`).join('');
  const body = `<g class="moving">${perRole.map(([role], i) =>
    `<text x="${x}" y="${y}" class="role" clip-path="url(#r${i})">${escapeXml(role)}</text>`).join('')}
<rect class="caret" y="${y - size + 3}" width="10" height="${size + 2}" x="${x}">${animate('x', steps, (n) => x + n * char + 1)}</rect></g>
<text x="${x}" y="${y}" class="role still">${escapeXml(hero.roles[0])}</text>`;
  return { defs, body };
}

// A tactics board: the left back overlaps down the wing, crosses, and someone heads it in.
function pitch(t) {
  const run = 'M496 26 C 600 14, 700 20, 786 27';
  const cross = 'C 800 60, 780 120, 752 150';
  const header = 'L 838 128';
  return `<g fill="none" stroke="${t.line}" stroke-width="1.5">
<path d="M840 46H704V254H840M840 100H790V200H840M704 108A58 58 0 0 0 704 192"/>
<path d="M826 1A14 14 0 0 0 839 15M826 299A14 14 0 0 1 839 285"/></g>
<g fill="none" stroke="${t.accent}" stroke-width="1.5" stroke-linecap="round" opacity=".55">
<path d="${run}" stroke-dasharray="1 6"/><path d="M786 27 ${cross}" stroke-dasharray="7 6"/><path d="M752 150 ${header}" stroke-dasharray="7 6"/></g>
<circle cx="496" cy="26" r="4" fill="none" stroke="${t.accent}" stroke-width="1.5" opacity=".8"/>
<circle cx="752" cy="150" r="4" fill="${t.card}" stroke="${t.accent}" stroke-width="1.5" opacity=".8"/>
<circle class="moving" r="4.5" fill="${t.accent}"><animateMotion dur="6s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0.567;0.567;0.827;1;1" keyTimes="0;.4;.44;.6;.68;1" path="${run} ${cross} ${header}"/>
<animate attributeName="opacity" dur="6s" repeatCount="indefinite" keyTimes="0;.04;.68;.76;1" values="0;1;1;0;0"/></circle>`;
}

function drawHero(t, subsets) {
  const photo = fs.readFileSync(asset('photo.jpg')).toString('base64');
  const typed = typedRoles(286, 176, 20);
  return svg({
    width: 840, height: 300,
    label: `${hero.name}. ${hero.roles[0]}. ${hero.tagline}`,
    css: `${fontFaces(['regular', 'bold', 'mono'], subsets)}
.name{font:600 52px ${SANS};letter-spacing:-2px;fill:${t.text}}
.role{font:400 20px ${MONO};fill:${t.text};white-space:pre}
.sign{font:400 20px ${MONO};fill:${t.dim}}
.tag{font:400 16px ${SANS};fill:${t.soft}}
.caret{fill:${t.accent};animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}`,
    defs: `${typed.defs}<clipPath id="photo"><rect x="48" y="62" width="176" height="176" rx="4"/></clipPath><clipPath id="edge"><rect x="1" y="1" width="838" height="298" rx="11"/></clipPath>
<radialGradient id="glow"><stop stop-color="${t.accent}" stop-opacity=".16"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></radialGradient>`,
    body: `${panel(t, 840, 300)}
<g clip-path="url(#edge)"><circle cx="136" cy="150" r="190" fill="url(#glow)"/>${pitch(t)}</g>
<image href="data:image/jpeg;base64,${photo}" x="48" y="62" width="176" height="176" clip-path="url(#photo)"/>
<path d="M40 78V54H64M208 54H232V78M232 222V246H208M64 246H40V222" fill="none" stroke="${t.accent}" stroke-width="2"/>
<text x="259" y="124" class="name">${escapeXml(hero.name)}</text>
<text x="262" y="176" class="sign">&gt;</text>${typed.body}
<text x="262" y="220" class="tag">${escapeXml(hero.tagline)}</text>`,
  });
}

// ---- social buttons and stack ----

const drawSocial = (t, subsets, { icon: name, label }) => svg({
  width: 160, height: 44, label,
  css: `${fontFaces(['bold'], subsets)}text{font:600 14px ${SANS};fill:${t.text}}`,
  body: `${panel(t, 160, 44, 10)}${icon(name, 16, 14, 16, t.text)}<text x="42" y="27">${escapeXml(label)}</text>${outArrow(134, 18, t.dim)}`,
});

function drawStack(t, subsets) {
  const gap = 8, w = (840 - gap * (stack.length - 1)) / stack.length;
  return svg({
    width: 840, height: 98,
    label: `Stack: ${stack.map((s) => s.label).join(', ')}`,
    css: `${fontFaces(['regular'], subsets)}text{font:400 13px ${SANS};fill:${t.soft};text-anchor:middle}`,
    body: stack.map((s, i) => {
      const x = i * (w + gap);
      return `<g class="in" style="animation-delay:${round(i * 0.05 + 0.04)}s"><rect x="${x + 0.5}" y=".5" width="${w - 1}" height="97" rx="12" fill="${t.raised}" stroke="${t.line}"/>${icon(s.icon, x + w / 2 - 14, 20, 28, t.text)}<text x="${x + w / 2}" y="78">${escapeXml(s.label)}</text></g>`;
    }).join(''),
  });
}

const heroFonts = await slim(hero.name + hero.tagline + hero.roles.join('') + '>');
const stackFonts = await slim(stack.map((s) => s.label).join(''));
for (const t of themes) {
  save(asset(`hero-${t.id}.svg`), drawHero(t, heroFonts));
  save(asset(`stack-${t.id}.svg`), drawStack(t, stackFonts));
  for (const s of socials) save(asset('social', `${s.label.toLowerCase()}-${t.id}.svg`), drawSocial(t, await slim(s.label), s));
}
