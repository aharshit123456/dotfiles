// 🎤 Live lyrics for the Spotify song that's playing (synced lyrics from LRCLIB, any script).
// Shows previous / current / next line, kept in time between refreshes by a local clock.
// Hidden when Spotify is paused/closed or the song has no synced lyrics.
import { css, React } from "uebersicht";

// Track + position come from ~/.cache/sakura-widgets/spotify-now.txt (spotify-listen helper); lyrics from lyrics.sh (cache).
export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; cat $HOME/.cache/sakura-widgets/spotify-now.txt 2>/dev/null; echo '@@@'; $HOME/.config/sakura-widgets/lyrics.sh 2>/dev/null || echo '{}'";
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

const LEAD = 0.25;   // show a line a touch early so it lands with the singer

export const className = css`
  left: calc(50% - 270px); bottom: 84px; width: 540px; font-family: -apple-system, "Kohinoor Devanagari", sans-serif;
  color: #f3ecff; text-align: center; -webkit-user-select: none; user-select: none; cursor: default;
  .root { position: relative; cursor: grab; }
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 /* soft backdrop: solid in the middle, feathered to nothing at every edge (no hard box) */
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);
  .prev, .next { font-size: 12.5px; opacity: 0.72; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 15px; }
  .cur { font-size: 19px; font-weight: 600; line-height: 1.35; margin: 5px 0; min-height: 23px;
         color: #fff; text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 0 16px var(--accent);
         animation: rise 0.35s ease-out; }
  .note { color: var(--accent); }
  .approx { position: absolute; right: -14px; top: -6px; font-size: 10px; opacity: 0.4; }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
`;

const Lyrics = ({ data, th }) => {
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);

  const lines = data.lines;
  // position was sampled at data.at (epoch ms); extrapolate from there
  const now = data.pos + (data.state === "playing" ? Math.max(0, Date.now() - data.at) / 1000 : 0) + LEAD;
  let i = -1;
  for (let k = 0; k < lines.length; k++) { if (lines[k][0] <= now) i = k; else break; }
  const text = (k) => (k >= 0 && k < lines.length ? lines[k][1] : "");
  const cur = text(i);
  return (
    <div className="root halo" {...drag("sakura-pos4-lyrics", vars(th, "lyrics"))}>
      <div className="prev">{text(i - 1)}</div>
      <div className="cur" key={i}>{cur || <span className="note">♪</span>}</div>
      <div className="next">{text(i + 1)}</div>
      {data.approx ? <div className="approx" title="no timestamps for this song: timing is estimated">≈</div> : null}
    </div>
  );
};

export const render = ({ output }) => {
  const [th, rest] = split(output);
  const k = rest.indexOf("@@@");
  const f = rest.slice(0, k).trim().split("\t");
  if (k < 0 || f.length < 9 || f[1] !== "playing") return null;
  let ly = {};
  try { ly = JSON.parse(rest.slice(k + 3)); } catch (e) {}
  if (!ly.lines || !ly.lines.length) return null;
  const data = { at: Number(f[0]), state: f[1], id: f[2], pos: Number(f[8].replace(",", ".")), lines: ly.lines, approx: ly.approx };
  return <Lyrics data={data} th={th} />;
};
