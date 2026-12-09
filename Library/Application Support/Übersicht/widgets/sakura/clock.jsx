// 🌸 Floating clock. Halo + accent adapt to the wallpaper.
import { css } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; true";
export const refreshFrequency = 10000;

// --- shared: wallpaper-aware colours (written by ~/.config/sakura-widgets/theme-sync.py) ---
const split = (output) => {
  const s = output || "", i = s.indexOf("@@@");
  let th = {}; try { th = JSON.parse(s.slice(0, i)); } catch (e) {}
  return [th, i >= 0 ? s.slice(i + 3).trim() : s];
};
const vars = (th, name) => ({ "--accent": th.accent || "#ff8fc7", "--scrim": (th.scrim || {})[name] ?? 0.3 });

// --- shared: drag to move (remembered), double-click to reset ---
const drag = (key, extra = {}) => ({
  style: (() => { try { const p = JSON.parse(localStorage.getItem(key)) || { x: 0, y: 0 }; return { ...extra, transform: `translate(${p.x}px, ${p.y}px)` }; } catch (e) { return extra; } })(),
  onMouseDown: (e) => {
    if (e.button !== 0) return;
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY;
    let start = { x: 0, y: 0 }; try { start = JSON.parse(localStorage.getItem(key)) || start; } catch (_) {}
    let p = start;
    const move = (ev) => { p = { x: start.x + ev.clientX - sx, y: start.y + ev.clientY - sy }; el.style.transform = `translate(${p.x}px, ${p.y}px)`; };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); localStorage.setItem(key, JSON.stringify(p)); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); e.preventDefault();
  },
  onDoubleClick: (e) => { localStorage.removeItem(key); e.currentTarget.style.transform = "translate(0px, 0px)"; },
});

const PHASES = ["🌑 new moon", "🌒 waxing crescent", "🌓 first quarter", "🌔 waxing gibbous", "🌕 full moon", "🌖 waning gibbous", "🌗 last quarter", "🌘 waning crescent"];
const moon = (d) => {
  const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14);
  const age = (((d - ref) / 86400000) % syn + syn) % syn;
  return PHASES[Math.floor((age / syn) * 8 + 0.5) % 8];
};
const greet = (h) => (h < 5 ? "late night" : h < 12 ? "good morning" : h < 17 ? "good afternoon" : h < 22 ? "good evening" : "late night");

export const className = css`
  left: 60px; top: 64px; color: #fff; font-family: -apple-system, sans-serif;
  -webkit-user-select: none; user-select: none; cursor: default;
  img { -webkit-user-drag: none; pointer-events: none; }
  .root { position: relative; cursor: grab; }
  /* soft dark halo behind floating text; strength comes from the wallpaper brightness */
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 /* soft backdrop: solid in the middle, feathered to nothing at every edge (no hard box) */
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);
  .greet { font-size: 11px; letter-spacing: 0.3em; text-transform: uppercase; color: var(--accent); }
  .time { font-size: 88px; font-weight: 100; line-height: 1; margin: 4px 0 6px -4px; font-variant-numeric: tabular-nums;
          text-shadow: 0 0 30px color-mix(in srgb, var(--accent) 45%, transparent); }
  .time span { color: var(--accent); }
  .date { font-size: 14px; font-weight: 300; color: #f3ecff; letter-spacing: 0.04em; }
  .date em { font-style: normal; opacity: 0.75; margin-left: 10px; }
`;

export const render = ({ output }) => {
  const [th] = split(output);
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  const date = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="root halo" {...drag("sakura-pos3-clock", vars(th, "clock"))}>
      <div className="greet">{greet(d.getHours())}</div>
      <div className="time">{hh}<span>:</span>{mm}</div>
      <div className="date">{date}<em>{moon(d)}</em></div>
    </div>
  );
};
