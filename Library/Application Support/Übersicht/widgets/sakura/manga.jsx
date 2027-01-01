// 📖 Reading · Today: two tabs, both interactive.
//   reading  manga / light novels / books. "+" searches AniList + Open Library as you type (scroll for more);
//            click an entry to change progress (− / + / type a number), status, or remove it.
//            "+" also takes a pasted list (queue). Finishing a book asks what comes next, best rated first.
//            "find new books" looks for combo sets on Blinkit, Zepto, then Amazon (books.py).
//   today    daily habits. Click a habit (or its dots) to mark progress; 🔥 = days in a row; "+" adds one, ✎ edits.
//            Each habit shows its next reminder time (amber = due). Reminders pop up centre-screen via
//            ~/.local/bin/sakura-popup, sent by launchd com.sakura.habit-reminders every 5 min.
// Data + logic: ~/.config/sakura-widgets/shelf.py  (shelf: manga.json, habits: habits.json, history: ~/.local/share/sakura-widgets)
import { css, run } from "uebersicht";

const PY = "/opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/shelf.py";
export const command = `cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; ${PY} state`;
export const refreshFrequency = 30000;

// ---------- state ----------
const savedTab = () => { try { return Number(localStorage.getItem("sakura-shelf-tab")) || 0; } catch (e) { return 0; } };
export const initialState = { th: {}, data: null, tab: savedTab(), open: null, modal: null, q: "", results: [], page: 0, more: false, loading: false, hLabel: "", hTarget: 1, hTimes: [], hDays: [], hEdit: null, bulk: "", queueOpen: false, saving: false, showDone: false, find: "" };

const parse = (out) => { try { return JSON.parse(out); } catch (e) { return null; } };
export const updateState = (ev, s) => {
  switch (ev.type) {
    case "UB/COMMAND_RAN": {
      const o = ev.output || "", i = o.indexOf("@@@");
      const th = parse(o.slice(0, i)) || s.th, data = parse(o.slice(i + 3)) || s.data;
      return { ...s, th, data };
    }
    case "DATA": return ev.data ? { ...s, data: ev.data, saving: false } : { ...s, saving: false };
    case "PATCH": return { ...s, ...ev.patch };
    case "NOTES": return { ...s, modal: "notes", noteBook: ev.id };
    case "TAB": try { localStorage.setItem("sakura-shelf-tab", ev.tab); } catch (e) {} return { ...s, tab: ev.tab, open: null };
    case "OPEN": return { ...s, open: s.open === ev.id ? null : ev.id };
    case "MODAL": {
      const h = ev.edit;
      return { ...s, modal: ev.modal, bulk: "", q: "", results: [], page: 0, more: false, loading: false,
               hLabel: h ? h.label : "", hTarget: h ? h.target : 1, hTimes: h ? [...(h.remind || [])] : ["09:00"], hDays: h ? [...(h.days || [])] : [], hEdit: h ? h.id : null };
    }
    case "Q": return { ...s, q: ev.q, ...(ev.q.trim() ? {} : { results: [], more: false, loading: false, page: 0 }) };
    case "LOADING": return { ...s, loading: true };
    case "RESULTS": return { ...s, loading: false, page: ev.page, more: ev.more, results: ev.page > 1 ? [...s.results, ...ev.items] : ev.items };
    case "HABIT_FORM": return { ...s, ...ev.patch };
    default: return s;
  }
};

// ---------- backend calls (text goes over as base64, never raw into the shell) ----------
const b64 = (str) => btoa(unescape(encodeURIComponent(str)));
const act = (dispatch, args) => run(`${PY} ${args}`).then((out) => dispatch({ type: "DATA", data: parse(out) })).catch(() => {});
let timer = null, seq = 0;
const search = (dispatch, q, page) => {
  if (!q.trim()) return;
  const my = ++seq;
  dispatch({ type: "LOADING" });
  run(`${PY} search '${b64(q)}' ${page}`).then((out) => {
    if (my !== seq) return; // a newer search started meanwhile
    const r = parse(out) || { items: [], more: false };
    dispatch({ type: "RESULTS", page, items: r.items, more: r.more });
  }).catch(() => { if (my === seq) dispatch({ type: "RESULTS", page, items: [], more: false }); });
};
const typed = (dispatch, q) => {
  dispatch({ type: "Q", q });
  clearTimeout(timer);
  if (!q.trim()) { seq++; return; }
  timer = setTimeout(() => search(dispatch, q, 1), 280);
};

// ---------- drag to move (remembered); a drag never counts as a click ----------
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
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  },
});
const click = (fn) => (e) => { e.stopPropagation(); if (!moved) fn(e); };
const noDrag = { onMouseDown: (e) => e.stopPropagation() };
const vars = (th, name) => ({ "--accent": th.accent || "#ff8fc7", "--scrim": (th.scrim || {})[name] ?? 0.3 });

export const className = css`
  left: 62px; top: 262px; font-family: -apple-system, sans-serif; color: #f3ecff;
  -webkit-user-select: none; user-select: none; cursor: default;
  img { -webkit-user-drag: none; pointer-events: none; }
  button { font: inherit; color: inherit; background: rgba(255, 255, 255, 0.1); border: 0; border-radius: 6px; cursor: pointer; padding: 2px 7px; }
  button:hover { background: rgba(255, 255, 255, 0.2); }
  input { font: inherit; color: #fff; background: rgba(255, 255, 255, 0.08); border: 0; border-radius: 7px; outline: none; padding: 5px 8px;
          -webkit-user-select: text; user-select: text; }
  input:focus { background: rgba(255, 255, 255, 0.13); box-shadow: 0 0 0 1px var(--accent); }
  .root { position: relative; cursor: grab; width: 290px; box-sizing: content-box; padding: 9px 12px; margin: -9px -12px; border-radius: 14px;
          background: rgba(18, 10, 28, 0.82); -webkit-backdrop-filter: blur(22px) saturate(1.2); box-shadow: 0 8px 26px rgba(0, 0, 0, 0.35), inset 0 0 0 1px rgba(255, 255, 255, 0.08); }
  .halo:before { content: ""; position: absolute; inset: -30px -44px; z-index: -1; pointer-events: none;
                 background: rgba(18, 10, 28, var(--scrim));
                 -webkit-mask-image: linear-gradient(to right, transparent, #000 44px, #000 calc(100% - 44px), transparent),
                                     linear-gradient(to bottom, transparent, #000 30px, #000 calc(100% - 30px), transparent);
                 -webkit-mask-composite: source-in; }
  text-shadow: 0 0 1px rgba(18, 10, 28, 0.9), 0 1px 3px rgba(18, 10, 28, 0.75), 0 1px 12px rgba(18, 10, 28, 0.55);

  .head { display: flex; align-items: center; gap: 14px; font-size: 10px; letter-spacing: 0.22em; text-transform: uppercase; margin-bottom: 7px; }
  .tab { cursor: pointer; opacity: 0.75; transition: opacity 0.2s; }
  .tab:hover { opacity: 0.85; }
  .tab.on { opacity: 1; color: var(--accent); font-weight: 700; letter-spacing: 0.1em; }
  .tab small { margin-left: 5px; font-size: 9px; letter-spacing: 0.05em; opacity: 0.75; font-weight: 500; }
  .quick { margin-left: auto; display: flex; gap: 4px; letter-spacing: 0; }
  .quick button { font-size: 10px; padding: 1px 6px; }
  .quick + .add { margin-left: -8px; }
  .add { margin-left: auto; width: 20px; height: 20px; padding: 0; border-radius: 50%; font-size: 14px; line-height: 20px; text-align: center; }

  .list { max-height: 116px; overflow-y: auto; overscroll-behavior: contain; padding-right: 2px; }
  .list::-webkit-scrollbar { display: none; }

  /* reading */
  .item { padding: 3px 5px 6px; margin: 0 -5px; border-radius: 8px; cursor: pointer; }
  .item:hover, .item.open { background: rgba(255, 255, 255, 0.06); }
  .top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; font-size: 11.5px; }
  .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kind { font-size: 9px; opacity: 0.75; margin-left: 6px; letter-spacing: 0.06em; }
  .ch { color: #fff; opacity: 0.8; white-space: nowrap; font-size: 10.5px; font-variant-numeric: tabular-nums; }
  .bar { height: 2px; margin-top: 5px; border-radius: 2px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
  .fill { height: 100%; background: var(--accent); box-shadow: 0 0 8px var(--accent); transition: width 0.3s; }
  .paused { opacity: 0.8; }
  .fin { font-size: 10px; opacity: 0.7; padding-top: 4px; cursor: pointer; }
  .done .fill { background: #8ff0d0; box-shadow: 0 0 8px #8ff0d0; }
  .done .ch { color: #8ff0d0; opacity: 1; }
  .ctl { display: flex; align-items: center; gap: 5px; margin-top: 7px; font-size: 10.5px; cursor: default; }
  .ctl input { width: 44px; padding: 2px 5px; text-align: center; font-variant-numeric: tabular-nums; }
  .ctl .of { opacity: 0.7; margin-right: 4px; }
  .pill { font-size: 9.5px; padding: 2px 6px; opacity: 0.8; }
  .pill.on { opacity: 1; background: rgba(255, 143, 199, 0.3); color: #fff; }
  .x { margin-left: auto; opacity: 0.6; }
  .x:hover { background: rgba(255, 107, 139, 0.35); opacity: 1; }
  .empty { font-size: 11px; opacity: 0.6; padding: 4px 0 8px; }

  .next { max-height: 116px; overflow-y: auto; overscroll-behavior: contain; }
  .next::-webkit-scrollbar { display: none; }
  .refill { padding: 7px; border-radius: 9px; background: rgba(18, 10, 28, 0.55); display: flex; flex-wrap: wrap; gap: 5px; font-size: 10.5px; }
  .refill .rh { width: 100%; }
  .refill .top1 { background: var(--accent); color: #170d24; font-weight: 700; text-shadow: none; }
  .refill .later { opacity: 0.6; }
  .queue { margin-top: 4px; font-size: 11px; }
  .find { width: 100%; box-sizing: border-box; font-size: 11px; margin-bottom: 3px; }
  .qi { display: flex; gap: 5px; align-items: center; padding: 2px 0; }
  .qi .t { flex: 1; min-width: 0; }
  .qi button { padding: 0 6px; }
  .bulk textarea { width: 100%; box-sizing: border-box; height: 74px; margin-top: 8px; resize: vertical; font: inherit; font-size: 12px; color: #fff;
                   background: rgba(255, 255, 255, 0.08); border: 0; border-radius: 7px; outline: none; padding: 7px 9px; -webkit-user-select: text; user-select: text; }

  /* today */
  .habit { display: flex; align-items: center; gap: 8px; padding: 4px 5px; margin: 0 -5px; border-radius: 8px; font-size: 11.5px; cursor: pointer; }
  .habit:hover { background: rgba(255, 255, 255, 0.06); }
  .habit .lbl { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: opacity 0.2s; }
  .habit.full .lbl { opacity: 0.55; text-decoration: line-through; text-decoration-color: rgba(143, 240, 208, 0.7); }
  .dots { display: flex; gap: 4px; }
  .dot { width: 11px; height: 11px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.35); cursor: pointer; transition: all 0.2s;
         display: flex; align-items: center; justify-content: center; font-size: 8px; color: #170d24; text-shadow: none; }
  .dot.on { background: var(--accent); box-shadow: 0 0 6px var(--accent); }
  .full .dot.on { background: #8ff0d0; box-shadow: 0 0 6px #8ff0d0; }
  .streak { width: 30px; text-align: right; font-size: 10px; opacity: 0.8; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .week { display: flex; gap: 2px; }
  .week i { width: 4px; height: 4px; border-radius: 1px; background: rgba(255, 255, 255, 0.15); }
  .week i.on { background: #8ff0d0; }
  .week i.off { background: transparent; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18); }
  .habit.rest { opacity: 0.45; }
  .when.rest { opacity: 0.8; font-style: italic; }
  .days { display: flex; gap: 3px; }
  .days .pill { min-width: 22px; padding-left: 0; padding-right: 0; text-align: center; }
  .habit .rm { opacity: 0; padding: 0 5px; font-size: 10px; }
  .habit:hover .rm { opacity: 0.6; }
  .habit .rm:hover { opacity: 1; background: rgba(255, 107, 139, 0.35); }
  .when { font-size: 9.5px; opacity: 0.55; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fromlog { font-size: 10.5px; opacity: 0.75; padding: 3px 0; font-variant-numeric: tabular-nums; }
  .when.due { opacity: 1; color: #ffd27a; animation: blink 2s ease-in-out infinite; }
  @keyframes blink { 50% { opacity: 0.55; } }
  .daybar { height: 2px; border-radius: 2px; background: rgba(255, 255, 255, 0.12); margin: 2px 0 6px; overflow: hidden; }
  .daybar i { display: block; height: 100%; background: #8ff0d0; box-shadow: 0 0 8px #8ff0d0; transition: width 0.4s; }

  .list.tall { max-height: 138px; }
  .watch { margin-bottom: 6px; }
  .vrow { display: flex; gap: 6px; align-items: center; font-size: 11px; }
  .vrow .vt { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
  .vrow .vt:hover { color: var(--accent); }
  .vrow button { padding: 0 5px; font-size: 10px; }
  .vrow .tick { width: 14px; height: 14px; padding: 0; flex: none; }
  .vid.seen .tick { background: #8ff0d0; color: #170d24; text-shadow: none; }
  .vsub { font-size: 9px; opacity: 0.65; margin: 1px 0 4px 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .vid input { width: calc(100% - 20px); box-sizing: border-box; margin: 0 0 6px 20px; font-size: 10.5px; }

  .notes { max-height: 30vh; overflow-y: auto; }
  .nt { margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.1); }
  .nt .ntx { font-size: 12px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; -webkit-user-select: text; user-select: text; }
  .nt.excerpt .ntx { font-style: italic; border-left: 2px solid var(--accent); padding-left: 8px; }
  .nt .row { margin-top: 4px; }
  .modal textarea { width: 100%; box-sizing: border-box; height: 96px; resize: vertical; font: inherit; font-size: 12px; color: #fff;
                    background: rgba(255, 255, 255, 0.08); border: 0; border-radius: 7px; outline: none; padding: 8px 10px; -webkit-user-select: text; user-select: text; }
  .pg { width: 48px; font-size: 11px; }

  /* pop-up */
  .backdrop { position: fixed; inset: 0; z-index: 50; background: rgba(10, 5, 18, 0.45); display: flex; align-items: flex-start; justify-content: center;
              padding-top: 14vh; animation: fade 0.18s ease-out; cursor: default; }
  .modal { width: 400px; max-width: 86vw; border-radius: 16px; padding: 16px; background: rgba(28, 16, 42, 0.92);
           -webkit-backdrop-filter: blur(24px) saturate(1.4); box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.08);
           text-shadow: none; animation: pop 0.2s ease-out; }
  .modal h3 { margin: 0 0 10px; font-size: 10px; letter-spacing: 0.22em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
  .modal .q { width: 100%; box-sizing: border-box; font-size: 13px; padding: 9px 11px; }
  .hint { font-size: 11px; opacity: 0.55; padding: 12px 2px 4px; }
  .results { max-height: 46vh; overflow-y: auto; margin: 10px -6px 0; }
  .results::-webkit-scrollbar { display: none; }
  .res { display: flex; gap: 10px; align-items: center; padding: 6px; border-radius: 9px; cursor: pointer; }
  .res:hover { background: rgba(255, 255, 255, 0.08); }
  .res.has { opacity: 0.45; cursor: default; }
  .cover { width: 30px; height: 44px; border-radius: 4px; object-fit: cover; flex: none; background: rgba(255, 255, 255, 0.08); }
  .res .rt { font-size: 12px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .res .rs { font-size: 10px; opacity: 0.6; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tag { font-size: 8.5px; letter-spacing: 0.08em; text-transform: uppercase; padding: 1px 5px; border-radius: 5px; margin-right: 6px;
         background: rgba(255, 143, 199, 0.22); color: #ffc4e1; }
  .tag.book { background: rgba(120, 190, 255, 0.2); color: #bfe0ff; }
  .tag.ln { background: rgba(255, 210, 120, 0.2); color: #ffe2a8; }
  .more { text-align: center; font-size: 10.5px; opacity: 0.55; padding: 8px; }
  .row { display: flex; gap: 6px; align-items: center; margin-top: 12px; font-size: 11px; }
  .row .grow { flex: 1; }
  .row .rl { opacity: 0.7; width: 74px; flex: none; }
  .times { flex-wrap: wrap; }
  .time { width: 84px; padding: 4px 6px; font-variant-numeric: tabular-nums; color-scheme: dark; }
  .cta { background: var(--accent); color: #170d24; font-weight: 700; padding: 6px 14px; border-radius: 8px; }
  .cta:hover { background: var(--accent); filter: brightness(1.1); }
  .cta[disabled] { opacity: 0.4; cursor: default; }
  .spin { display: inline-block; width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid rgba(255, 255, 255, 0.25); border-top-color: var(--accent);
          animation: spin 0.7s linear infinite; vertical-align: -1px; margin-right: 6px; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes fade { from { opacity: 0; } }
  @keyframes pop { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
`;

// ---------- reading tab ----------
const label = (m) => {
  if (m.status === "done") return "✓ read";
  const u = m.unit === "p" ? "p" : m.unit === "vol" ? "vol" : "ch";
  return `${m.status === "paused" ? "paused · " : ""}${u} ${m.chapter}${m.total ? `/${m.total}` : ""}`;
};

const Reading = ({ s, dispatch }) => {
  const list = s.data.shelf, queue = s.data.queue || [];
  if (!list.length && !queue.length) return <div className="empty">Nothing on the shelf yet. Press + to add something you're reading.</div>;
  const finished = list.filter((m) => m.status === "done").length;
  const rows = list.filter((m) => s.showDone || m.status !== "done").map((m) => {
    const open = s.open === m.id, step = m.unit === "p" ? 10 : 1;
    const setCh = (v) => act(dispatch, `set ${m.id} chapter ${Math.max(0, Math.round(v))}`);
    return (
      <div className={`item ${m.status} ${open ? "open" : ""}`} key={m.id} onClick={click(() => dispatch({ type: "OPEN", id: m.id }))}>
        <div className="top">
          <span className="t">{m.title}{m.kind && m.kind !== "manga" && <span className="kind">{m.kind}</span>}</span>
          <span className="ch">{label(m)}</span>
        </div>
        <div className="bar"><div className="fill" style={{ width: m.total ? `${Math.min(100, (100 * m.chapter) / m.total)}%` : "100%", opacity: m.total ? 1 : 0.35 }} /></div>
        {open && (
          <div className="ctl" {...noDrag} onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setCh(m.chapter - step)}>−</button>
            <input key={`${m.id}-${m.chapter}`} defaultValue={m.chapter} inputMode="numeric"
                   onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = m.chapter; e.currentTarget.blur(); } }}
                   onBlur={(e) => { const v = parseInt(e.currentTarget.value, 10); if (!isNaN(v) && v !== m.chapter) setCh(v); }} />
            <span className="of">{m.total ? `/ ${m.total}` : ""}</span>
            <button onClick={() => setCh(m.chapter + step)}>+{step > 1 ? step : ""}</button>
            {["reading", "paused", "done"].map((st) => (
              <button key={st} className={`pill ${m.status === st ? "on" : ""}`} onClick={() => act(dispatch, `set ${m.id} status ${st}`)}>{st}</button>
            ))}
            <button title="notes and excerpts" onClick={() => dispatch({ type: "NOTES", id: m.id })}>✎{(m.notes || []).length || ""}</button>
            <button className="x" title="remove" onClick={() => act(dispatch, `remove ${m.id}`)}>×</button>
          </div>
        )}
      </div>
    );
  });
  return [
    ...rows,
    finished > 0 && <div className="fin" key="_fin" {...noDrag} onClick={() => dispatch({ type: "PATCH", patch: { showDone: !s.showDone } })}>{s.showDone ? "▾ hide" : "▸"} {finished} finished</div>,
  ];
};

// what takes a finished book's place, the queue, and the way to new books
const Next = ({ s, dispatch }) => {
  const queue = s.data.queue || [], done = s.data.refill;
  const begin = (id) => (e) => { e.stopPropagation(); act(dispatch, `start ${id}`); };
  return (
    <div className="next" {...noDrag}>
      {done && (
        <div className="refill">
          <div className="rh">Finished {done} 🌸 {queue.length ? "Start next?" : "Your queue is empty."}</div>
          {queue.slice(0, 3).map((m, i) => <button key={m.id} className={i ? "" : "top1"} onClick={begin(m.id)}>{i ? "" : "★ "}{m.title}</button>)}
          <button className="later" onClick={() => act(dispatch, "refill-skip")}>not now</button>
        </div>
      )}
      {s.queueOpen && (
        <div className="queue">
          <input className="find" placeholder={`search ${queue.length} books or authors…`} value={s.find || ""} onChange={(e) => dispatch({ type: "PATCH", patch: { find: e.target.value } })} />
          {queue.filter((m) => m.title.toLowerCase().includes((s.find || "").trim().toLowerCase())).map((m) => (
            <div className="qi" key={m.id}>
              <span className="t" title={m.title}>{m.title}</span>
              <button title="notes and excerpts" onClick={() => dispatch({ type: "NOTES", id: m.id })}>✎{(m.notes || []).length || ""}</button>
              <button title="start reading" onClick={begin(m.id)}>▶</button>
              <button title="remove" onClick={() => act(dispatch, `remove ${m.id}`)}>×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------- today tab ----------
// two videos a day; tick one and there is room for a public after-thought
const Watch = ({ s, dispatch }) => {
  const picks = (s.data.watch && s.data.watch.picks) || [];
  const run1 = (cmd) => (e) => { e.stopPropagation(); act(dispatch, cmd); };
  const saveNote = (v, el) => { if (el.value.trim() !== v.note) act(dispatch, `video-note ${v.id} '${b64(el.value.trim())}'`); };
  return (
    <div className="watch" {...noDrag}>
      {!picks.length && <div className="empty"><span className="spin" />finding today's videos…</div>}
      {picks.map((v) => (
        <div className={`vid ${v.watched ? "seen" : ""}`} key={v.id}>
          <div className="vrow">
            <button className="tick" title={v.watched ? "watched" : "mark as watched"} onClick={run1(`video-watched ${v.id}`)}>{v.watched ? "✓" : ""}</button>
            <span className="vt" title={`${v.title} · ${v.channel}`} onClick={run1(`video-open ${v.id}`)}>{v.title}</span>
            {!v.watched && <button title="something else" onClick={run1(`video-skip ${v.id}`)}>↻</button>}
          </div>
          <div className="vsub">{v.field} · {v.len}</div>
          {v.watched && <input key={v.note} defaultValue={v.note} maxLength={600} placeholder="after-thought (optional, public)"
                               onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => saveNote(v, e.currentTarget)} />}
        </div>
      ))}
    </div>
  );
};

const Today = ({ s, dispatch }) => {
  const hs = s.data.habits;
  if (!hs.length) return <div className="empty">No habits yet. Press + to add one.</div>;
  const set = (h, n) => act(dispatch, `habit-set ${h.id} ${n}`);
  const live = hs.filter((h) => !h.off);   // rest-day habits (e.g. office on Sunday) don't count today
  const total = live.reduce((a, h) => a + h.target, 0) || 1, done = live.reduce((a, h) => a + Math.min(h.count, h.target), 0);
  return [
    <Watch s={s} dispatch={dispatch} key="_watch" />,
    <div className="daybar" key="_bar"><i style={{ width: `${(100 * done) / total}%` }} /></div>,
    s.data.log && <div className="fromlog" key="_log" title="from the Daily Log app, checked every 10 min">{s.data.log.protein_g} of {s.data.log.protein_target} g protein · {s.data.log.kcal} kcal</div>,
    ...hs.map((h) => {
      const full = h.count >= h.target;
      return (
        <div className={`habit ${full ? "full" : ""} ${h.off && !full ? "rest" : ""}`} key={h.id} onClick={click(() => set(h, full ? 0 : h.count + 1))}>
          <span className="lbl">{h.label}</span>
          {h.off && !full && <span className="when rest" title="not on today's schedule">rest day</span>}
          {!full && !h.off && (h.due || h.next) && <span className={`when ${h.due ? "due" : ""}`} title={h.due ? `reminder was at ${h.due}` : "next reminder"}>{h.due ? "⏰ " : ""}{h.due || h.next}</span>}
          <span className="week" title="last 7 days">{h.week.map((w, n) => <i key={n} className={w === null ? "off" : w ? "on" : ""} />)}</span>
          <span className="streak" title="days in a row">{h.streak ? `🔥${h.streak}` : ""}</span>
          <span className="dots" {...noDrag}>
            {Array.from({ length: h.target }, (_, n) => (
              <span key={n} className={`dot ${n < h.count ? "on" : ""}`} title={`${n + 1} of ${h.target}`}
                    onClick={(e) => { e.stopPropagation(); set(h, h.count === n + 1 ? n : n + 1); }}>{h.target === 1 && full ? "✓" : ""}</span>
            ))}
          </span>
          <button className="rm" title="edit name, times a day, reminders" {...noDrag} onClick={(e) => { e.stopPropagation(); dispatch({ type: "MODAL", modal: "habit", edit: h }); }}>✎</button>
          <button className="rm" title="remove habit (history is kept)" {...noDrag} onClick={(e) => { e.stopPropagation(); act(dispatch, `habit-remove ${h.id}`); }}>×</button>
        </div>
      );
    }),
  ];
};

// ---------- pop-ups ----------
const sub = (r) => [r.author, r.year, r.total ? `${r.total} ${r.unit === "p" ? "pages" : r.unit === "vol" ? "vols" : "ch"}` : r.ongoing ? "ongoing" : null].filter(Boolean).join(" · ");

const Recs = ({ s, dispatch }) => {
  const r = s.data.recs || { items: [] };
  const look = () => { dispatch({ type: "PATCH", patch: { data: { ...s.data, recs: { ...r, busy: true, error: null } } } }); act(dispatch, "recommend"); };
  return (
    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
      <h3>combos · blinkit → zepto → amazon → flipkart</h3>
      <div className="row">
        <span className="hint grow">{r.busy ? <span><span className="spin" />searching, a few minutes…</span> : r.error || (r.at ? `found ${new Date(r.at * 1000).toLocaleDateString()} · check the price in the store` : "Nothing searched yet.")}</span>
        <button className="cta" disabled={r.busy} onClick={look}>{r.items.length ? "Search again" : "Find books"}</button>
      </div>
      <div className="results">
        {r.items.map((x, n) => (
          <div className="res" key={x.url}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="rt"><span className="tag">{x.store}</span><b>{x.price}</b> · {x.name}</div>
              <div className="rs" title={x.books.join(", ")}>{x.books.join(" · ")}</div>
            </div>
            <button onClick={() => act(dispatch, `rec-open ${n}`)}>open</button>
            <button disabled={!x.fresh} onClick={() => act(dispatch, `rec-queue ${n}`)}>{x.fresh ? "queue" : "queued ✓"}</button>
          </div>
        ))}
      </div>
    </div>
  );
};

// notes and excerpts for one book; the draft survives closing the window
const Notes = ({ s, dispatch }) => {
  const book = [...s.data.shelf, ...(s.data.queue || [])].find((b) => b.id === s.noteBook);
  if (!book) return null;
  const d = { id: book.id, type: "note", text: "", page: "", public: false, ...(s.draft && s.draft.id === book.id ? s.draft : {}) };
  const set = (p) => dispatch({ type: "PATCH", patch: { draft: { ...d, ...p } } });
  const save = () => { if (!d.text.trim()) return; act(dispatch, `note-add ${book.id} '${b64(JSON.stringify(d))}'`); dispatch({ type: "PATCH", patch: { draft: null } }); };
  return (
    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
      <h3>{book.title.split(" — ")[0]}</h3>
      <div className="notes">
        {(book.notes || []).map((n) => (
          <div className={`nt ${n.type}`} key={n.id}>
            <div className="ntx">{n.text}</div>
            <div className="row">
              <span className="rl">{n.page ? `p ${n.page} · ` : ""}{n.date.startsWith(String(new Date().getFullYear())) ? n.date.slice(5) : n.date}</span>
              <span className="grow" />
              <button className={`pill ${n.public ? "on" : ""}`} title="click to change" onClick={() => act(dispatch, `note-public ${book.id} ${n.id}`)}>{n.public ? "on the site" : "private"}</button>
              <button className="x" title="delete" onClick={() => act(dispatch, `note-del ${book.id} ${n.id}`)}>×</button>
            </div>
          </div>
        ))}
      </div>
      <textarea autoFocus placeholder={d.type === "excerpt" ? "copy the passage here…" : "what did you make of it?"} value={d.text} maxLength={3000}
                onChange={(e) => set({ text: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Escape") dispatch({ type: "MODAL", modal: null }); if (e.key === "Enter" && e.metaKey) save(); }} />
      <div className="row">
        {["note", "excerpt"].map((t) => <button key={t} className={`pill ${d.type === t ? "on" : ""}`} onClick={() => set({ type: t })}>{t}</button>)}
        <input className="pg" placeholder="page" value={d.page} onChange={(e) => set({ page: e.target.value })} />
        <button className={`pill ${d.public ? "on" : ""}`} onClick={() => set({ public: !d.public })}>{d.public ? "✓ publish to site" : "private"}</button>
        <span className="grow" />
        <button className="cta" disabled={!d.text.trim()} onClick={save}>Save</button>
      </div>
    </div>
  );
};

const AddBulk = ({ s, dispatch }) => {
  const close = () => dispatch({ type: "MODAL", modal: null });
  const save = () => { if (!s.bulk.trim() || s.saving) return; dispatch({ type: "PATCH", patch: { saving: true, queueOpen: true } }); act(dispatch, `bulk '${b64(s.bulk)}'`); close(); };
  return (
    <div className="bulk">
      <textarea placeholder="…or paste a list, one book per line" value={s.bulk} onChange={(e) => dispatch({ type: "PATCH", patch: { bulk: e.target.value } })}
                onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter" && e.metaKey) save(); }} />
      <div className="row"><span className="grow" /><button className="cta" disabled={!s.bulk.trim()} onClick={save}>Add to next up</button></div>
    </div>
  );
};

const AddBook = ({ s, dispatch }) => {
  const close = () => dispatch({ type: "MODAL", modal: null });
  const pick = (r) => { if (!r || r.on_shelf) return; act(dispatch, `add '${b64(JSON.stringify(r))}'`); dispatch({ type: "TAB", tab: 0 }); close(); };
  return (
    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
      <h3>add to reading</h3>
      <input className="q" autoFocus placeholder="Search manga, light novels, books…" value={s.q}
             onChange={(e) => typed(dispatch, e.target.value)}
             onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter") pick(s.results.find((r) => !r.on_shelf)); }} />
      {!s.q.trim() && <div className="hint">Results load as you type. Scroll down for more.</div>}
      {s.q.trim() && s.loading && !s.results.length && <div className="hint"><span className="spin" />searching…</div>}
      {s.q.trim() && !s.loading && !s.results.length && s.page > 0 && <div className="hint">Nothing found. Try another spelling.</div>}
      {s.results.length > 0 && (
        <div className="results" onScroll={(e) => { const l = e.currentTarget; if (s.more && !s.loading && l.scrollTop + l.clientHeight > l.scrollHeight - 60) search(dispatch, s.q, s.page + 1); }}>
          {s.results.map((r) => (
            <div className={`res ${r.on_shelf ? "has" : ""}`} key={r.source_id} onClick={() => pick(r)}>
              {r.cover ? <img className="cover" src={r.cover} /> : <div className="cover" />}
              <div style={{ minWidth: 0 }}>
                <div className="rt"><span className={`tag ${r.kind === "book" ? "book" : r.kind === "light novel" ? "ln" : ""}`}>{r.kind}</span>{r.title}</div>
                <div className="rs">{r.on_shelf ? "already on your shelf" : sub(r)}</div>
              </div>
            </div>
          ))}
          <div className="more">{s.loading ? <span><span className="spin" />loading more…</span> : s.more ? "scroll for more" : "that's everything"}</div>
        </div>
      )}
      {!s.q.trim() && <AddBulk s={s} dispatch={dispatch} />}
    </div>
  );
};

// spread n reminder times across the day (9:00 → 21:00)
const spread = (n) => Array.from({ length: n }, (_, k) => {
  const m = n === 1 ? 9 * 60 : Math.round(9 * 60 + (12 * 60 * k) / (n - 1));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

const AddHabit = ({ s, dispatch }) => {
  const close = () => dispatch({ type: "MODAL", modal: null });
  const patch = (p) => dispatch({ type: "HABIT_FORM", patch: p });
  const on = s.hTimes.length > 0;
  const setTarget = (n) => patch({ hTarget: n, hTimes: on ? (s.hTimes.length === n ? s.hTimes : spread(n)) : [] });
  const save = () => {
    if (!s.hLabel.trim()) return;
    const spec = b64(JSON.stringify({ label: s.hLabel, target: s.hTarget, remind: s.hTimes.filter(Boolean), days: s.hDays }));
    act(dispatch, s.hEdit ? `habit-update ${s.hEdit} '${spec}'` : `habit-add '${spec}'`);
    dispatch({ type: "TAB", tab: 1 }); close();
  };
  return (
    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
      <h3>{s.hEdit ? "edit habit" : "new daily habit"}</h3>
      <input className="q" autoFocus placeholder="e.g. protein, 10k steps, read 20 pages" value={s.hLabel}
             onChange={(e) => patch({ hLabel: e.target.value })}
             onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") close(); }} />
      <div className="row">
        <span className="rl">times a day</span>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} className={`pill ${s.hTarget === n ? "on" : ""}`} onClick={() => setTarget(n)}>{n}×</button>
        ))}
      </div>
      <div className="row">
        <span className="rl">on</span>
        <span className="days">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => {
            const all = !s.hDays.length, picked = all || s.hDays.includes(i);
            const toggle = () => {
              const cur = all ? [0, 1, 2, 3, 4, 5, 6] : s.hDays;
              const next = picked ? cur.filter((x) => x !== i) : [...cur, i].sort();
              if (next.length) patch({ hDays: next.length === 7 ? [] : next });
            };
            return <button key={i} className={`pill ${picked ? "on" : ""}`} title={["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]} onClick={toggle}>{d}</button>;
          })}
        </span>
      </div>
      <div className="row">
        <span className="rl">remind me</span>
        <button className={`pill ${on ? "on" : ""}`} onClick={() => patch({ hTimes: spread(s.hTarget) })}>on</button>
        <button className={`pill ${!on ? "on" : ""}`} onClick={() => patch({ hTimes: [] })}>off</button>
      </div>
      {on && (
        <div className="row times">
          <span className="rl">at</span>
          {s.hTimes.map((t, i) => (
            <input key={i} type="time" className="time" value={t}
                   onChange={(e) => { const ts = [...s.hTimes]; ts[i] = e.target.value; patch({ hTimes: ts }); }} />
          ))}
        </div>
      )}
      <div className="row">
        <span className="grow" />
        <button className="cta" disabled={!s.hLabel.trim()} onClick={save}>{s.hEdit ? "Save" : "Add"}</button>
      </div>
    </div>
  );
};

// ---------- widget ----------
export const render = (s, dispatch) => {
  if (!s.data) return null;
  const hs = s.data.habits, doneH = hs.filter((h) => !h.off && h.count >= h.target).length, liveH = hs.filter((h) => !h.off).length;
  const reading = s.data.shelf.filter((m) => m.status === "reading").length;
  const tabs = [["reading", reading ? `${reading}` : ""], ["today", liveH ? `${doneH}/${liveH}` : ""]];
  return (
    <div>
      <div className="root" {...drag("sakura-pos4-manga", vars(s.th, "manga"))}>
        <div className="head">
          {tabs.map(([name, n], i) => (
            <span key={name} className={`tab ${s.tab === i ? "on" : ""}`} onClick={click(() => dispatch({ type: "TAB", tab: i }))}>{name}{n && <small>{n}</small>}</span>
          ))}
          {s.tab === 0 && (
            <span className="quick" {...noDrag}>
              {(s.data.queue || []).length > 0 && <button title="next up" onClick={() => dispatch({ type: "PATCH", patch: { queueOpen: !s.queueOpen } })}>{s.queueOpen ? "▾" : "▸"} {s.data.queue.length}</button>}
              <button title="find combos" onClick={() => dispatch({ type: "MODAL", modal: "recs" })}>✨</button>
            </span>
          )}
          <button className="add" title={s.tab === 0 ? "add a manga or book" : "add a habit"} {...noDrag}
                  onClick={() => dispatch({ type: "MODAL", modal: s.tab === 0 ? "book" : "habit" })}>+</button>
        </div>
        {s.tab === 0 && (s.data.refill || (s.queueOpen && (s.data.queue || []).length))
          ? <Next s={s} dispatch={dispatch} />
          : <div className={`list ${s.tab === 1 ? "tall" : ""}`} key={s.tab}>{s.tab === 0 ? <Reading s={s} dispatch={dispatch} /> : <Today s={s} dispatch={dispatch} />}</div>}
      </div>
      {s.modal && (
        <div className="backdrop" style={vars(s.th, "manga")} onMouseDown={() => dispatch({ type: "MODAL", modal: null })}>
          {s.modal === "book" ? <AddBook s={s} dispatch={dispatch} /> : s.modal === "recs" ? <Recs s={s} dispatch={dispatch} /> : s.modal === "notes" ? <Notes s={s} dispatch={dispatch} /> : <AddHabit s={s} dispatch={dispatch} />}
        </div>
      )}
    </div>
  );
};
