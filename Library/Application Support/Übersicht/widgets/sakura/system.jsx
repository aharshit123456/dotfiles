// CPU + memory pills under the clock.
import { css } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; $HOME/.config/sakura-widgets/system.sh";
export const refreshFrequency = 15000;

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

export const className = css`
  left: 62px; top: 210px; font-family: -apple-system, sans-serif; font-size: 11px; color: #f3ecff;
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
  .pills { display: flex; gap: 6px; }
  .pill { display: flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
          background: rgba(18, 10, 28, var(--scrim)); -webkit-backdrop-filter: blur(14px);
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07); }
  .pill b { font-weight: 600; color: #fff; font-variant-numeric: tabular-nums; }
  .pill i { font-style: normal; opacity: 0.75; }
  .mini { width: 26px; height: 3px; border-radius: 3px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
  .mini div { height: 100%; border-radius: 3px; background: var(--accent); }
`;

const Pill = ({ label, v }) => (
  <span className="pill"><i>{label}</i><span className="mini"><div style={{ width: `${Math.min(100, v)}%` }} /></span><b>{v}%</b></span>
);

export const render = ({ output }) => {
  const [th, out] = split(output);
  let s = null;
  try { s = JSON.parse(out); } catch (e) {}
  if (!s) return null;
  return (
    <div className="root pills" {...drag("sakura-pos4-system", vars(th, "system"))}>
      <Pill label="cpu" v={s.cpu} />
      <Pill label="mem" v={s.mem} />
    </div>
  );
};
