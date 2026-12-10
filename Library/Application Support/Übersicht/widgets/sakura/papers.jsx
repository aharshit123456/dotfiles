// 📄 Trending AI/ML papers (Hugging Face Daily Papers, by upvotes). Click a paper to open it.
// Tune in ~/.config/sakura-widgets/config.json: papers_count, papers_days, papers_keywords.
import { css, run } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; /opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/papers.py";
export const refreshFrequency = 10 * 60 * 1000;

const split = (output) => {
  const s = output || "", i = s.indexOf("@@@");
  let th = {}; try { th = JSON.parse(s.slice(0, i)); } catch (e) {}
  return [th, i >= 0 ? s.slice(i + 3).trim() : s];
};
const vars = (th, name) => ({ "--accent": th.accent || "#ff8fc7", "--scrim": (th.scrim || {})[name] ?? 0.3 });

// drag to move (remembered), double-click to reset; a real drag doesn't count as a click
let moved = false;
const drag = (key, extra = {}) => ({
  style: (() => { try { const p = JSON.parse(localStorage.getItem(key)) || { x: 0, y: 0 }; return { ...extra, transform: `translate(${p.x}px, ${p.y}px)` }; } catch (e) { return extra; } })(),
  onMouseDown: (e) => {
    if (e.button !== 0) return;
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY;
    let start = { x: 0, y: 0 }; try { start = JSON.parse(localStorage.getItem(key)) || start; } catch (_) {}
    let p = start; moved = false;
    const move = (ev) => { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved = true; p = { x: start.x + ev.clientX - sx, y: start.y + ev.clientY - sy }; el.style.transform = `translate(${p.x}px, ${p.y}px)`; };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); if (moved) localStorage.setItem(key, JSON.stringify(p)); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); e.preventDefault();
  },
  onDoubleClick: (e) => { localStorage.removeItem(key); e.currentTarget.style.transform = "translate(0px, 0px)"; },
});
const open = (url) => () => { if (!moved) run(`open '${url}'`); };

export const className = css`
  right: 40px; top: 64px; font-family: -apple-system, sans-serif; color: #f3ecff;
  -webkit-user-select: none; user-select: none; cursor: default;
  .root { position: relative; cursor: grab; }
  .card { width: 330px; }
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 /* soft backdrop: solid in the middle, feathered to nothing at every edge (no hard box) */
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);

  .head { display: flex; justify-content: space-between; font-size: 10px; letter-spacing: 0.22em; opacity: 0.9;
          text-transform: uppercase; margin-bottom: 4px; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .paper { display: flex; gap: 9px; padding: 6px 4px; margin: 0 -4px; border-radius: 8px; cursor: pointer; }
  .paper:hover { background: rgba(255, 255, 255, 0.07); }
  .votes { flex: none; width: 30px; text-align: center; font-size: 11px; font-weight: 700; color: var(--accent);
           font-variant-numeric: tabular-nums; padding-top: 1px; }
  .votes small { display: block; font-size: 8px; font-weight: 500; opacity: 0.7; letter-spacing: 0.08em; }
  .body { min-width: 0; flex: 1; }
  .title { font-size: 11.5px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .by { font-size: 9.5px; opacity: 0.65; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* scrollable list: no scrollbar, fades out at the bottom until you reach the end */
  .list { max-height: 262px; overflow-y: auto; overscroll-behavior: contain; cursor: default;
          -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 22px), transparent); }
  .list.end { -webkit-mask-image: none; }
  .list::-webkit-scrollbar { display: none; }
`;

export const render = ({ output }) => {
  const [th, out] = split(output);
  let d = null;
  try { d = JSON.parse(out); } catch (e) {}
  if (!d || !d.items || !d.items.length) return null;
  return (
    <div className="root card halo" {...drag("sakura-pos4-papers", vars(th, "papers"))}>
      <div className="head"><b>trending papers</b><span>{d.stale ? "offline" : "hugging face"}</span></div>
      <div className="list" onScroll={(e) => { const l = e.currentTarget; l.classList.toggle("end", l.scrollTop + l.clientHeight >= l.scrollHeight - 2); }}>
      {d.items.map((p) => (
        <div className="paper" key={p.id} onClick={open(p.url)}>
          <div className="votes">▲{p.upvotes}<small>votes</small></div>
          <div className="body">
            <div className="title">{p.title}</div>
            <div className="by">{p.org || p.authors}{p.comments ? ` · ${p.comments} comments` : ""}</div>
          </div>
        </div>
      ))}
      </div>
    </div>
  );
};
