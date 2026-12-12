// ❄️ Frosted-glass desktop: ice creeps in from the edges (heaviest at the top) and a few flakes drift down.
// Texture: assets/frost.png, drawn by ~/.config/sakura-widgets/make-frost.py (re-run with a new seed for a new pattern).
// Behind the other widgets, clicks pass through, and only the small flakes animate (cheap for the compositor).
// Turn off: Übersicht menu → Widgets → frost → untick.
import { css } from "uebersicht";

export const refreshFrequency = false;          // static: render once
export const command = "true";

const FLAKES = 16;
// fixed pseudo-random layout so re-renders don't reshuffle the flakes
const rand = (i, k) => { const x = Math.sin(i * 97.13 + k * 13.7) * 43758.5453; return x - Math.floor(x); };
const flakes = Array.from({ length: FLAKES }, (_, i) => ({
  left: `${(rand(i, 1) * 100).toFixed(2)}%`,
  size: 3 + rand(i, 2) * 7,
  dur: 16 + rand(i, 3) * 18,                    // seconds to fall
  delay: -rand(i, 4) * 30,                      // start mid-fall so the screen isn't empty at load
  drift: (rand(i, 5) - 0.5) * 120,
  glyph: rand(i, 6) > 0.55 ? "❄" : "",          // some proper snowflakes, the rest soft ice specks
}));

export const className = css`
  position: fixed; inset: 0; z-index: -1; pointer-events: none; overflow: hidden;
  .frost {
    position: absolute; inset: 0;
    background: url("sakura/assets/frost.png") center / 100% 100% no-repeat;
    animation: creep 7s ease-out both;          // one-time "freezing over" when it loads
  }
  @keyframes creep {
    0%   { opacity: 0; transform: scale(1.06); }
    100% { opacity: 1; transform: scale(1); }
  }
  .flake {
    position: absolute; top: -24px; color: rgba(235, 245, 255, 0.85);
    text-shadow: 0 0 6px rgba(200, 230, 255, 0.9);
    will-change: transform, opacity;
    animation-name: fall; animation-timing-function: linear; animation-iteration-count: infinite;
  }
  .speck { border-radius: 50%; background: radial-gradient(circle, rgba(240, 248, 255, 0.95), rgba(200, 228, 255, 0) 70%); }
  @keyframes fall {
    0%   { transform: translate3d(0, 0, 0) rotate(0deg); opacity: 0; }
    8%   { opacity: 1; }
    70%  { opacity: 0.9; }
    100% { transform: translate3d(var(--drift), 70vh, 0) rotate(160deg); opacity: 0; }   /* melts before the bottom */
  }
`;

export const render = () => (
  <div>
    <div className="frost" />
    {flakes.map((f, i) => (
      <div key={i} className={`flake ${f.glyph ? "" : "speck"}`}
           style={{ left: f.left, fontSize: `${f.size + 6}px`, width: f.glyph ? "auto" : `${f.size}px`, height: f.glyph ? "auto" : `${f.size}px`,
                    animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, "--drift": `${f.drift}px` }}>
        {f.glyph}
      </div>
    ))}
  </div>
);
