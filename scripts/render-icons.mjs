// Draws the app icon, Android adaptive layers, splash marks and favicon from one SVG motif, and
// renders them to PNG with headless Chrome (no image dependency in the project).
//   node scripts/render-icons.mjs [path-to-chrome]
// The SVGs are written to assets/brand/ (the editable source), the PNGs to assets/images/.
// Third-party sign-in marks in assets/brand/vendor/ are the providers' own files: they are only
// rendered, never redrawn.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const chrome = process.argv[2] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// From src/theme/tokens.ts: wall, ink, then accent, fine, disliked and outline. app.json's splash
// and Android icon backgrounds match `paper`.
const light = {
  paper: '#F6E9F0',
  ink: '#2B1233',
  spines: ['#B51F63', '#7443B5', '#3F6699', '#8E6C91'],
};
const dark = {
  paper: '#1B1220',
  ink: '#F7EEF4',
  spines: ['#FF9EC2', '#C9A3F0', '#7FA6D9', '#8C7593'],
};

// Three spines standing on a shelf and a fourth leaning back against them, on a 1024 grid,
// centered on 512.
function motif({ paper, ink, spines }, { bands = true } = {}) {
  const base = 744;
  const books = [
    { x: 252, w: 104, h: 404 },
    { x: 370, w: 116, h: 484 },
    { x: 500, w: 96, h: 364 },
  ];
  const band = (x, y, w) =>
    bands
      ? `<rect x="${x + 14}" y="${y}" width="${w - 28}" height="14" rx="4" fill="${paper}" opacity="0.38"/>`
      : '';
  const upright = books
    .map(
      (b, i) => `<g>
    <rect x="${b.x}" y="${base - b.h}" width="${b.w}" height="${b.h}" rx="14" fill="${spines[i]}"/>
    ${band(b.x, base - b.h + 44, b.w)}${band(b.x, base - 70, b.w)}
  </g>`,
    )
    .join('\n  ');
  // The leaning book stands on its bottom-left corner and tips back until its left edge rests on
  // the third book's top corner.
  const lean = { x: 675, w: 98, h: 430 };
  const leaning = `<g transform="rotate(-12 ${lean.x} ${base})">
    <rect x="${lean.x}" y="${base - lean.h}" width="${lean.w}" height="${lean.h}" rx="14" fill="${spines[3]}"/>
    ${band(lean.x, base - lean.h + 44, lean.w)}${band(lean.x, base - 70, lean.w)}
  </g>`;
  const shelf = `<rect x="228" y="${base}" width="567" height="26" rx="13" fill="${ink}"/>`;
  return `${upright}\n  ${leaning}\n  ${shelf}`;
}

// scale shrinks the motif around the center (Android's adaptive safe zone, splash padding).
function svg(content, { background = null, scale = 1, size = 1024, rounded = 0 } = {}) {
  const offset = (1024 * (1 - scale)) / 2;
  const bg = background
    ? `<rect width="1024" height="1024" rx="${rounded}" fill="${background}"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  ${bg}
  <g transform="translate(${offset} ${offset}) scale(${scale})">
  ${content}
  </g>
</svg>
`;
}

const mono = { ink: '#000000', spines: ['#000000', '#000000', '#000000', '#000000'] };
const outputs = [
  // App icon (iOS and the web manifest): full bleed, the OS rounds the corners.
  { name: 'icon', size: 1024, svg: svg(motif(light), { background: light.paper }) },
  // Android adaptive icon: the foreground must stay inside the central 66% circle.
  { name: 'android-icon-foreground', size: 1024, svg: svg(motif(light), { scale: 0.85 }) },
  { name: 'android-icon-background', size: 1024, svg: svg('', { background: light.paper }) },
  {
    name: 'android-icon-monochrome',
    size: 1024,
    svg: svg(motif(mono, { bands: false }), { scale: 0.85 }),
  },
  // Splash marks, on the splash background color of each scheme.
  { name: 'splash-icon', size: 512, svg: svg(motif(light), { size: 512 }) },
  { name: 'splash-icon-dark', size: 512, svg: svg(motif(dark), { size: 512 }) },
  // Favicon: small, so a rounded paper tile and no bands.
  {
    name: 'favicon',
    size: 96,
    svg: svg(motif(light, { bands: false }), { background: light.paper, rounded: 180, size: 96 }),
  },
];

// Sign-in marks at 3x their 20pt button size.
const marks = [{ name: 'google-g', size: 60 }];

function render(work, name, size, source) {
  const page = join(work, `${name}.html`);
  writeFileSync(
    page,
    `<html><body style="margin:0;background:transparent">${source.replace(/<svg width="\d+" height="\d+"/, `<svg width="${size}" height="${size}"`)}</body></html>`,
  );
  execFileSync(
    chrome,
    [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${join(root, 'assets/images', `${name}.png`)}`,
      `file://${page}`,
    ],
    { stdio: 'ignore' },
  );
  console.log(`assets/images/${name}.png (${size}px)`);
}

const work = mkdtempSync(join(tmpdir(), 'icons-'));
try {
  for (const { name, size, svg: source } of outputs) {
    writeFileSync(join(root, 'assets/brand', `${name}.svg`), source);
    render(work, name, size, source);
  }
  for (const { name, size } of marks) {
    render(
      work,
      name,
      size,
      readFileSync(join(root, 'assets/brand/vendor', `${name}.svg`), 'utf8'),
    );
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
