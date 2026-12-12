// 📺 Now watching: anime episode playing in IINA/VLC/Chrome/Brave (never incognito/private, never Safari).
// Fed by ~/.config/sakura-widgets/anime-rpc.py (same rules as the Discord status). Hidden when nothing is on.
import { css, React } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; cat $HOME/.cache/sakura-widgets/now-watching.json 2>/dev/null; echo; echo '@@S'; cat $HOME/.cache/sakura-widgets/spotify-now.txt 2>/dev/null";
export const refreshFrequency = 5000;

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

const mmss = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};

export const className = css`
  left: calc(50% - 160px); bottom: 152px; font-family: -apple-system, sans-serif; color: #f3ecff;
  -webkit-user-select: none; user-select: none; cursor: default;
  img { -webkit-user-drag: none; pointer-events: none; }
  .root { position: relative; cursor: grab; display: flex; gap: 12px; align-items: center; width: 320px; }
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);
  .poster { width: 44px; height: 62px; border-radius: 7px; flex: none; object-fit: cover;
            box-shadow: 0 4px 18px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.12); }
  .paused .poster { filter: saturate(0.5) brightness(0.75); }
  .info { min-width: 0; flex: 1; }
  .head { font-size: 9.5px; letter-spacing: 0.22em; text-transform: uppercase; margin-bottom: 3px; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .t { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .a { font-size: 10.5px; opacity: 0.75; margin-top: 1px; }
  .row { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .bar { flex: 1; height: 2px; border-radius: 2px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
  .fill { height: 100%; background: var(--accent); box-shadow: 0 0 8px var(--accent); transition: width 1s linear; }
  .time { font-size: 9.5px; opacity: 0.65; font-variant-numeric: tabular-nums; }
`;

// ticks once a second so the bar/time move between 10 s updates from the script
const Watching = ({ th, w }) => {
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const playing = w.state === "playing";
  const len = Number(w.len) || 0;
  const pos = Math.min(len || 1e9, (Number(w.pos) || 0) + (playing ? Math.max(0, Date.now() - Number(w.at)) / 1000 : 0));
  return (
    <div className={`root halo ${playing ? "" : "paused"}`} {...drag("sakura-pos4-spotify", vars(th, "spotify"))}>
      {w.poster ? <img className="poster" src={w.poster} /> : null}
      <div className="info">
        <div className="head"><b>{playing ? "now watching" : "paused"}</b></div>
        <div className="t">{w.show}</div>
        <div className="a">Episode {w.ep}{w.total ? ` of ${w.total}` : ""}</div>
        {len ? (
          <div className="row">
            <span className="time">{mmss(pos)}</span>
            <div className="bar"><div className="fill" style={{ width: `${Math.min(100, (100 * pos) / len)}%` }} /></div>
            <span className="time">-{mmss(len - pos)}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

// shares the Spotify spot (same position, same drag memory): shows while an episode plays,
// or when paused and Spotify isn't playing
export const render = ({ output }) => {
  const [th, rest] = split(output);
  const j = (rest || "").indexOf("@@S");
  let w = {}; try { w = JSON.parse((j >= 0 ? rest.slice(0, j) : rest).trim() || "{}"); } catch (e) {}
  const sp = (j >= 0 ? rest.slice(j + 3).trim() : "").split("\t");
  const spotifyPlaying = sp.length >= 9 && sp[1] === "playing";
  if (!w.show) return null;
  if (w.state !== "playing" && spotifyPlaying) return null;        // music has the spot
  return <Watching th={th} w={w} />;
};
