// ✦ Live Claude Code sessions: what each agent is doing right now, todo progress, elapsed time.
// Fed by Claude Code hooks (~/.claude/settings.json -> ~/.config/sakura-widgets/claude-status.py).
import { css } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; $HOME/.config/sakura-widgets/claude-agents.py";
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

const STATE = {
  working: { col: "#ff8fc7", label: "working" },
  "needs-you": { col: "#ffe58a", label: "needs you" },
  stalled: { col: "#ff6b8b", label: "stalled?" },
  done: { col: "#8ff0d0", label: "done" },
  idle: { col: "#8a72a6", label: "idle" },
};

const dur = (s) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`);

export const className = css`
  left: 60px; top: 412px; font-family: -apple-system, sans-serif; color: #f3ecff;
  -webkit-user-select: none; user-select: none; cursor: default;
  .root { position: relative; cursor: grab; }
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  .card { width: 330px; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);
  .head { display: flex; justify-content: space-between; font-size: 10px; letter-spacing: 0.22em; opacity: 0.9;
          text-transform: uppercase; margin-bottom: 6px; }
  .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .s { padding: 5px 0 6px; }
  .s + .s { border-top: 1px solid rgba(243, 236, 255, 0.08); }
  .top { display: flex; align-items: center; gap: 7px; font-size: 11px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; flex: none; }
  .pulse { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
  .proj { color: var(--accent); font-weight: 600; white-space: nowrap; }
  .state { font-size: 9px; padding: 0 5px; border-radius: 6px; white-space: nowrap; }
  .meta { margin-left: auto; font-size: 9.5px; opacity: 0.7; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .act { font-size: 10.5px; margin: 2px 0 0 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
         font-family: "Lilex Nerd Font Mono", ui-monospace, monospace; opacity: 0.92; }
  .prompt { font-size: 9.5px; margin: 2px 0 0 13px; opacity: 0.55; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar { height: 2px; margin: 5px 0 0 13px; border-radius: 2px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
`;

export const render = ({ output }) => {
  const [th, out] = split(output);
  let ss = [];
  try { ss = JSON.parse(out); } catch (e) {}
  if (!ss.length) return null;
  const busy = ss.filter((s) => s.state === "working").length;
  return (
    <div className="root card halo" {...drag("sakura-pos4-claude", vars(th, "claude"))}>
      <div className="head"><b>claude</b><span>{busy ? `${busy} working` : `${ss.length} open`}</span></div>
      {ss.slice(0, 4).map((s) => {
        const st = STATE[s.state] || STATE.idle;
        const t = s.todo && s.todo.total ? s.todo : null;
        return (
          <div className="s" key={s.session}>
            <div className="top">
              <span className={s.state === "working" ? "dot pulse" : "dot"} style={{ background: st.col, boxShadow: `0 0 6px ${st.col}` }} />
              <span className="proj">{s.project}</span>
              <span className="state" style={{ background: `${st.col}33`, color: st.col }}>{st.label}</span>
              <span className="meta">
                {t ? `${t.done}/${t.total} · ` : ""}{s.agents ? `${s.agents} agents · ` : ""}{s.tools || 0} steps · {dur(s.elapsed || 0)}
              </span>
            </div>
            <div className="act">{s.state === "working" && t && t.current ? `▸ ${t.current}` : s.action}</div>
            {s.state === "working" && t && t.current && <div className="act" style={{ opacity: 0.6 }}>{s.action}</div>}
            {s.prompt && <div className="prompt">“{s.prompt}”</div>}
            {t && <div className="bar"><i style={{ width: `${(100 * t.done) / t.total}%` }} /></div>}
          </div>
        );
      })}
    </div>
  );
};
