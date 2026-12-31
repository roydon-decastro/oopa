/**
 * Drawn stand-ins for listings without photos. The scene follows the property type; the palette, sun and
 * small details follow the id, so a listing always gets the same picture and neighbours look different.
 * `wide` shows more of the scene on both sides, for banners. Grounds and skies are drawn out that far.
 */
type Palette = { sky: string; far: string; mid: string; near: string; sun: string; paper: string };

const PALETTES: Palette[] = [
  { sky: "#c9d1ca", far: "#a9b4aa", mid: "#7c897e", near: "#1d211e", sun: "#f3e2b9", paper: "#ffffff" },
  { sky: "#cdd6df", far: "#b0bdca", mid: "#8494a3", near: "#23303b", sun: "#f6d9b8", paper: "#ffffff" },
  { sky: "#e3e0da", far: "#c8c3ba", mid: "#a08a72", near: "#2c2824", sun: "#ffffff", paper: "#faf8f4" },
  { sky: "#dde1de", far: "#c2c9c3", mid: "#8b948d", near: "#000001", sun: "#e2a27c", paper: "#ffffff" },
];

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export default function SceneArt({ seed, type, wide = false }: { seed: string; type: string; wide?: boolean }) {
  const h = hash(seed);
  const c = PALETTES[h % PALETTES.length];
  const v = (h >>> 5) % 3;
  const Scene = type === "house" || type === "townhouse" ? House
    : type === "room" || type === "bedspace" ? Room
    : type === "commercial" ? Shop
    : type === "bnb" ? Table
    : Tower;
  return (
    <svg viewBox={wide ? "-170 0 740 300" : "0 0 400 300"} preserveAspectRatio="xMidYMid slice" aria-hidden className="h-full w-full">
      <rect x="-400" width="1200" height="300" fill={c.sky} />
      <Scene c={c} v={v} />
    </svg>
  );
}

type SceneProps = { c: Palette; v: number };

function House({ c, v }: SceneProps) {
  const sun = [96, 304, 262][v];
  return (
    <>
      <circle cx={sun} cy={[92, 84, 70][v]} r="38" fill={c.sun} />
      <path d="M-400 206H0C70 168 128 176 196 196S330 172 400 186H800V300H-400Z" fill={c.far} />
      <path d="M96 160 200 92 304 160V166H96Z" fill={c.near} />
      <path d="M112 166H288V244H112Z" fill={c.paper} />
      <path d="M128 182H196V244H128Z" fill={c.sky} />
      <path d="M162 182V244M128 203H196M128 223H196" stroke={c.near} strokeWidth="2" />
      <path d="M216 182H268V214H216Z" fill={c.mid} />
      <path d="M229 182V214M242 182V214M255 182V214" stroke={c.paper} strokeWidth="1.5" />
      <path d="M92 244H308V252H92Z" fill={c.mid} />
      <path d="M-400 252H0C90 240 300 262 400 248H800V300H-400Z" fill={c.near} />
      {v !== 1 && <path d="M338 252V176M338 214C322 208 316 194 316 180 332 184 338 196 338 214ZM338 196C352 190 358 176 358 162 344 166 338 180 338 196Z" fill={c.near} stroke={c.near} strokeWidth="2" />}
    </>
  );
}

function Tower({ c, v }: SceneProps) {
  const x = [150, 178, 122][v];
  const floors = [0, 1, 2, 3, 4, 5];
  return (
    <>
      <circle cx={[300, 98, 306][v]} cy="86" r="42" fill={c.sun} />
      <path d={`M${x - 74} 132H${x + 8}V300H${x - 74}Z`} fill={c.far} />
      <path d={`M${x} 48H${x + 112}V300H${x}Z`} fill={c.paper} />
      <path d={`M${x + 112} 48 ${x + 134} 62V300H${x + 112}Z`} fill={c.mid} />
      {floors.map((f) => {
        const y = 66 + f * 34;
        return (
          <g key={f}>
            <path d={`M${x + 12} ${y}H${x + 52}V${y + 20}H${x + 12}Z`} fill={(f + v) % 3 === 0 ? c.sun : c.far} />
            <path d={`M${x + 60} ${y}H${x + 100}V${y + 20}H${x + 60}Z`} fill={(f + v) % 4 === 1 ? c.near : c.sky} />
            <path d={`M${x} ${y + 26}H${x + 112}`} stroke={c.far} strokeWidth="2" />
          </g>
        );
      })}
      <path d="M-400 264H0C60 236 110 246 166 262S300 250 400 238H800V300H-400Z" fill={c.near} />
      <path d="M-400 282H0C120 262 260 288 400 268H800V300H-400Z" fill={c.mid} />
    </>
  );
}

function Room({ c, v }: SceneProps) {
  const lamp = [312, 88, 300][v];
  return (
    <>
      <path d="M-400 214H800V300H-400Z" fill={c.far} />
      <path d="M118 44H262V160H118Z" fill={c.paper} />
      <circle cx={[222, 160, 190][v]} cy={[84, 92, 78][v]} r="22" fill={c.sun} />
      <path d="M118 138C160 118 210 132 262 116V160H118Z" fill={c.mid} />
      <path d="M118 44H262V160H118ZM166 44V160M214 44V160M118 102H262" fill="none" stroke={c.near} strokeWidth="3" />
      <path d={`M${lamp} 0V58`} stroke={c.near} strokeWidth="1.5" />
      <ellipse cx={lamp} cy="84" rx="32" ry="27" fill={c.paper} />
      <path d={`M${lamp - 31} 78H${lamp + 31}M${lamp - 31} 90H${lamp + 31}M${lamp - 25} 67H${lamp + 25}M${lamp - 25} 101H${lamp + 25}`} stroke={c.far} />
      <path d="M58 236H342V252H58Z" fill={c.near} />
      <path d="M78 252H90V270H78ZM310 252H322V270H310Z" fill={c.near} />
      <path d="M66 206H334Q342 206 342 214V236H58V214Q58 206 66 206Z" fill={c.paper} />
      <path d="M160 200H334Q342 200 342 210V236H150Z" fill={c.mid} />
      <rect x="70" y="190" width="68" height="20" rx="9" fill={c.sky} />
    </>
  );
}

function Shop({ c, v }: SceneProps) {
  return (
    <>
      <path d="M44 40H356V262H44Z" fill={c.paper} />
      <path d="M44 40H356V74H44Z" fill={c.near} />
      <circle cx={[82, 200, 318][v]} cy="57" r="8" fill={c.sun} />
      <path d="M68 96H332V262H68Z" fill={c.far} />
      <path d="M68 96H332V104H68Z" fill={c.near} />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${72 + i * 65} 104H${133 + i * 65}V${168 + ((i + v) % 2) * 5}H${72 + i * 65}Z`} fill={i === v ? c.sun : c.mid} />
      ))}
      <path d="M92 224H208V232H92ZM104 232H112V262H104ZM188 232H196V262H188Z" fill={c.near} />
      <path d="M262 262V228H300V262ZM281 228C266 218 262 202 264 190 278 194 283 208 281 228ZM281 228C290 220 304 214 308 200 294 198 283 208 281 228Z" fill={c.near} />
      <path d="M-400 262H800V300H-400Z" fill={c.mid} />
    </>
  );
}

function Table({ c, v }: SceneProps) {
  const vase = [116, 282, 122][v];
  const cup = 398 - vase;
  return (
    <>
      <circle cx="200" cy="128" r="92" fill={c.paper} />
      <circle cx={[236, 170, 200][v]} cy="104" r="28" fill={c.sun} />
      <path d="M116 166C150 142 184 162 216 150S266 138 285 162A92 92 0 0 1 116 166Z" fill={c.far} />
      <circle cx="200" cy="128" r="92" fill="none" stroke={c.near} strokeWidth="4" />
      <path d="M-400 226H800V300H-400Z" fill={c.mid} />
      <path d="M-400 226H800V233H-400Z" fill={c.near} />
      <path d={`M${vase - 9} 168H${vase + 9}V180C${vase + 30} 188 ${vase + 26} 226 ${vase + 14} 226H${vase - 14}C${vase - 26} 226 ${vase - 30} 188 ${vase - 9} 180Z`} fill={c.near} />
      <path d={`M${vase} 168C${vase - 4} 130 ${vase + 10} 96 ${vase - 6} 58M${vase} 128C${vase + 18} 116 ${vase + 26} 100 ${vase + 30} 84`} fill="none" stroke={c.near} strokeWidth="2.5" strokeLinecap="round" />
      {[[-6, 58], [2, 88], [30, 84], [18, 110], [-3, 134]].map(([dx, dy]) => (
        <ellipse key={dy} cx={vase + dx} cy={dy} rx="9" ry="5.5" transform={`rotate(${dx > 0 ? -35 : 35} ${vase + dx} ${dy})`} fill={c.sun} stroke={c.near} />
      ))}
      <path d={`M${cup - 24} 200H${cup + 24}C${cup + 24} 218 ${cup + 14} 226 ${cup} 226S${cup - 24} 218 ${cup - 24} 200Z`} fill={c.paper} />
      <path d={`M${cup - 24} 200H${cup + 24}V205H${cup - 24}Z`} fill={c.near} />
    </>
  );
}
