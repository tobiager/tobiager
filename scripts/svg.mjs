// Helpers shared by build-static.mjs and build-live.mjs. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { accent } from '../profile.config.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const asset = (...parts) => path.join(ROOT, 'assets', ...parts);

export const themes = [
  {
    id: 'dark', accent: accent.dark,
    card: '#0a0a0a', raised: '#121212', line: '#262626', text: '#ededed', soft: '#a1a1a1', dim: '#7d7d7d',
    grass: ['#0f1f17', '#173024'], chalk: '#4a6f5c',
    // Contribution levels 1-4, as [top, left, right] faces.
    blocks: [
      ['#10452d', '#0a2d1d', '#0d3825'],
      ['#0b7a49', '#075032', '#09653d'],
      ['#05b262', '#037541', '#049452'],
      ['#00e676', '#009a4f', '#00bf62'],
    ],
  },
  {
    id: 'light', accent: accent.light,
    card: '#ffffff', raised: '#fafafa', line: '#e2e2e2', text: '#0a0a0a', soft: '#5c5c5c', dim: '#757575',
    grass: ['#f0f7f2', '#e4f0e8'], chalk: '#a9c9b6',
    blocks: [
      ['#bfe8d0', '#97cdb0', '#abdac0'],
      ['#79cf9f', '#55aa7c', '#67bd8e'],
      ['#2fae6c', '#1f8450', '#27995e'],
      ['#00894a', '#005c31', '#00733e'],
    ],
  },
];

export const SANS = "Geist,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
export const MONO = "'Geist Mono',ui-monospace,Menlo,Consolas,monospace";

const fonts = {
  regular: ['Geist', 400, 'geist-400.woff2'],
  bold: ['Geist', 600, 'geist-600.woff2'],
  mono: ['Geist Mono', 400, 'geist-mono-400.woff2'],
};

// Images on GitHub cannot load external files, so fonts travel inside each SVG.
export function fontFaces(names, subsets = {}) {
  return names.map((name) => {
    const [family, weight, file] = fonts[name];
    const data = (subsets[name] ?? fs.readFileSync(asset('fonts', file))).toString('base64');
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data})}`;
  }).join('');
}

export const escapeXml = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const round = (n) => Math.round(n * 10) / 10;

export const compact = (n) =>
  n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.0', '')}k`;

const motion = `
.in{opacity:0;animation:in .6s ease-out forwards}
@keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.still{display:none}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.in{opacity:1}.moving{display:none}.still{display:inline}}`;

export function svg({ width, height, label, css, defs = '', body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(label)}"><style>${css}${motion}</style><defs>${defs}</defs>${body}</svg>\n`;
}

export const panel = (t, w, h, r = 12) =>
  `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${r}" fill="${t.card}" stroke="${t.line}"/>`;

export function icon(name, x, y, size, color) {
  const file = fs.readFileSync(asset('icons', `${name}.svg`), 'utf8');
  const [w, h] = file.match(/viewBox="0 0 (\S+) ([^"]+)"/).slice(1).map(Number);
  const inner = file.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
  const k = size / Math.max(w, h);
  return `<g transform="translate(${round(x + (size - w * k) / 2)} ${round(y + (size - h * k) / 2)}) scale(${k.toFixed(4)})" fill="${color}" color="${color}">${inner}</g>`;
}

export const outArrow = (x, y, color) =>
  `<path d="M${x} ${y + 8}l8-8m-6.5 0h6.5v6.5" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;

export function save(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  console.log(`${(content.length / 1024).toFixed(0).padStart(4)} KB  ${path.relative(ROOT, file)}`);
}
