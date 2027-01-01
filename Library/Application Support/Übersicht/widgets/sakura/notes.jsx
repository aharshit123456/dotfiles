// 📌 Sticky notes: little paper task lists you can put anywhere on the desktop.
//   pad (next to the cpu/mem pills)  click = new note, ready to type
//   on a note   type + Enter adds a task ("a; b; c" adds three) · click a task: added → working on it → done · double-click to edit it
//               drag the note anywhere · hover for ● colour and × remove (↩ on the pad brings it back)
//   from anywhere: Raycast "Sticky Note", or  note "groceries: milk; eggs"  in a terminal
// Data + logic: ~/.config/sakura-widgets/notes.py  ->  ~/.local/share/sakura-widgets/notes.json
import { css, run } from "uebersicht";

const PY = "/opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/notes.py --widget";
export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; cat $HOME/.local/share/sakura-widgets/notes.json 2>/dev/null || echo '{}'";
export const refreshFrequency = 3000;

const parse = (out) => { try { return JSON.parse(out); } catch (e) { return null; } };
export const initialState = { th: {}, notes: [], undo: 0, focus: null, edit: null, busy: 0 };
export const updateState = (ev, s) => {
  switch (ev.type) {
    case "UB/COMMAND_RAN": {
      const o = ev.output || "", i = o.indexOf("@@@"), d = parse(o.slice(i + 3));
      const th = parse(o.slice(0, i)) || s.th;
      if (s.busy || !d) return { ...s, th };           // a click is still being saved: don't flash the old state
      return { ...s, th, notes: d.notes || [], undo: Array.isArray(d.undo) ? d.undo.length : d.undo || 0 };
    }
    case "LOCAL": return { ...s, busy: s.busy + 1, notes: ev.notes ? ev.notes(s.notes) : s.notes };
    case "SAVED": {
      const busy = Math.max(0, s.busy - 1);
      if (!ev.data || busy) return { ...s, busy };
      const fresh = ev.focusNew && ev.data.notes.find((n) => !n.items.length && !n.title);
      return { ...s, busy, notes: ev.data.notes, undo: ev.data.undo, focus: fresh ? fresh.id : s.focus };
    }
    case "EDIT": return { ...s, edit: ev.id };
    case "FOCUSED": return { ...s, focus: null };
    default: return s;
  }
};

// text goes over as base64, never raw into the shell
const b64 = (str) => btoa(unescape(encodeURIComponent(str)));
const act = (dispatch, args, notes, focusNew) => {
  dispatch({ type: "LOCAL", notes });
  return run(`${PY} ${args}`).then((out) => dispatch({ type: "SAVED", data: parse(out), focusNew })).catch(() => dispatch({ type: "SAVED" }));
};
const patch = (id, fn) => (notes) => notes.map((n) => (n.id === id ? fn(n) : n));

const next = (k) => (k.done ? { ...k, done: false } : k.doing ? { ...k, doing: false, done: true } : { ...k, doing: true });
const pending = {};                                    // a single click waits, so a double-click only edits

// ---------- drag; a drag never counts as a click ----------
let moved = false;
const dragger = (el, e, x, y, done) => {
  const sx = e.clientX, sy = e.clientY; let nx = x, ny = y; moved = false;
  const move = (ev) => {
    if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved = true;
    if (!moved) return;
    nx = Math.max(-60, Math.min(window.innerWidth - 60, x + ev.clientX - sx));
    ny = Math.max(24, Math.min(window.innerHeight - 40, y + ev.clientY - sy));
    el.style.left = `${nx}px`; el.style.top = `${ny}px`; el.classList.add("held");
  };
  const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); el.classList.remove("held"); if (moved) done(nx, ny); };
  window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
};
const click = (fn) => (e) => { e.stopPropagation(); if (!moved) fn(e); };
const noDrag = { onMouseDown: (e) => { e.stopPropagation(); moved = false; } };

const PAPER = ["#ffd3e2", "#fff0a8", "#c9f0d8", "#d9d0ff", "#c6e6ff"];   // pink, yellow, mint, lavender, sky
const tilt = (id) => ((parseInt(id.slice(0, 4), 16) % 33) - 16) / 10;    // -1.6° … 1.6°, steady per note

export const className = css`
  left: 0; top: 0; z-index: 5; font-family: -apple-system, sans-serif;
  -webkit-user-select: none; user-select: none; cursor: default;
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .pad { position: absolute; left: 296px; top: 208px; display: flex; align-items: center; gap: 8px; color: #3a2440; }
  .pad .new { width: 24px; height: 24px; border-radius: 3px; background: #fff0a8; font-size: 16px; line-height: 23px; transform: rotate(-4deg);
              box-shadow: 2px 2px 0 -0.5px #ffd3e2, 4px 4px 0 -1px #c6e6ff, 0 3px 10px rgba(0, 0, 0, 0.4); transition: transform 0.15s; }
  .pad .new:hover { transform: rotate(0) scale(1.12); }
  .pad .undo { height: 18px; padding: 0 7px; border-radius: 9px; font-size: 10px; color: #f3ecff; background: rgba(18, 10, 28, 0.55); opacity: 0; transition: opacity 0.15s; }
  .pad:hover .undo { opacity: 1; }
  .note { position: absolute; width: 150px; min-height: 92px; box-sizing: border-box; padding: 17px 11px 9px; border-radius: 2px 2px 12px 2px;
          color: #35223c; background: var(--paper); background-image: linear-gradient(165deg, rgba(255, 255, 255, 0.4), transparent 45%, rgba(60, 20, 60, 0.07));
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25), 0 9px 20px rgba(0, 0, 0, 0.32); transform: rotate(var(--tilt)); cursor: grab;
          animation: stick 0.22s ease-out; transition: transform 0.15s, box-shadow 0.15s; }
  .note:hover { transform: rotate(0); z-index: 2; }
  .note.held { transform: rotate(0) scale(1.04); z-index: 3; cursor: grabbing; box-shadow: 0 18px 34px rgba(0, 0, 0, 0.42); }
  .tape { position: absolute; left: 50%; top: -7px; width: 46px; height: 14px; margin-left: -23px; transform: rotate(-2deg);
          background: rgba(255, 255, 255, 0.5); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14); pointer-events: none; }
  .tools { position: absolute; right: 6px; top: 4px; display: flex; align-items: center; gap: 7px; opacity: 0; transition: opacity 0.15s; }
  .note:hover .tools { opacity: 0.75; }
  .tools button:hover { opacity: 0.5; }
  .tools .dot { width: 9px; height: 9px; border-radius: 50%; box-shadow: 0 0 0 1px rgba(53, 34, 60, 0.45); }
  .tools .x { font-size: 14px; line-height: 12px; }
  .title { font: 700 13px/1.25 Noteworthy, "Marker Felt", sans-serif; margin: 0 0 3px; overflow-wrap: anywhere; }
  .items { max-height: 190px; overflow-y: auto; overscroll-behavior: contain; }
  .items::-webkit-scrollbar { display: none; }
  .it { display: flex; gap: 6px; align-items: flex-start; padding: 1px 0; font: 400 12.5px/1.3 Noteworthy, "Marker Felt", sans-serif; cursor: pointer; overflow-wrap: anywhere; }
  .it .box { flex: none; width: 10px; height: 10px; margin-top: 3.5px; border: 1.2px solid rgba(53, 34, 60, 0.6); border-radius: 3px; font: 700 9px/10px -apple-system, sans-serif; text-align: center; }
  .it:hover .box { background: rgba(53, 34, 60, 0.12); }
  .it .tx { flex: 1; min-width: 0; }
  .it.doing .box { border-color: #d9480f; background: linear-gradient(90deg, #f76707 50%, transparent 50%); }
  .it.doing .tx { font-weight: 700; color: #a8380a; }
  .it.done .tx { text-decoration: line-through; opacity: 0.45; }
  .it.done .box { background: rgba(53, 34, 60, 0.7); border-color: transparent; color: #fff; }
  .note.fc { border-top: 5px solid #1c7ed6; padding-top: 12px; }
  .badge { position: absolute; left: 6px; top: 3px; padding: 0 5px; border-radius: 6px; font: 700 8.5px/12px -apple-system, sans-serif; color: #fff; background: #1c7ed6; }
  input { width: 100%; box-sizing: border-box; font: 400 12.5px/1.3 Noteworthy, "Marker Felt", sans-serif; color: #35223c; background: none; border: 0; outline: none;
          padding: 2px 0; -webkit-user-select: text; user-select: text; cursor: text; }
  input::placeholder { color: rgba(53, 34, 60, 0.42); }
  .add { border-bottom: 1px dashed transparent; }
  .add:focus { border-bottom-color: rgba(53, 34, 60, 0.4); }
  .all { font-size: 9.5px; opacity: 0.55; letter-spacing: 0.04em; }
  @keyframes stick { from { opacity: 0; transform: translateY(-10px) rotate(4deg) scale(1.06); } }
`;

const Note = ({ n, s, dispatch }) => {
  const save = (item, text) => {
    dispatch({ type: "EDIT", id: null });
    const t = text.trim();
    if (t === item.text) return;
    act(dispatch, `edit ${n.id} ${item.id} '${b64(t)}'`, patch(n.id, (m) => ({ ...m, items: t ? m.items.map((i) => (i.id === item.id ? { ...i, text: t } : i)) : m.items.filter((i) => i.id !== item.id) })));
  };
  const add = (el) => {
    const t = el.value.trim();
    if (!t) return;
    el.value = "";
    act(dispatch, `add ${n.id} '${b64(t)}'`);
  };
  const left = n.items.filter((i) => !i.done).length;
  const tick = (i) => act(dispatch, `tick ${n.id} ${i.id}`, patch(n.id, (m) => ({ ...m, items: m.items.map((k) => (k.id === i.id ? next(k) : k)) })));
  return (
    <div className={`note ${n.fc ? "fc" : ""}`} style={{ left: `${n.x}px`, top: `${n.y}px`, "--paper": PAPER[n.color % PAPER.length], "--tilt": `${tilt(n.id)}deg` }}
         onMouseDown={(e) => { if (e.button === 0) dragger(e.currentTarget, e, n.x, n.y, (x, y) => act(dispatch, `move ${n.id} ${Math.round(x)} ${Math.round(y)}`, patch(n.id, (m) => ({ ...m, x, y })))); }}>
      <span className="tape" />
      {n.fc && <span className="badge">FC</span>}
      <span className="tools" {...noDrag}>
        <button title={n.fc ? "FamCare note · click to make personal" : "mark this note as FamCare"} onClick={() => act(dispatch, `fc ${n.id}`, patch(n.id, (m) => ({ ...m, fc: !m.fc })))}>fc</button>
        <button className="dot" title="next colour" onClick={() => act(dispatch, `color ${n.id}`, patch(n.id, (m) => ({ ...m, color: (m.color + 1) % PAPER.length })))} />
        <button className="x" title="remove note" onClick={() => act(dispatch, `drop ${n.id}`, (ns) => ns.filter((m) => m.id !== n.id))}>×</button>
      </span>
      {n.title && <div className="title">{n.title}</div>}
      <div className="items">
        {n.items.map((i) => s.edit === i.id ? (
          <input key={i.id} autoFocus defaultValue={i.text} {...noDrag}
                 onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = i.text; e.currentTarget.blur(); } }}
                 onBlur={(e) => save(i, e.currentTarget.value)} />
        ) : (
          <div key={i.id} className={`it ${i.done ? "done" : i.doing ? "doing" : ""}`} title={`${i.done ? "done" : i.doing ? "working on it" : "added"} · click: next state · double-click: edit`}
               onDoubleClick={click(() => { clearTimeout(pending[i.id]); dispatch({ type: "EDIT", id: i.id }); })}
               onClick={click((e) => { if (e.detail > 1) return; clearTimeout(pending[i.id]); pending[i.id] = setTimeout(() => tick(i), 220); })}>
            <span className="box">{i.done ? "✓" : ""}</span><span className="tx">{i.text}</span>
          </div>
        ))}
      </div>
      <input className="add" placeholder={n.items.length ? "+ add" : "what needs doing?"} {...noDrag}
             ref={(el) => { if (el && s.focus === n.id) setTimeout(() => { el.focus(); dispatch({ type: "FOCUSED" }); }, 0); }}
             onKeyDown={(e) => { if (e.key === "Enter") add(e.currentTarget); if (e.key === "Escape") { e.currentTarget.value = ""; e.currentTarget.blur(); } }}
             onBlur={(e) => add(e.currentTarget)} />
      {n.items.length > 1 && !left && <div className="all">all done 🌸</div>}
    </div>
  );
};

export const render = (s, dispatch) => (
  <div>
    <div className="pad">
      <button className="new" title="new sticky note" onClick={() => act(dispatch, "new", null, true)}>+</button>
      {s.undo > 0 && <button className="undo" title="bring back the last thing removed" onClick={() => act(dispatch, "undo")}>↩ undo</button>}
    </div>
    {s.notes.map((n) => <Note key={n.id} n={n} s={s} dispatch={dispatch} />)}
  </div>
);
