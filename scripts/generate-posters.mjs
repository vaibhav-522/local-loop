/**
 * Generates local SVG poster art for every seed event + category placeholders.
 * Run: node scripts/generate-posters.mjs
 * Output: public/images/events/<slug>.svg, public/images/placeholders/<slug>.svg
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const eventsDir = join(root, 'public', 'images', 'events');
const placeholdersDir = join(root, 'public', 'images', 'placeholders');
mkdirSync(eventsDir, { recursive: true });
mkdirSync(placeholdersDir, { recursive: true });

const P = {
  music: ['#312e81', '#7c3aed', '#db2777'],
  comedy: ['#7c2d12', '#ea580c', '#facc15'],
  food: ['#7f1d1d', '#dc2626', '#f59e0b'],
  art: ['#164e63', '#0891b2', '#f472b6'],
  network: ['#0f172a', '#334155', '#38bdf8'],
  college: ['#065f46', '#059669', '#fde047'],
  sport: ['#064e3b', '#10b981', '#a3e635'],
  film: ['#1e1b4b', '#4338ca', '#f97316'],
  night: ['#2e1065', '#9333ea', '#22d3ee'],
  culture: ['#4a044e', '#a21caf', '#fda4af'],
};

/** XML-escape text/attributes for safe SVG output. */
const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Simple category glyph paths on a 100×100 viewbox */
const GLYPHS = {
  music: 'M30 70a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-20V25l35-10v35m0-10a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  comedy: 'M25 40a25 25 0 1 0 50 0 25 25 0 0 0-50 0zm10 8c3 6 12 6 15 0M38 36h.1M62 36h.1M50 65v15M35 80h30',
  food: 'M30 20v25a8 8 0 0 0 16 0V20m-8 0v60M70 20c-6 0-10 12-10 25s4 15 10 15v20',
  art: 'M25 75 75 25M25 25l50 50M50 20a30 30 0 1 0 0 60 30 30 0 0 0 0-60zm0 12a18 18 0 1 1 0 36 18 18 0 0 1 0-36z',
  network: 'M50 25a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM25 65a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm50 0a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM50 41 30 65m20-24 20 24',
  college: 'M15 45 50 30l35 15-35 15-35-15zm15 8v18c8 8 32 8 40 0V53M85 45v22',
  sport: 'M50 20a30 30 0 1 0 0 60 30 30 0 0 0 0-60zm0 12c-8 6-8 30 0 36m0-36c8 6 8 30 0 36M22 50h56M28 32c14 10 30 10 44 0M28 68c14-10 30-10 44 0',
  film: 'M25 30h50v45H25zM25 40h50M25 65h50M38 30v10M62 30v10M38 65v10M62 65v10',
  night: 'M35 25 65 50 35 75V25zm30 0h12v50H65',
  culture: 'M50 18c10 12 22 20 22 35a22 22 0 1 1-44 0c0-15 12-23 22-35zm0 18c-5 7-9 12-9 20a9 9 0 0 0 18 0c0-8-4-13-9-20z',
};

const events = [
  ['monsoon-music-fest-2026', 'Monsoon Music Fest', 'Live Music', 'music', 'Pune · 12 Dec 2026'],
  ['comedy-chaos-night', 'Comedy Chaos Night', 'Comedy', 'comedy', 'Mumbai · 5 Dec 2026'],
  ['pune-street-food-carnival', 'Pune Street Food Carnival', 'Food & Drink', 'food', 'Pune · 20 Dec 2026'],
  ['abstract-art-lab', 'Abstract Art Lab', 'Art & Workshops', 'art', 'Pune · 29 Nov 2026'],
  ['founders-funders-mixer', 'Founders & Funders Mixer', 'Networking', 'network', 'Mumbai · 3 Dec 2026'],
  ['campus-cult-night', 'Campus Cult Night', 'College & Campus', 'college', 'Pune · 14 Dec 2026'],
  ['sunset-yoga-by-the-sea', 'Sunset Yoga by the Sea', 'Sports & Fitness', 'sport', 'Mumbai · 30 Nov 2026'],
  ['indie-film-screening', 'Indie Film Screening', 'Film & Theatre', 'film', 'Pune · 6 Dec 2026'],
  ['bollywood-trivia-night', 'Bollywood Trivia Night', 'Nightlife & Parties', 'night', 'Mumbai · 11 Dec 2026'],
  ['mahalaxmi-10k-run', 'Mahalaxmi 10K Run', 'Sports & Fitness', 'sport', 'Mumbai · 21 Dec 2026'],
  ['ceramics-for-beginners', 'Ceramics for Beginners', 'Art & Workshops', 'art', 'Pune · 7 Dec 2026'],
  ['pune-tech-summit-2026', 'Pune Tech Summit 2026', 'Networking', 'network', 'Pune · 17 Jan 2027'],
  ['standup-open-mic-night', 'Stand-Up Open Mic Night', 'Comedy', 'comedy', 'Pune · 2 Dec 2026'],
  ['jazz-by-the-bay', 'Jazz by the Bay', 'Live Music', 'music', 'Mumbai · 19 Dec 2026'],
  ['diwali-food-walk', 'Diwali Food Walk', 'Food & Drink', 'food', 'Mumbai · 9 Dec 2026'],
  ['kathak-fusion-evening', 'Kathak Fusion Evening', 'Film & Theatre', 'culture', 'Pune · 26 Dec 2026'],
  ['bandra-night-market', 'Bandra Night Market', 'Food & Drink', 'food', 'Mumbai · 27 Dec 2026'],
  ['pune-book-swap-meet', 'Pune Book Swap Meet', 'Art & Workshops', 'art', 'Pune · 3 Jan 2027'],
  ['startup-pitch-night', 'Startup Pitch Night', 'Networking', 'network', 'Mumbai · 15 Jan 2027'],
  ['neon-rave-after-dark', 'Neon Rave After Dark', 'Nightlife & Parties', 'night', 'Pune · 24 Dec 2026'],
  ['q1-founders-brunch', 'Q1 Founders Brunch', 'Networking', 'network', 'Pune · 10 Jan 2027'],
  ['git-your-first-commit', 'Git Your First Commit', 'College & Campus', 'college', 'Pune · past'],
  ['street-food-night-walk', 'Street Food Night Walk', 'Food & Drink', 'food', 'Mumbai · past'],
];

function poster(slug, title, category, paletteKey, meta) {
  const [c1, c2, c3] = P[paletteKey] ?? P.network;
  const glyph = GLYPHS[paletteKey] ?? GLYPHS.network;
  const words = title.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 16) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  const startY = 470 - (lines.length - 1) * 44;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" role="img" aria-label="${esc(title)} poster">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="0.6" stop-color="${c2}"/>
      <stop offset="1" stop-color="${c3}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.8" cy="0.2" r="0.9">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <circle cx="1050" cy="520" r="220" fill="#ffffff" opacity="0.08"/>
  <circle cx="120" cy="90" r="140" fill="#000000" opacity="0.12"/>
  <path d="M0 540 Q 300 470 600 540 T 1200 540 V630 H0 Z" fill="#000000" opacity="0.18"/>
  <g transform="translate(940,80) scale(1.6)" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.9">
    <path d="${glyph}"/>
  </g>
  <rect x="64" y="64" rx="999" ry="999" width="210" height="44" fill="#ffffff" opacity="0.18"/>
  <text x="169" y="93" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="600" fill="#ffffff">${esc(category)}</text>
  ${lines
    .map(
      (l, i) =>
        `<text x="64" y="${startY + i * 56}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="58" font-weight="800" fill="#ffffff" letter-spacing="-1">${esc(l)}</text>`,
    )
    .join('\n  ')}
  <text x="64" y="${startY + lines.length * 56 + 26}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="26" fill="#ffffff" opacity="0.85">Live in ${esc(meta.split('·')[0].trim())}</text>
  <rect x="64" y="560" rx="8" width="140" height="6" fill="#ffffff" opacity="0.7"/>
</svg>
`;
}

function placeholder(title, paletteKey) {
  const [c1, c2, c3] = P[paletteKey] ?? P.network;
  const glyph = GLYPHS[paletteKey] ?? GLYPHS.network;
  // Same 1200×630 canvas as the event posters so every surface (poster
  // fallback, category circles, nav chips) renders with one aspect ratio.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" role="img" aria-label="${esc(title)}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c3}"/>
  </linearGradient></defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1010" cy="110" r="175" fill="${c2}" opacity="0.5"/>
  <g transform="translate(520,195) scale(1.6)" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">
    <path d="${glyph}"/>
  </g>
  <text x="600" y="455" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="40" font-weight="700" fill="#ffffff">${esc(title)}</text>
</svg>
`;
}

/** Brand fallback used when an event has no poster (organizer default). */
function defaultPlaceholder() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" role="img" aria-label="Event">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#1d4ed8"/>
  </linearGradient></defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="220" cy="530" r="210" fill="#38bdf8" opacity="0.35"/>
  <circle cx="1020" cy="120" r="170" fill="#6366f1" opacity="0.45"/>
  <g transform="translate(520,195) scale(1.6)" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">
    <path d="M20 45h60a10 10 0 0 1 0 20H20a10 10 0 0 1 0-20z"/>
    <path d="M35 45v20M55 45v20M75 45v20"/>
    <path d="M30 25l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z"/>
  </g>
  <text x="600" y="455" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="40" font-weight="700" fill="#ffffff">LocalLoop</text>
</svg>
`;
}

let n = 0;
for (const [slug, title, category, key, meta] of events) {
  writeFileSync(join(eventsDir, `${slug}.svg`), poster(slug, title, category, key, meta));
  n++;
}
const categories = [
  ['Live Music', 'music'], ['Comedy', 'comedy'], ['Food & Drink', 'food'],
  ['Art & Workshops', 'art'], ['Networking', 'network'], ['College & Campus', 'college'],
  ['Sports & Fitness', 'sport'], ['Film & Theatre', 'film'], ['Nightlife & Parties', 'night'],
];
for (const [name, key] of categories) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  writeFileSync(join(placeholdersDir, `${slug}.svg`), placeholder(name, key));
  n++;
}
writeFileSync(join(placeholdersDir, 'default.svg'), defaultPlaceholder());
n++;
console.log(`Generated ${n} SVG assets.`);
