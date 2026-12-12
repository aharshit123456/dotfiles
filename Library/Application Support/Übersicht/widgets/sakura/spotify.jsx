// 🎧 Spotify now playing: album art, track, artist, progress, ⏮ ⏯ ⏭.
// Hidden when Spotify isn't running (it never launches Spotify itself).
import { css, run, React } from "uebersicht";

// Reads ~/.cache/sakura-widgets/spotify-now.txt, kept fresh by the spotify-listen helper (no polling of Spotify here).
export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; cat $HOME/.cache/sakura-widgets/spotify-now.txt 2>/dev/null; echo; echo '@@W'; cat $HOME/.cache/sakura-widgets/now-watching.json 2>/dev/null";
export const refreshFrequency = 2000;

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

const ctl = (cmd) => (e) => { e.stopPropagation(); run(`osascript -e 'tell application "Spotify" to ${cmd}'`); };
const stop = (e) => e.stopPropagation();
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export const className = css`
  left: calc(50% - 160px); bottom: 152px; font-family: -apple-system, sans-serif; color: #f3ecff;
  -webkit-user-select: none; user-select: none; cursor: default;
  img { -webkit-user-drag: none; pointer-events: none; }
  .root { position: relative; cursor: grab; display: flex; gap: 12px; align-items: center; width: 320px; }
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 /* soft backdrop: solid in the middle, feathered to nothing at every edge (no hard box) */
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);
  .art { width: 58px; height: 58px; border-radius: 8px; flex: none; object-fit: cover;
         box-shadow: 0 4px 18px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.12); }
  .paused .art { filter: saturate(0.5) brightness(0.75); }
  .info { min-width: 0; flex: 1; }
  .head { font-size: 9.5px; letter-spacing: 0.22em; text-transform: uppercase; margin-bottom: 3px; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .t { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .a { font-size: 10.5px; opacity: 0.75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .row { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .bar { flex: 1; height: 2px; border-radius: 2px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
  .fill { height: 100%; background: var(--accent); box-shadow: 0 0 8px var(--accent); transition: width 1s linear; }
  .time { font-size: 9.5px; opacity: 0.65; font-variant-numeric: tabular-nums; }
  .btns { display: flex; gap: 2px; }
  .btns span { cursor: pointer; font-size: 11px; padding: 1px 4px; border-radius: 4px; opacity: 0.8; }
  .btns span:hover { opacity: 1; color: var(--accent); background: rgba(255, 255, 255, 0.08); }
`;

// ticks once a second so the progress bar/time move between refreshes
const Player = ({ th, f }) => {
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const [at, state, , title, artist, , art, durMs, pos] = f;
  const playing = state === "playing";
  const dur = Number(durMs) / 1000;
  const p = Math.min(dur || 1e9, Number(pos.replace(",", ".")) + (playing ? Math.max(0, Date.now() - Number(at)) / 1000 : 0));
  return (
    <div className={`root halo ${playing ? "" : "paused"}`} {...drag("sakura-pos4-spotify", vars(th, "spotify"))}>
      {art ? <img className="art" src={art} /> : null}
      <div className="info">
        <div className="head"><b>{playing ? "now playing" : "paused"}</b></div>
        <div className="t">{title}</div>
        <div className="a">{artist}</div>
        <div className="row">
          <span className="time">{mmss(p)}</span>
          <div className="bar"><div className="fill" style={{ width: `${dur ? Math.min(100, (100 * p) / dur) : 0}%` }} /></div>
          <span className="btns" onMouseDown={stop}>
            <span onClick={ctl("previous track")}>⏮</span>
            <span onClick={ctl("playpause")}>{playing ? "⏸" : "▶"}</span>
            <span onClick={ctl("next track")}>⏭</span>
          </span>
        </div>
      </div>
    </div>
  );
};

// shares its spot with watching.jsx: anime wins while an episode plays, or when Spotify isn't playing
export const render = ({ output }) => {
  const [th, rest] = split(output);
  const j = (rest || "").indexOf("@@W");
  const out = (j >= 0 ? rest.slice(0, j) : rest).trim();
  let w = {}; try { w = JSON.parse(j >= 0 ? rest.slice(j + 3).trim() || "{}" : "{}"); } catch (e) {}
  const f = (out || "").split("\t");
  if (f.length < 9) return null;                                   // Spotify closed / stopped
  if (w.show && (w.state === "playing" || f[1] !== "playing")) return null;   // anime card has the spot
  return <Player th={th} f={f} />;
};
