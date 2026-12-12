// ❄️🔥💧🌿🌸⚡ Elements on the desktop: the active `frost style` texture over the wallpaper, plus a few
// particles for that element (snow, rain, embers, leaves, petals). Behind the other widgets, click-through.
// Texture: assets/frost.png (switched by `frost style <name>`, drawn by ~/.config/sakura-widgets/make-frost.py).
// Turn off: Übersicht menu → Widgets → frost → untick.
import { css } from "uebersicht";

export const refreshFrequency = false;          // re-rendered only when `frost style` refreshes Übersicht
export const command = "grep '^style=' $HOME/.config/sakura-widgets/frost.conf 2>/dev/null | cut -d= -f2";

const KIND = { rain: "rain", embers: "embers", ivy: "leaves", petals: "petals", lightning: "none", fog: "none" };
const rand = (i, k) => { const x = Math.sin(i * 97.13 + k * 13.7) * 43758.5453; return x - Math.floor(x); };

const SPEC = {          // count, fall time range (s), direction
  snow:   { n: 16, t: [16, 34] },
  rain:   { n: 22, t: [1.2, 2.2] },
  embers: { n: 14, t: [7, 14], up: true },
  leaves: { n: 8,  t: [18, 30] },
  petals: { n: 18, t: [14, 26] },
  none:   { n: 0,  t: [1, 1] },
};

export const className = css`
  position: fixed; inset: 0; z-index: -1; pointer-events: none; overflow: hidden;
  .layer { position: absolute; inset: 0; background-position: center; background-size: 100% 100%; background-repeat: no-repeat;
           animation: creep 7s ease-out both; }
  @keyframes creep { 0% { opacity: 0; transform: scale(1.06); } 100% { opacity: 1; transform: scale(1); } }
  .p { position: absolute; will-change: transform, opacity; animation-timing-function: linear; animation-iteration-count: infinite; }
  .snow   { top: -24px; border-radius: 50%; background: radial-gradient(circle, rgba(240,248,255,.95), rgba(200,228,255,0) 70%); animation-name: fall; }
  .flake  { top: -24px; color: rgba(235,245,255,.85); text-shadow: 0 0 6px rgba(200,230,255,.9); animation-name: fall; }
  .rain   { top: -60px; width: 1.5px; background: linear-gradient(rgba(210,230,255,0), rgba(220,235,255,.75)); animation-name: pour; }
  .embers { bottom: -20px; border-radius: 50%; background: radial-gradient(circle, rgba(255,220,140,1), rgba(255,90,20,0) 70%);
            filter: drop-shadow(0 0 4px rgba(255,120,40,.9)); animation-name: rise; }
  .leaves { top: -30px; border-radius: 0 70% 0 70%; background: linear-gradient(135deg, #6fae5a, #3f7a36); animation-name: tumble; }
  .petals { top: -30px; border-radius: 70% 0 70% 0; background: linear-gradient(135deg, #ffd3df, #ff9fbd); animation-name: tumble; }
  @keyframes fall   { 0% { transform: translate3d(0,0,0) rotate(0); opacity: 0; } 8% { opacity: 1; } 70% { opacity: .9; }
                      100% { transform: translate3d(var(--dx), 70vh, 0) rotate(160deg); opacity: 0; } }
  @keyframes pour   { 0% { transform: translate3d(0,0,0); opacity: 0; } 10% { opacity: 1; } 100% { transform: translate3d(var(--dx), 105vh, 0); opacity: .6; } }
  @keyframes rise   { 0% { transform: translate3d(0,0,0); opacity: 0; } 10% { opacity: 1; }
                      100% { transform: translate3d(var(--dx), -55vh, 0); opacity: 0; } }
  @keyframes tumble { 0% { transform: translate3d(0,0,0) rotate(0) rotateX(0); opacity: 0; } 8% { opacity: 1; } 80% { opacity: .9; }
                      100% { transform: translate3d(calc(var(--dx) * 4), 85vh, 0) rotate(540deg) rotateX(360deg); opacity: 0; } }
`;

export const render = ({ output }) => {
  const style = (output || "fern").trim() || "fern";
  const kind = KIND[style] || "snow";
  const spec = SPEC[kind];
  const parts = Array.from({ length: spec.n }, (_, i) => {
    const size = kind === "rain" ? 0 : kind === "embers" ? 3 + rand(i, 2) * 4 : 6 + rand(i, 2) * 8;
    const dur = spec.t[0] + rand(i, 3) * (spec.t[1] - spec.t[0]);
    const cls = kind === "snow" ? (rand(i, 6) > 0.55 ? "flake" : "snow") : kind;
    const st = { left: `${(rand(i, 1) * 100).toFixed(2)}%`, animationDuration: `${dur}s`,
                 animationDelay: `${-rand(i, 4) * dur}s`, "--dx": `${((rand(i, 5) - 0.5) * (kind === "rain" ? 30 : 120)).toFixed(0)}px` };
    if (cls === "flake") st.fontSize = `${size + 6}px`;
    else if (kind === "rain") st.height = `${30 + rand(i, 2) * 50}px`;
    else { st.width = `${size}px`; st.height = `${kind === "leaves" || kind === "petals" ? size * 0.75 : size}px`; }
    return <div key={i} className={`p ${cls}`} style={st}>{cls === "flake" ? "❄" : null}</div>;
  });
  return (
    <div>
      <div className="layer" style={{ backgroundImage: `url("sakura/assets/frost.png?s=${style}")` }} />
      {parts}
    </div>
  );
};
