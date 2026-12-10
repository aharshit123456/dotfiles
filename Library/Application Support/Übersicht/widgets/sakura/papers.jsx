// 📰 Three-tab feed: AI papers (Hugging Face) · tech (Hacker News + Lobsters) · news (India + world).
// Tabs rotate every 25 s; hovering pauses, clicking a tab keeps it for 2 min. Click an item to open it.
// Data: ~/.config/sakura-widgets/feeds.py (each tab refetched at most every 15 min). Items per tab: config.json "feed_count".
import { css, run } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; /opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/feeds.py";
export const refreshFrequency = 25 * 1000; // also the rotation interval (the script answers from cache)

const PIN_MS = 2 * 60 * 1000; // a clicked tab stays put this long
let hovering = false;

export const initialState = { output: "", tab: 0, pinnedUntil: 0 };
export const updateState = (event, prev) => {
  if (event.type === "UB/COMMAND_RAN") {
    const rotate = prev.output && !hovering && Date.now() > prev.pinnedUntil;
    return { ...prev, output: event.output || prev.output, tab: rotate ? (prev.tab + 1) % 3 : prev.tab };
  }
  if (event.type === "TAB") return { ...prev, tab: event.tab, pinnedUntil: Date.now() + PIN_MS };
  return prev;
};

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
const open = (url) => () => { if (!moved) run(`open '${url.replace(/'/g, "%27")}'`); };

const ago = (ts) => {
  if (!ts) return "";
  const m = Math.max(0, Math.round((Date.now() / 1000 - ts) / 60));
  return m < 60 ? `${m}m ago` : m < 48 * 60 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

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

  .head { display: flex; align-items: baseline; justify-content: space-between; font-size: 10px; letter-spacing: 0.22em;
          text-transform: uppercase; margin-bottom: 4px; }
  .tabs { display: flex; gap: 14px; }
  .tab { position: relative; cursor: pointer; opacity: 0.5; padding-bottom: 4px; transition: opacity 0.2s; }
  .tab:hover { opacity: 0.85; }
  .tab.on { opacity: 1; color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  /* thin line under the active tab that fills up until the next rotation */
  .tick { position: absolute; left: 0; bottom: 0; height: 1.5px; border-radius: 2px; background: var(--accent);
          animation: fill 25s linear forwards; }
  .pinned .tick { animation: none; width: 100%; opacity: 0.5; }
  .root:hover .tick { animation-play-state: paused; }
  @keyframes fill { from { width: 0; } to { width: 100%; } }
  .src { opacity: 0.6; font-size: 9px; letter-spacing: 0.16em; }

  .item { display: flex; gap: 9px; padding: 6px 4px; margin: 0 -4px; border-radius: 8px; cursor: pointer; }
  .item:hover { background: rgba(255, 255, 255, 0.07); }
  .score { flex: none; width: 34px; text-align: center; font-size: 11px; font-weight: 700; color: var(--accent);
           font-variant-numeric: tabular-nums; padding-top: 1px; }
  .score small { display: block; font-size: 8px; font-weight: 500; opacity: 0.7; letter-spacing: 0.08em; }
  .badge { font-size: 8.5px; letter-spacing: 0.1em; padding: 2px 0; border-radius: 5px; margin-top: 1px;
           background: rgba(255, 255, 255, 0.1); color: #f3ecff; font-weight: 600; }
  .badge.in { background: rgba(255, 170, 90, 0.22); color: #ffd2a8; }
  .badge.world { background: rgba(120, 190, 255, 0.2); color: #bfe0ff; }
  .body { min-width: 0; flex: 1; }
  .title { font-size: 11.5px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .by { font-size: 9.5px; opacity: 0.65; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* scrollable list: no scrollbar, fades out at the bottom until you reach the end */
  .list { height: 262px; overflow-y: auto; overscroll-behavior: contain; cursor: default;
          -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 22px), transparent);
          animation: show 0.35s ease-out; }
  .list.end { -webkit-mask-image: none; }
  .list::-webkit-scrollbar { display: none; }
  @keyframes show { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
`;

const Left = ({ tab, i }) => {
  if (tab === "news") return <div className="score"><div className={`badge ${i.region}`}>{i.badge}</div></div>;
  return <div className="score">▲{i.score}<small>{tab === "papers" ? "votes" : i.badge === "LOB" ? "lobsters" : "hn"}</small></div>;
};

export const render = ({ output, tab, pinnedUntil }, dispatch) => {
  const [th, out] = split(output);
  let d = null;
  try { d = JSON.parse(out); } catch (e) {}
  if (!d || !d.tabs || !d.tabs.some((t) => t.items.length)) return null;
  const cur = d.tabs[tab % d.tabs.length];
  const pinned = Date.now() < pinnedUntil;
  return (
    <div className={`root card halo ${pinned ? "pinned" : ""}`} {...drag("sakura-pos4-papers", vars(th, "papers"))}
         onMouseEnter={() => { hovering = true; }} onMouseLeave={() => { hovering = false; }}>
      <div className="head">
        <div className="tabs">
          {d.tabs.map((t, n) => (
            <span key={t.id} className={n === tab ? "tab on" : "tab"}
                  onMouseDown={(e) => e.stopPropagation()} onClick={() => dispatch({ type: "TAB", tab: n })}>
              {t.label}{n === tab && <i className="tick" key={`${tab}-${pinned}`} />}
            </span>
          ))}
        </div>
        <span className="src">{cur.stale ? "offline" : cur.source}</span>
      </div>
      <div className="list" key={cur.id}
           onScroll={(e) => { const l = e.currentTarget; l.classList.toggle("end", l.scrollTop + l.clientHeight >= l.scrollHeight - 2); }}>
        {cur.items.map((i) => (
          <div className="item" key={i.url} onClick={open(i.url)}>
            <Left tab={cur.id} i={i} />
            <div className="body">
              <div className="title">{i.title}</div>
              <div className="by">{cur.id === "news" ? [i.source, ago(i.ts)].filter(Boolean).join(" · ") : i.sub}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
