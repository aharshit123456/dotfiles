// 📖 Manga shelf: ~/.config/sakura-widgets/manga.json
// [{ "title": "...", "chapter": 42, "total": 120, "status": "paused" | "done" }]   (total null = ongoing; status optional)
import { css } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; cat $HOME/.config/sakura-widgets/manga.json 2>/dev/null || echo '[]'";
export const refreshFrequency = 30000;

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
  left: 62px; top: 388px; font-family: -apple-system, sans-serif; color: #f3ecff;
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
  .box { width: 260px; }
  .head { font-size: 10px; letter-spacing: 0.22em; text-transform: uppercase; margin-bottom: 8px; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .item { margin-bottom: 9px; }
  .top { display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; }
  .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ch { color: #fff; opacity: 0.8; white-space: nowrap; font-size: 10.5px; font-variant-numeric: tabular-nums; }
  .bar { height: 2px; margin-top: 5px; border-radius: 2px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
  .fill { height: 100%; background: var(--accent); box-shadow: 0 0 8px var(--accent); }
  .paused { opacity: 0.5; }
  .done .fill { background: #8ff0d0; box-shadow: 0 0 8px #8ff0d0; }
  .done .ch { color: #8ff0d0; opacity: 1; }
`;

export const render = ({ output }) => {
  const [th, out] = split(output);
  let list = [];
  try { list = JSON.parse(out).filter((m) => m.title); } catch (e) {}
  if (!list.length) return null;
  return (
    <div className="root halo box" {...drag("sakura-pos3-manga", vars(th, "manga"))}>
      <div className="head"><b>reading</b></div>
      {list.slice(0, 5).map((m, n) => (
        <div className={`item ${m.status || ""}`} key={n}>
          <div className="top"><span className="t">{m.title}</span><span className="ch">{m.status === "done" ? "✓ read" : m.status === "paused" ? `paused · ch ${m.chapter}` : `ch ${m.chapter}${m.total ? `/${m.total}` : ""}`}</span></div>
          <div className="bar"><div className="fill" style={{ width: m.total ? `${Math.min(100, (100 * m.chapter) / m.total)}%` : "100%", opacity: m.total ? 1 : 0.35 }} /></div>
        </div>
      ))}
    </div>
  );
};
