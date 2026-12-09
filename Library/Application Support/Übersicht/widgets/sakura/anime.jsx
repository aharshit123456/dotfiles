// 📺 "Up next" poster shelf. Your AniList Watching list if anilist_user is set in
// ~/.config/sakura-widgets/config.json, otherwise this season's most popular shows.
import { css } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; /opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/anime.py";
export const refreshFrequency = 60000;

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

const until = (t) => {
  let s = Math.max(0, t - Date.now() / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

export const className = css`
  left: 60px; bottom: 84px; font-family: -apple-system, sans-serif; color: #fff;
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
  .head { font-size: 10px; letter-spacing: 0.22em; color: #f3ecff; opacity: 0.85; margin-bottom: 9px; text-transform: uppercase; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; margin-right: 8px; }
  .shelf { display: flex; gap: 10px; }
  .card { width: 66px; }
  .poster { position: relative; width: 66px; height: 94px; border-radius: 10px; overflow: hidden;
            box-shadow: 0 8px 22px rgba(10, 0, 25, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.1); }
  .poster img { width: 100%; height: 100%; object-fit: cover; }
  .poster:after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 50%, rgba(18, 10, 28, 0.9)); }
  .when { position: absolute; left: 0; right: 0; bottom: 5px; z-index: 1; text-align: center;
          font-size: 10px; font-weight: 700; color: #fff; font-variant-numeric: tabular-nums; }
  .soon { color: var(--accent); text-shadow: 0 0 10px var(--accent); }
  .title { margin-top: 6px; font-size: 10px; line-height: 1.25; color: #f3ecff; height: 25px; overflow: hidden;
           display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .ep { font-size: 9px; color: #f3ecff; opacity: 0.7; letter-spacing: 0.08em; margin-top: 2px; }
`;

export const render = ({ output }) => {
  const [th, out] = split(output);
  let d = null;
  try { d = JSON.parse(out); } catch (e) {}
  if (!d || !d.items || !d.items.length) return null;
  return (
    <div className="root halo" {...drag("sakura-pos3-anime", vars(th, "anime"))}>
      <div className="head"><b>up next</b>{d.mode === "user" ? `@${d.user}` : "popular this season"}{d.stale ? " · offline" : ""}</div>
      <div className="shelf">
        {d.items.slice(0, 5).map((i) => {
          const soon = i.airingAt - Date.now() / 1000 < 3 * 3600;
          return (
            <div className="card" key={i.url}>
              <div className="poster"><img src={i.cover} /><div className={soon ? "when soon" : "when"}>{soon ? "✦ " : ""}{until(i.airingAt)}</div></div>
              <div className="title">{i.title.replace(/ Season (\d+)/, " S$1")}</div>
              <div className="ep">EP {i.ep}{i.progress != null ? ` · seen ${i.progress}` : ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
