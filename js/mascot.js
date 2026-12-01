// R01: Sumi (seppia giallo limone con la matita). UNICA fonte della mascotte: la usano la pagina (js/mascot-live.js) e tools/icons.mjs.
// Funzione pura (niente DOM): restituisce l'SVG. Gruppi da mantenere: m-body (respiro), m-eyes (ciglia), m-pupils (occhi che seguono).
export const COLORS = {
  body: "#ffe36e", fin: "#ffc94a", stripe: "#f4bf3a", ink: "#4a3550", cheek: "#ff9fb8", shine: "#ffffff",
  pencil: "#6f7fe0", wood: "#f6d7a7",
  iconBg: "#2f3b86", // R04: blu inchiostro, esalta il giallo (contrasto ≈ 8:1)
};

// Pinna ondulata attorno al mantello: ellisse con piccole onde (tipica della seppia).
function finPath(cx, cy, rx, ry, waves = 8, amp = 2.2) {
  const pts = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = 1 + (amp / Math.max(rx, ry)) * Math.sin(a * waves);
    pts.push(`${(cx + Math.cos(a) * rx * r).toFixed(1)} ${(cy + Math.sin(a) * ry * r).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

export function mascotSVG({ mood = "happy", size = 140 } = {}) {
  const c = COLORS;
  const wow = mood === "wow";
  const eyes = mood === "sleep"
    ? `<path d="M40 60q6 5 12 0M68 60q6 5 12 0" stroke="${c.ink}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
    : `<g class="m-eyes"><ellipse cx="46" cy="58" rx="7.5" ry="${wow ? 9.5 : 8.5}" fill="${c.ink}"/><ellipse cx="74" cy="58" rx="7.5" ry="${wow ? 9.5 : 8.5}" fill="${c.ink}"/>
       <g class="m-pupils" fill="${c.shine}"><circle cx="48.5" cy="54.5" r="2.8"/><circle cx="76.5" cy="54.5" r="2.8"/><circle cx="44" cy="61.5" r="1.3"/><circle cx="72" cy="61.5" r="1.3"/></g></g>`;
  const mouth = { happy: "M55 70q5 5 10 0", think: "M56 72h8", wow: "M57 70a3 4 0 1 0 6 0a3 4 0 1 0-6 0", sleep: "M56 72q4 2 8 0" }[mood] || "M55 70q5 5 10 0";
  // Braccine corte e tonde sotto il mantello (la centrale è più lunga).
  const arms = [[42, 22, 26], [54, 26, 8], [66, 26, -8], [78, 22, -26]]
    .map(([x, len, rot]) => `<rect x="${x - 5}" y="74" width="10" height="${len}" rx="5" transform="rotate(${rot} ${x} 74)" fill="${c.body}" stroke="${c.ink}" stroke-width="3"/>`).join("");
  const extra = mood === "think"
    ? `<circle cx="98" cy="22" r="3" fill="${c.ink}" opacity=".7"/><circle cx="106" cy="13" r="4.5" fill="${c.ink}" opacity=".7"/>`
    : mood === "sleep" ? `<path d="M92 16h8l-8 9h8" stroke="${c.ink}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <ellipse cx="60" cy="112" rx="32" ry="5" fill="${c.ink}" opacity=".12"/>
  <g class="m-body">
    <path d="${finPath(60, 54, 45, 30)}" fill="${c.fin}" stroke="${c.ink}" stroke-width="3" stroke-linejoin="round"/>
    ${arms}
    <ellipse cx="60" cy="47" rx="35" ry="38" fill="${c.body}" stroke="${c.ink}" stroke-width="3"/>
    <path d="M44 22q4-5 8 0M56 18q4-5 8 0M68 22q4-5 8 0" stroke="${c.stripe}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <ellipse cx="36" cy="68" rx="7" ry="4.5" fill="${c.cheek}" opacity=".85"/><ellipse cx="84" cy="68" rx="7" ry="4.5" fill="${c.cheek}" opacity=".85"/>
    ${eyes}
    <path d="${mouth}" stroke="${c.ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g transform="rotate(32 96 88)">
      <rect x="92" y="70" width="8" height="26" rx="2" fill="${c.pencil}" stroke="${c.ink}" stroke-width="2.5"/>
      <path d="M92 96l4 9 4-9z" fill="${c.wood}" stroke="${c.ink}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M94.7 102l1.3 3 1.3-3z" fill="${c.ink}"/>
      <rect x="92" y="66" width="8" height="5" rx="2" fill="${c.cheek}" stroke="${c.ink}" stroke-width="2.5"/>
    </g>
    <ellipse cx="88" cy="84" rx="6" ry="5" fill="${c.body}" stroke="${c.ink}" stroke-width="3"/>
    ${extra}
  </g>
</svg>`;
}
