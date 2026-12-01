// R01: Sumi, seppia giallo limone con la matita. UNICA fonte della mascotte: la usano la pagina (js/mascot-live.js) e tools/icons.mjs.
// Funzione pura (niente DOM): restituisce l'SVG. Gruppi animati: m-body (respiro), m-eyes (ciglia), m-pupils (occhi che seguono),
// m-sway (braccine che ondeggiano sfalsate), m-spots (cromatofori che pulsano), pinna ondulata con <animate> (in pausa con «riduci movimento»).
export const COLORS = {
  light: "#fff7c9", body: "#ffe36e", shade: "#f5bd45", fin: "#ffd25a", finEdge: "#ff9fbe",
  stripe: "#f0ad35", spot: "#f29a3a", ink: "#4a3550", iris: "#7b4a8f", cheek: "#ff8fb0", shine: "#ffffff",
  pencil: "#6f7fe0", pencilDark: "#4656b8", wood: "#f6d7a7", metal: "#cfd6e6",
  iconBg: "#2f3b86", // R04: blu inchiostro, esalta il giallo (contrasto ≈ 8:1)
};

let n = 0;

// Pinna ondulata attorno al mantello; phase fa scorrere l'onda (come la pinna vera della seppia).
export function finPath(phase = 0, cx = 60, cy = 54, rx = 45, ry = 30, waves = 8, amp = 2.2) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = 1 + (amp / rx) * Math.sin(a * waves + phase);
    pts.push(`${(cx + Math.cos(a) * rx * r).toFixed(1)} ${(cy + Math.sin(a) * ry * r).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

// Braccino affusolato con punta tonda e due ventose.
const arm = (x, len, rot, delay, id) => `<g transform="rotate(${rot} ${x} 74)"><g class="m-sway" style="transform-origin:${x}px 74px;--d:${delay}s">
  <path d="M${x - 5.5} 72C${x - 5.5} ${74 + len * .55} ${x - 4} ${74 + len} ${x} ${74 + len}C${x + 4} ${74 + len} ${x + 5.5} ${74 + len * .55} ${x + 5.5} 72Z" fill="url(#${id}-arm)" stroke="${COLORS.ink}" stroke-width="2.6" stroke-linejoin="round"/>
  <circle cx="${x}" cy="${74 + len - 5}" r="1.6" fill="#fff3c4" opacity=".85"/><circle cx="${x}" cy="${74 + len - 10}" r="1.3" fill="#fff3c4" opacity=".7"/></g></g>`;

export function mascotSVG({ mood = "happy", size = 140, uid } = {}) {
  const c = COLORS, id = uid || `sumi${++n}`;
  const wow = mood === "wow", ry = wow ? 10 : 9;
  const eye = (x) => `<ellipse cx="${x}" cy="58" rx="8" ry="${ry}" fill="url(#${id}-iris)" stroke="${c.ink}" stroke-width="1.6"/>`;
  const eyes = mood === "sleep"
    ? `<path d="M39 59q7 6 14 0M67 59q7 6 14 0" stroke="${c.ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
       <path d="M38 57l-2-2M82 57l2-2" stroke="${c.ink}" stroke-width="2" stroke-linecap="round"/>`
    : `<g class="m-eyes">${eye(46)}${eye(74)}
         <path d="M38.5 52.5l-2.5-2.2M81.5 52.5l2.5-2.2" stroke="${c.ink}" stroke-width="2" stroke-linecap="round"/>
         <g class="m-pupils" fill="${c.shine}">
           <ellipse cx="49" cy="53.8" rx="3.4" ry="3.8"/><ellipse cx="77" cy="53.8" rx="3.4" ry="3.8"/>
           <circle cx="43.6" cy="62" r="1.6"/><circle cx="71.6" cy="62" r="1.6"/>
           <path d="M41 63.5q5 3.5 10 0M69 63.5q5 3.5 10 0" stroke="${c.shine}" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".45"/>
         </g></g>`;
  const mouth = {
    happy: `<path d="M55.5 69.5q4.5 5 9 0" stroke="${c.ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    think: `<path d="M56.5 71.5q3.5-1.5 7 0" stroke="${c.ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    wow: `<ellipse cx="60" cy="71" rx="3.2" ry="4" fill="#b2455e" stroke="${c.ink}" stroke-width="2.2"/><ellipse cx="60" cy="72.6" rx="1.8" ry="1.4" fill="#ff8fa3"/>`,
    sleep: `<path d="M57 71q3 2 6 0" stroke="${c.ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  }[mood] || "";
  const extra = mood === "think"
    ? `<circle cx="97" cy="20" r="3" fill="url(#${id}-bubble)" stroke="${c.ink}" stroke-width="1.4"/><circle cx="106" cy="10" r="5" fill="url(#${id}-bubble)" stroke="${c.ink}" stroke-width="1.4"/>`
    : mood === "sleep" ? `<path d="M90 14h8l-8 9h8M101 4h5l-5 6h5" stroke="${c.ink}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : "";
  const fins = Array.from({ length: 13 }, (_, i) => finPath((i / 12) * Math.PI * 2)).join(";");
  // Cromatofori: puntini che pulsano a onda (la seppia cambia colore così).
  const spots = [[40, 30, 1.6], [47, 22, 1.3], [53, 31, 1.2], [62, 25, 1.5], [70, 31, 1.2], [76, 23, 1.3], [81, 33, 1.5], [35, 42, 1.2], [86, 44, 1.2], [58, 36, 1]]
    .map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" style="--d:${(-i * .37).toFixed(2)}s"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false" data-mood="${mood}">
  <defs>
    <radialGradient id="${id}-body" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="${c.light}"/><stop offset=".45" stop-color="${c.body}"/><stop offset="1" stop-color="${c.shade}"/></radialGradient>
    <linearGradient id="${id}-arm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.shade}"/><stop offset=".35" stop-color="${c.body}"/><stop offset="1" stop-color="${c.light}"/></linearGradient>
    <radialGradient id="${id}-fin" cx=".5" cy=".5" r=".55"><stop offset=".72" stop-color="${c.fin}"/><stop offset=".93" stop-color="${c.fin}" stop-opacity=".9"/><stop offset="1" stop-color="${c.finEdge}"/></radialGradient>
    <radialGradient id="${id}-iris" cx=".5" cy=".7" r=".75"><stop offset="0" stop-color="${c.iris}"/><stop offset=".55" stop-color="#3a2445"/><stop offset="1" stop-color="#22142a"/></radialGradient>
    <radialGradient id="${id}-cheek"><stop offset="0" stop-color="${c.cheek}" stop-opacity=".9"/><stop offset="1" stop-color="${c.cheek}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}-shine" cx=".4" cy=".4" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}-ground"><stop offset="0" stop-color="${c.ink}" stop-opacity=".28"/><stop offset="1" stop-color="${c.ink}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}-bubble" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe6ff"/></radialGradient>
    <linearGradient id="${id}-pencil" x1="0" x2="1"><stop offset="0" stop-color="#9aa6f2"/><stop offset=".45" stop-color="${c.pencil}"/><stop offset="1" stop-color="${c.pencilDark}"/></linearGradient>
    <linearGradient id="${id}-metal" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="${c.metal}"/><stop offset="1" stop-color="#9aa3b8"/></linearGradient>
  </defs>
  <ellipse class="m-ground" cx="60" cy="112" rx="34" ry="6" fill="url(#${id}-ground)"/>
  <g class="m-body">
    <path d="${finPath(0)}" fill="url(#${id}-fin)" stroke="${c.ink}" stroke-width="2.6" stroke-linejoin="round"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" values="${fins}"/></path>
    <path d="M18 50l6 2M17 57h6M19 64l6-2M102 50l-6 2M103 57h-6M101 64l-6-2" stroke="${c.shade}" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
    ${arm(42, 22, 26, 0, id)}${arm(54, 26, 8, -.45, id)}${arm(66, 26, -8, -.9, id)}${arm(78, 22, -26, -1.35, id)}
    <ellipse cx="60" cy="84" rx="25" ry="5.5" fill="${c.ink}" opacity=".2"/>
    <ellipse cx="60" cy="47" rx="35" ry="38" fill="url(#${id}-body)" stroke="${c.ink}" stroke-width="2.6"/>
    <path d="M44 21q4-5 8 0M56 17q4-5 8 0M68 21q4-5 8 0" stroke="${c.stripe}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/>
    <g class="m-spots" fill="${c.spot}">${spots}</g>
    <ellipse cx="45" cy="27" rx="12" ry="7" transform="rotate(-28 45 27)" fill="url(#${id}-shine)"/>
    <circle cx="38" cy="38" r="1.8" fill="#fff" opacity=".85"/>
    <path d="M87 60q-5 17-22 23" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".38"/>
    <ellipse cx="35" cy="68" rx="9" ry="6" fill="url(#${id}-cheek)"/><ellipse cx="85" cy="68" rx="9" ry="6" fill="url(#${id}-cheek)"/>
    <path d="M32 67.5l2-2.5M35.5 68l2-2.5M82.5 68l2-2.5M86 67.5l2-2.5" stroke="#e8708f" stroke-width="1.3" stroke-linecap="round"/>
    ${eyes}
    ${mouth}
    <g transform="rotate(32 96 88)">
      <rect x="92" y="71" width="8" height="25" rx="1.5" fill="url(#${id}-pencil)" stroke="${c.ink}" stroke-width="2.2"/>
      <path d="M94.7 72v22" stroke="#fff" stroke-width="1.1" opacity=".5" stroke-linecap="round"/>
      <path d="M92 96l4 9 4-9z" fill="${c.wood}" stroke="${c.ink}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M94.6 102l1.4 3.2 1.4-3.2z" fill="${c.ink}"/>
      <rect x="91.6" y="67" width="8.8" height="5" rx="1" fill="url(#${id}-metal)" stroke="${c.ink}" stroke-width="2"/>
      <path d="M92 67v-2.5a4 4 0 0 1 8 0V67z" fill="${c.cheek}" stroke="${c.ink}" stroke-width="2.2" stroke-linejoin="round"/>
    </g>
    <ellipse cx="88" cy="84" rx="6" ry="5" fill="url(#${id}-arm)" stroke="${c.ink}" stroke-width="2.6"/>
    <circle cx="86.5" cy="82.5" r="1.4" fill="#fff" opacity=".7"/>
    ${extra}
  </g>
</svg>`;
}
