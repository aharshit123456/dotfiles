// 🛠 Compact open-PR list (all orgs), CI dot + review tag. Refreshes every 5 min.
import { css } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; $HOME/.config/sakura-widgets/work.sh";
export const refreshFrequency = 300000;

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

const CI = { SUCCESS: "#8ff0d0", FAILURE: "#ff6b8b", ERROR: "#ff6b8b", PENDING: "#ffe58a", EXPECTED: "#ffe58a" };

export const className = css`
  right: 40px; bottom: 84px; font-family: -apple-system, sans-serif; color: #f3ecff;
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
  .card { width: 330px; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);
  .head { display: flex; justify-content: space-between; font-size: 10px; letter-spacing: 0.22em; opacity: 0.9;
          text-transform: uppercase; margin-bottom: 6px; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .row { display: flex; align-items: center; gap: 7px; padding: 3.5px 0; font-size: 11px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; flex: none; }
  .repo { color: var(--accent); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tag { font-size: 9px; padding: 0 5px; border-radius: 6px; white-space: nowrap; }
  .changes { background: rgba(255, 107, 139, 0.25); color: #ffb3c3; }
  .approved { background: rgba(143, 240, 208, 0.2); color: #b8f7e3; }
  .draft { opacity: 0.55; }
  /* scrollable list: no scrollbar, fades out at the bottom until you reach the end */
  .list { max-height: 112px; overflow-y: auto; overscroll-behavior: contain; cursor: default;
          -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 22px), transparent); }
  .list.end { -webkit-mask-image: none; }
  .list::-webkit-scrollbar { display: none; }
`;

export const render = ({ output }) => {
  const [th, out] = split(output);
  let s = null;
  try { s = JSON.parse(out).data.search; } catch (e) {}
  if (!s) return null;
  return (
    <div className="root card halo" {...drag("sakura-pos4-work", vars(th, "work"))}>
      <div className="head"><b>open prs</b><span>{s.issueCount}</span></div>
      <div className="list" onScroll={(e) => { const l = e.currentTarget; l.classList.toggle("end", l.scrollTop + l.clientHeight >= l.scrollHeight - 2); }}>
      {s.nodes.map((p) => {
        const col = CI[p.commits.nodes[0]?.commit.statusCheckRollup?.state] || "#8a72a6";
        return (
          <div className={p.isDraft ? "row draft" : "row"} key={p.url}>
            <span className="dot" style={{ background: col, boxShadow: `0 0 6px ${col}` }} />
            <span className="repo">{p.repository.name.replace(/^famcare[_-]/, "")}#{p.number}</span>
            <span className="title">{p.title.replace(/^\[WIP\]\s*/, "")}</span>
            {p.reviewDecision === "CHANGES_REQUESTED" && <span className="tag changes">changes</span>}
            {p.reviewDecision === "APPROVED" && <span className="tag approved">ok</span>}
          </div>
        );
      })}
      </div>
    </div>
  );
};
