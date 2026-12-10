import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../public/samples');
mkdirSync(outDir, { recursive: true });

const STYLES = {
  'skin-fade': {
    title: 'Skin Fade',
    subtitle: 'Sharp Taper',
    bg: '#0e1a2b',
    accent: '#d0342c',
    hairPath: 'M140 120 C140 76, 174 58, 210 60 C248 62, 268 84, 266 116 C256 102, 232 96, 198 96 C170 96, 152 106, 140 120 Z',
    fadeLines: true,
  },
  undercut: {
    title: 'Undercut',
    subtitle: 'Disconnected Top',
    bg: '#17263d',
    accent: '#2a5ea8',
    hairPath: 'M132 112 C136 66, 178 48, 224 54 C258 58, 274 82, 266 110 C248 94, 212 88, 168 96 C150 100, 140 106, 132 112 Z',
    fadeLines: false,
  },
  'side-part': {
    title: 'Classic Side Part',
    subtitle: 'Scissor Finish',
    bg: '#1a2433',
    accent: '#c98a2c',
    hairPath: 'M142 122 C138 78, 166 56, 206 58 C244 60, 268 82, 264 122 C252 104, 234 94, 200 94 C172 94, 154 104, 142 122 Z',
    partLine: true,
  },
  pompadour: {
    title: 'Pompadour',
    subtitle: 'Swept Volume',
    bg: '#141e30',
    accent: '#d0342c',
    hairPath: 'M134 114 C128 54, 172 34, 226 44 C264 52, 276 80, 264 116 C250 96, 222 86, 186 90 C160 93, 144 102, 134 114 Z',
    fadeLines: true,
  },
  'crew-cut': {
    title: 'Crew Cut',
    subtitle: 'Neat &amp; Short',
    bg: '#1b2b42',
    accent: '#2e7d5b',
    hairPath: 'M146 118 C148 82, 174 66, 206 66 C238 66, 262 84, 260 118 C248 106, 230 100, 204 100 C178 100, 158 106, 146 118 Z',
    fadeLines: true,
  },
  'buzz-cut': {
    title: 'Buzz Cut',
    subtitle: 'Even Clipper',
    bg: '#222f42',
    accent: '#5f6e84',
    hairPath: 'M148 122 C152 88, 176 74, 204 74 C232 74, 256 88, 258 122 C246 112, 228 106, 204 106 C180 106, 160 112, 148 122 Z',
    fadeLines: false,
  },
};

const BARBER_PORTFOLIOS = [
  { id: 1, tag: 'Somchai', tint: '#d0342c', skills: ['skin-fade', 'undercut', 'side-part', 'pompadour', 'crew-cut', 'buzz-cut'] },
  { id: 2, tag: 'Niran', tint: '#2a5ea8', skills: ['skin-fade', 'undercut', 'pompadour', 'crew-cut'] },
  { id: 3, tag: 'Anan', tint: '#2e7d5b', skills: ['side-part', 'crew-cut', 'buzz-cut'] },
  { id: 4, tag: 'Preecha', tint: '#b8741e', skills: ['skin-fade'] },
];

function renderSvg(slug, badge = null, badgeColor = null) {
  const s = STYLES[slug];
  const accent = badgeColor || s.accent;
  const fadeMarks = s.fadeLines
    ? `<line x1="152" y1="132" x2="170" y2="132" stroke="#94a3b8" stroke-width="2" stroke-dasharray="3 3"/>
       <line x1="236" y1="132" x2="254" y2="132" stroke="#94a3b8" stroke-width="2" stroke-dasharray="3 3"/>`
    : '';
  const partMark = s.partLine
    ? `<path d="M174 66 Q188 80 184 96" fill="none" stroke="#f2f4f6" stroke-width="2.5" stroke-linecap="round"/>`
    : '';
  const badgeMarkup = badge
    ? `<rect x="20" y="20" width="118" height="28" rx="14" fill="${accent}"/>
       <text x="79" y="39" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#ffffff">By ${badge}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300" role="img" aria-label="${s.title}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${s.bg}"/>
      <stop offset="100%" stop-color="#0a1220"/>
    </linearGradient>
  </defs>
  <rect width="400" height="300" fill="url(#bg)"/>
  <rect x="0" y="0" width="400" height="8" fill="${accent}"/>
  <circle cx="330" cy="66" r="54" fill="${accent}" opacity="0.14"/>
  <circle cx="72" cy="236" r="68" fill="#ffffff" opacity="0.04"/>
  ${badgeMarkup}
  <!-- Stylized head silhouette -->
  <ellipse cx="204" cy="146" rx="54" ry="62" fill="#e8ebef"/>
  <rect x="184" y="196" width="40" height="30" rx="10" fill="#d5dae1"/>
  <path d="M142 232 C154 208, 254 208, 266 232 L266 246 L142 246 Z" fill="${accent}" opacity="0.9"/>
  <!-- Haircut shape -->
  <path d="${s.hairPath}" fill="#0e1a2b"/>
  ${fadeMarks}
  ${partMark}
  <!-- Caption bar -->
  <rect x="0" y="242" width="400" height="58" fill="#0a1220" opacity="0.88"/>
  <text x="24" y="270" font-family="system-ui, sans-serif" font-size="20" font-weight="700" fill="#ffffff">${s.title}</text>
  <text x="24" y="289" font-family="system-ui, sans-serif" font-size="13" fill="#b3bcc8">${s.subtitle}</text>
  <g transform="translate(348,256)" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.8">
    <circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6L20 18M8.6 16.4L20 6"/>
  </g>
</svg>
`;
}

let count = 0;
for (const slug of Object.keys(STYLES)) {
  writeFileSync(resolve(outDir, `${slug}.svg`), renderSvg(slug), 'utf8');
  count++;
}
for (const b of BARBER_PORTFOLIOS) {
  for (const slug of b.skills) {
    writeFileSync(resolve(outDir, `portfolio-b${b.id}-${slug}.svg`), renderSvg(slug, b.tag, b.tint), 'utf8');
    count++;
  }
}

console.log(`Generated ${count} sample SVG files in ${outDir}`);
