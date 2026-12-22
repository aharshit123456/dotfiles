// 🛠 Compact open-PR list (all orgs), CI dot + review tag. Refreshes every 5 min.
//   double-click a PR: popup with its summary, goldens, checks, files and talk (Esc or click outside closes it)
//   goldens tab: the "Golden coverage" list the praja workflow comments, with the goldens each file changed; click one for before / after / changed pixels, ← → for the next
// Data: ~/.config/sakura-widgets/work.sh (list) and pr.py (one PR, read only)
import { css, run } from "uebersicht";

export const command = "cat $HOME/.cache/sakura-widgets/wall-theme.json 2>/dev/null || echo '{}'; echo '@@@'; $HOME/.config/sakura-widgets/work.sh";
export const refreshFrequency = 300000;

// ---------- state ----------
const PR = "/opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/pr.py";
export const initialState = { output: "", open: null, data: null, err: null, tab: "summary", gold: null, pick: null, file: null };
export const updateState = (ev, s) => {
  switch (ev.type) {
    case "UB/COMMAND_RAN": return { ...s, output: ev.output || s.output };
    case "OPEN": return { ...s, open: ev.pr, data: ev.data || null, err: null, tab: "summary", gold: ev.gold || null, pick: null, file: null };
    case "PR": return s.open && s.open.url === ev.url ? { ...s, data: ev.data || s.data, err: ev.err || null } : s;   // ignore answers for a PR closed meanwhile
    case "GOLD": return s.open && s.open.url === ev.url ? { ...s, gold: ev.gold } : s;
    case "PICK": return { ...s, pick: ev.path };
    case "FILE": return { ...s, file: ev.file };
    case "TAB": return { ...s, tab: ev.tab, pick: null };
    case "CLOSE": return { ...s, open: null, data: null, err: null };
    default: return s;
  }
};

const seen = {};   // last details per PR, so reopening is instant (still refreshed)
const golds = {};  // same for the goldens, kept 5 min (their links expire)
const isGolden = (path) => /(golden|snapshot|screenshot)[^/]*\/.*\.(png|jpe?g|webp)$/i.test(path);
const isUi = (label) => /^(ui\b|needs-golden)/i.test(label);   // set by the workflow
const fetchGold = (dispatch, d) => {
  const url = d.url, old = golds[url];
  if (old && old.updatedAt === d.updatedAt && Date.now() - old.at < 300000) return;
  if (!d.labels.some((l) => isUi(l.name)) && d.changedFiles <= d.files.length && !d.files.some((f) => isGolden(f.path))) return dispatch({ type: "GOLD", url, gold: { items: [] } });
  run(`${PR} goldens '${url}'`).then((out) => {
    const gold = { ...JSON.parse(out), at: Date.now(), updatedAt: d.updatedAt };
    if (!gold.error) golds[url] = gold;
    dispatch({ type: "GOLD", url, gold });
  }).catch(() => dispatch({ type: "GOLD", url, gold: { error: "Couldn't load the goldens" } }));
};
const fetchPr = (dispatch, url, again) => {
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(url)) return;
  run(`${PR} '${url}'`).then((out) => {
    const d = JSON.parse(out);
    if (d.error) return dispatch({ type: "PR", url, err: d.error });
    seen[url] = d;
    dispatch({ type: "PR", url, data: d });
    if (again) fetchGold(dispatch, d);
    if (again && d.state === "OPEN" && d.mergeable === "UNKNOWN") setTimeout(() => fetchPr(dispatch, url, false), 3000);   // GitHub works out conflicts on first ask
  }).catch(() => dispatch({ type: "PR", url, err: "Couldn't load this PR" }));
};
const openPr = (dispatch, p) => { dispatch({ type: "OPEN", pr: p, data: seen[p.url], gold: golds[p.url] }); fetchPr(dispatch, p.url, true); };
const browse = (url) => { if (/^https:\/\/[^\s'\\]+$/.test(url || "")) run(`open '${url}'`); };   // safe inside single quotes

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
  .list .row { cursor: pointer; border-radius: 6px; }
  .list .row:hover .title { color: var(--accent); }

  /* ---------- popup ---------- */
  .backdrop { position: fixed; inset: 0; z-index: 50; background: rgba(10, 5, 18, 0.5); display: flex; align-items: center; justify-content: center;
              text-shadow: none; animation: fade 0.16s ease-out; }
  .pr { width: 680px; height: 600px; max-height: 80vh; display: flex; flex-direction: column; border-radius: 20px; overflow: hidden; outline: none;
        background: radial-gradient(120% 60% at 0% 0%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 70%), rgba(26, 16, 40, 0.94);
        -webkit-backdrop-filter: blur(28px) saturate(1.4); backdrop-filter: blur(28px) saturate(1.4);
        box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(255, 255, 255, 0.09); animation: rise 0.24s cubic-bezier(0.2, 0.9, 0.3, 1.15); }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .top { padding: 20px 24px 0; }
  .line { display: flex; align-items: center; gap: 8px; font-size: 11.5px; }
  .line .name { color: var(--accent); font-weight: 600; }
  .line .x { margin-left: auto; width: 24px; height: 24px; border-radius: 50%; font-size: 16px; line-height: 22px; background: rgba(255, 255, 255, 0.08); }
  .line .x:hover { background: rgba(255, 255, 255, 0.18); }
  .pill { font-size: 10px; font-weight: 600; padding: 2px 8px; border-radius: 9px; white-space: nowrap; background: rgba(255, 255, 255, 0.1); }
  .ok { color: #8ff0d0; } .fail { color: #ff8fa8; } .wait { color: #ffe58a; } .skip { color: #a795bd; }
  .pr h2 { margin: 9px 0 9px; font-size: 19px; line-height: 1.28; font-weight: 650; letter-spacing: -0.01em; -webkit-user-select: text; user-select: text; overflow-wrap: anywhere;
           display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .by { display: flex; align-items: center; gap: 7px; font-size: 11.5px; color: #c9b9dc; min-width: 0; }
  .av { width: 18px; height: 18px; border-radius: 50%; flex: none; background: rgba(255, 255, 255, 0.12); }
  .branch { font: 10.5px ui-monospace, Menlo, monospace; padding: 2px 7px; border-radius: 6px; background: rgba(255, 255, 255, 0.08); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 15px; }
  .stat { padding: 9px 12px; border-radius: 12px; background: rgba(255, 255, 255, 0.055); min-width: 0; }
  .stat small { display: block; font-size: 10px; color: #b3a2c8; margin-bottom: 2px; }
  .stat span { font-size: 13px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .tabs { display: flex; gap: 20px; margin-top: 15px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); font-size: 12px; }
  .tabs button { padding: 0 0 9px; color: #b3a2c8; border-bottom: 2px solid transparent; margin-bottom: -1px; }
  .tabs button:hover { color: #f3ecff; }
  .tabs .on { color: #fff; font-weight: 600; border-bottom-color: var(--accent); }
  .tabs i { font-style: normal; font-size: 10px; opacity: 0.7; margin-left: 5px; }
  .body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 14px 24px 20px; font-size: 12.5px; line-height: 1.55; }
  .body::-webkit-scrollbar { width: 6px; } .body::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.16); border-radius: 3px; }
  .foot { display: flex; align-items: center; gap: 12px; padding: 12px 24px; font-size: 11px; color: #b3a2c8; background: rgba(0, 0, 0, 0.18); }
  .foot .go { margin-left: auto; padding: 7px 15px; border-radius: 10px; font-size: 12px; font-weight: 600; color: #1d1029; background: var(--accent); }
  .foot .go:hover { filter: brightness(1.1); }
  .tagrow { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .it { display: flex; align-items: center; gap: 9px; padding: 6px 8px; margin: 0 -8px; border-radius: 8px; }
  .it.link { cursor: pointer; } .it.link:hover { background: rgba(255, 255, 255, 0.06); }
  .it .mark { width: 14px; text-align: center; font-weight: 700; flex: none; }
  .it .grow { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .it .dim, .dim { color: #a795bd; font-size: 11px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .it .path { font: 11px ui-monospace, Menlo, monospace; }
  .it .path em { font-style: normal; color: #a795bd; }
  .meter { display: flex; width: 54px; height: 5px; border-radius: 3px; overflow: hidden; background: rgba(255, 255, 255, 0.1); flex: none; }
  .meter b { background: #8ff0d0; } .meter u { background: #ff8fa8; }
  .say { padding: 12px 14px; margin-bottom: 10px; border-radius: 12px; background: rgba(255, 255, 255, 0.05); }
  .say .by { margin-bottom: 6px; } .say .by b { color: #f3ecff; } .say .by .dim { margin-left: auto; cursor: pointer; } .say .by .dim:hover { color: var(--accent); }
  .none { padding: 70px 0; text-align: center; color: #a795bd; }
  .bone { height: 11px; border-radius: 6px; margin: 13px 0; background: rgba(255, 255, 255, 0.09); animation: pulse 1.1s ease-in-out infinite alternate; }

  /* goldens */
  .pr { transition: width 0.22s ease, height 0.22s ease; }
  .pr.wide { width: 1000px; max-width: 92vw; height: 740px; max-height: 86vh; }
  .wide .stats { display: none; }
  .gold { display: flex; gap: 20px; height: 100%; }
  .side { width: 262px; flex: none; overflow-y: auto; margin-left: -10px; }
  .side::-webkit-scrollbar, .grid::-webkit-scrollbar { display: none; }
  .grid { flex: 1; min-width: 0; overflow-y: auto; padding: 3px 3px 10px; }
  .f { display: flex; gap: 8px; align-items: baseline; padding: 6px 10px; border-radius: 9px; cursor: pointer; line-height: 1.3; }
  .f:hover { background: rgba(255, 255, 255, 0.06); } .f.on { background: rgba(255, 255, 255, 0.12); }
  .f .mark { width: 12px; flex: none; font-weight: 700; } .f .n { margin-left: auto; font-size: 11px; color: #c9b9dc; font-variant-numeric: tabular-nums; }
  .f .w { min-width: 0; overflow-wrap: anywhere; font-size: 12px; } .f .w small { display: block; font-size: 10px; color: #a795bd; }
  .side .src { padding: 10px; font-size: 11px; color: #a795bd; cursor: pointer; } .side .src:hover { color: var(--accent); }
  .why { margin: 0 0 12px; font-size: 12px; color: #c9b9dc; }
  .shots { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .shot { cursor: pointer; min-width: 0; }
  .shot .frame { height: 250px; border-radius: 10px; overflow: hidden; background: rgba(255, 255, 255, 0.06); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08); transition: transform 0.15s, box-shadow 0.15s; }
  .shot:hover .frame { transform: translateY(-3px); box-shadow: 0 0 0 2px var(--accent), 0 12px 24px rgba(0, 0, 0, 0.4); }
  .shot img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
  .shot .cap { margin-top: 6px; font-size: 11px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .cmp { height: 100%; display: flex; flex-direction: column; }
  .cmp .nav { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-size: 12.5px; }
  .cmp .nav button { padding: 3px 11px; border-radius: 10px; background: rgba(255, 255, 255, 0.08); } .cmp .nav button:hover { background: rgba(255, 255, 255, 0.18); }
  .cmp .nav b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .cmp .nav .dim { margin-left: auto; }
  .trio { flex: 1; min-height: 0; overflow-y: auto; display: flex; justify-content: center; align-items: flex-start; gap: 16px; }
  .trio::-webkit-scrollbar { display: none; }
  .trio figure { margin: 0; flex: 1 1 0; max-width: 300px; min-width: 0; }
  .trio figcaption { position: sticky; top: 0; padding: 4px 0 7px; font-size: 11px; color: #c9b9dc; background: #1c112b; z-index: 1; }
  .trio img, .trio canvas { display: block; width: 100%; border-radius: 10px; background: rgba(255, 255, 255, 0.06); }

  /* GitHub's own rendered text */
  .md { -webkit-user-select: text; user-select: text; cursor: text; overflow-wrap: anywhere; color: #e6dcf3; }
  .md > :first-child { margin-top: 0; } .md > :last-child { margin-bottom: 0; }
  .md h1, .md h2, .md h3, .md h4, .md h5, .md h6 { display: block; font-size: 13.5px; line-height: 1.35; font-weight: 650; margin: 17px 0 6px; color: #fff; letter-spacing: 0; }
  .md h1 { font-size: 15.5px; } .md h2 { font-size: 14.5px; }
  .md p, .md ul, .md ol, .md pre, .md table, .md blockquote, .md details { margin: 0 0 10px; }
  .md ul, .md ol { padding-left: 20px; } .md li { margin: 3px 0; }
  .md a { color: var(--accent); text-decoration: none; cursor: pointer; } .md a:hover { text-decoration: underline; }
  .md code { font: 11px ui-monospace, Menlo, monospace; padding: 1px 5px; border-radius: 5px; background: rgba(255, 255, 255, 0.1); }
  .md pre { padding: 10px 12px; border-radius: 10px; background: rgba(0, 0, 0, 0.3); overflow-x: auto; font: 11px/1.5 ui-monospace, Menlo, monospace; }
  .md pre code { padding: 0; background: none; }
  .md blockquote { padding-left: 12px; border-left: 2px solid var(--accent); color: #c9b9dc; }
  .md table { display: block; overflow-x: auto; border-collapse: collapse; font-size: 11.5px; } .md th, .md td { padding: 5px 10px; text-align: left; border-bottom: 1px solid rgba(255, 255, 255, 0.1); }
  .md img { max-width: 100%; border-radius: 10px; } .md hr { border: 0; border-top: 1px solid rgba(255, 255, 255, 0.1); margin: 14px 0; }
  .md summary { cursor: pointer; color: #fff; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes rise { from { opacity: 0; transform: translateY(14px) scale(0.97); } }
  @keyframes pulse { to { opacity: 0.4; } }
`;

// ---------- popup ----------
const ago = (t) => {
  const m = Math.max(0, (Date.now() - new Date(t)) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${Math.floor(m)}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
};
const took = (c) => {
  const s = c.from && c.to ? Math.round((new Date(c.to) - new Date(c.from)) / 1000) : 0;
  return s <= 0 ? "" : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
const MARK = { ok: "✓", fail: "✕", wait: "•", skip: "–" };
const REVIEW = { APPROVED: ["approved", "ok"], CHANGES_REQUESTED: ["wants changes", "fail"], REQUESTED: ["asked to review", "wait"], COMMENTED: ["commented", "skip"], DISMISSED: ["dismissed", "skip"], PENDING: ["pending", "wait"] };
const status = (d) => d.state === "MERGED" ? ["Merged", "ok"] : d.state === "CLOSED" ? ["Closed", "fail"] : d.isDraft ? ["Draft", "skip"] : ["Open", "ok"];
const merge = (d) => d.state !== "OPEN" ? ["–", "skip"] : d.mergeable === "CONFLICTING" ? ["Conflicts", "fail"] : d.mergeable === "UNKNOWN" ? ["Checking…", "wait"]
  : d.mergeStateStatus === "BEHIND" ? ["Behind base", "wait"] : d.mergeStateStatus === "BLOCKED" ? ["Blocked", "wait"] : ["No conflicts", "ok"];
// an image that can't load (e.g. needs a GitHub login) becomes a plain link
const noBroken = (el) => {
  if (!el || el.dataset.watch) return;
  el.dataset.watch = "1";
  el.addEventListener("error", (e) => {
    if (e.target.tagName !== "IMG") return;
    const a = document.createElement("a");
    a.setAttribute("href", e.target.getAttribute("src")); a.textContent = "image ↗";
    e.target.replaceWith(a);
  }, true);
};
const Md = ({ text }) => (
  <div className="md" ref={noBroken} dangerouslySetInnerHTML={{ __html: text }}
       onClick={(e) => { const a = e.target.closest("a"); if (a) { e.preventDefault(); browse(a.getAttribute("href")); } }} />
);

const Tab = ({ d, tab }) => {
  if (tab === "checks") return d.checks.length ? (
    <div>
      {d.checks.map((c, i) => (
        <div className={c.url ? "it link" : "it"} key={i} onClick={() => browse(c.url)}>
          <span className={`mark ${c.kind}`}>{MARK[c.kind]}</span>
          <span className="grow">{c.name} {c.group && c.group !== c.name && <span className="dim">{c.group}</span>}</span>
          <span className="dim">{c.kind === "ok" ? took(c) : c.state}</span>
        </div>
      ))}
      {d.checksTotal > d.checks.length && <div className="dim">and {d.checksTotal - d.checks.length} more on GitHub</div>}
    </div>
  ) : <div className="none">No checks on this PR</div>;
  if (tab === "files") return (
    <div>
      {d.files.map((f) => {
        const cut = f.path.lastIndexOf("/") + 1, all = f.additions + f.deletions || 1;
        return (
          <div className="it" key={f.path} title={f.path}>
            <span className="grow path">{f.path.slice(cut)} <em>{f.path.slice(0, cut)}</em></span>
            {f.additions + f.deletions ? <span className="dim"><span className="ok">+{f.additions}</span> <span className="fail">−{f.deletions}</span></span> : <span className="dim">binary or moved</span>}
            <span className="meter"><b style={{ width: `${(100 * f.additions) / all}%` }} /><u style={{ width: `${(100 * f.deletions) / all}%` }} /></span>
          </div>
        );
      })}
      {d.changedFiles > d.files.length && <div className="dim">and {d.changedFiles - d.files.length} more on GitHub</div>}
    </div>
  );
  if (tab === "talk") return d.talk.length ? d.talk.map((c, i) => (
    <div className="say" key={i}>
      <div className="by"><img className="av" src={c.avatar} /><b>{c.login}</b>
        {c.state && <span className={(REVIEW[c.state] || ["", "skip"])[1]}>{(REVIEW[c.state] || [c.state.toLowerCase()])[0]}</span>}
        <span className="dim" onClick={() => browse(c.url)}>{ago(c.at)} ↗</span></div>
      {c.html ? <Md text={c.html} /> : <span className="dim">{c.inline ? `${c.inline} comment${c.inline > 1 ? "s" : ""} on the code` : "No message"}</span>}
    </div>
  )) : <div className="none">Nobody has said anything yet</div>;
  return (
    <div>
      {(d.labels.length > 0 || d.reviewers.length > 0) && (
        <div className="tagrow">
          {d.labels.map((l) => <span className="pill" key={l.name} style={{ boxShadow: `inset 0 0 0 1px #${l.color}` }}>{l.name}</span>)}
          {d.reviewers.map((r) => <span className="pill" key={r.login}>{r.login} <span className={(REVIEW[r.state] || ["", "skip"])[1]}>{(REVIEW[r.state] || [r.state.toLowerCase()])[0]}</span></span>)}
        </div>
      )}
      {d.body ? <Md text={d.body} /> : <div className="none">No description</div>}
    </div>
  );
};

// ---------- goldens ----------
const short = (path) => path.split("/").pop().replace(/\.\w+$/, "").replace(/_+/g, " ");
const KIND = { changed: ["Changed", "wait"], new: ["New", "ok"], gone: ["Removed", "fail"] };
const MARKS = { updated: ["✓", "ok"], covered: ["!", "wait"], none: ["✕", "fail"], other: ["+", "skip"] };
// rows of the list on the left: the workflow's own list, then whatever it doesn't mention
const rowsOf = (g) => {
  const rows = (g.list || []).map((r) => ({ ...r, items: g.items.filter((x) => (x.files || []).includes(r.file)) }));
  const rest = g.items.filter((x) => !(x.files || []).length);
  if (rest.length) rows.push({ file: rows.length ? "Not on the list" : "All goldens", status: "other", tests: [], items: rest });
  return rows;
};
const current = (s) => {
  const rows = s.gold && s.gold.items ? rowsOf(s.gold) : [];
  return rows.find((r) => r.file === s.file) || rows.find((r) => r.items.length) || rows[0];
};
const picked = (s) => (current(s) || { items: [] }).items;
const WHY = {
  updated: (r) => r.items.length ? null : "Its golden test was edited in this PR, but no image changed.",
  covered: (r) => `A golden renders this, but none was updated. If the look changed, regenerate it: ${r.tests.join(", ")}`,
  none: () => "No golden test renders this file, so nothing guards how it looks.",
  other: () => null,
};
const step = (s, dispatch, by) => {
  const list = picked(s), i = list.findIndex((g) => g.path === s.pick);
  if (i >= 0 && list[i + by]) dispatch({ type: "PICK", path: list[i + by].path });
};
const load = (src) => new Promise((ok, no) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = no; im.src = src; });
// draws "after" washed out, with every pixel that differs from "before" in pink
const drawDiff = (cv, g) => {
  if (!cv || cv.dataset.path === g.path) return;
  cv.dataset.path = g.path;
  const note = cv.parentNode.querySelector("i");
  Promise.all([load(g.before), load(g.after)]).then(([a, b]) => {
    const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
    const px = (im) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(im, 0, 0); return x.getImageData(0, 0, w, h); };
    const A = px(a).data, out = px(b), B = out.data;
    let n = 0, first = -1;
    for (let i = 0; i < B.length; i += 4) {
      const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]), Math.abs(A[i + 3] - B[i + 3]));
      if (d > 2) { n++; if (first < 0) first = Math.floor(i / 4 / w); B[i] = 255; B[i + 1] = 45; B[i + 2] = 120; B[i + 3] = 255; }
      else { const l = 205 + (0.3 * B[i] + 0.59 * B[i + 1] + 0.11 * B[i + 2]) * 0.19; B[i] = B[i + 1] = B[i + 2] = l; B[i + 3] = 255; }
    }
    cv.width = w; cv.height = h; cv.getContext("2d").putImageData(out, 0, 0);
    const box = cv.closest(".trio"), y = first < 0 ? 0 : (first / h) * cv.clientHeight;
    if (box && y > box.clientHeight * 0.6) box.scrollTop = y - 60;   // jump to the first change
    const pc = (100 * n) / (w * h);
    note.textContent = `${n === 0 ? "no visible change" : pc < 0.1 ? "under 0.1%" : `${pc.toFixed(1)}%`}${a.width !== b.width || a.height !== b.height ? `, size ${a.width}×${a.height} → ${b.width}×${b.height}` : ""}`;
  }).catch(() => { note.textContent = "couldn't compare"; });
};

const Goldens = ({ s, dispatch }) => {
  const g = s.gold;
  if (!g) return <div className="none">Loading the goldens…</div>;
  if (g.error) return <div className="none">{g.error}</div>;
  const rows = rowsOf(g), row = current(s);
  if (!row) return <div className="none">This PR is marked as a UI change, but it has no goldens</div>;
  const list = picked(s), i = list.findIndex((x) => x.path === s.pick), one = list[i];
  if (one) return (
    <div className="cmp">
      <div className="nav">
        <button onClick={() => dispatch({ type: "PICK", path: null })}>← Back</button>
        <b title={one.path}>{short(one.path)}</b><span className={KIND[one.kind][1]}>{KIND[one.kind][0]}</span>
        <span className="dim">{i + 1} of {list.length}</span>
        <button onClick={() => step(s, dispatch, -1)}>‹</button><button onClick={() => step(s, dispatch, 1)}>›</button>
      </div>
      <div className="trio" key={one.path}>
        {one.before && <figure><figcaption>Before</figcaption><img crossOrigin="anonymous" src={one.before} /></figure>}
        {one.after && <figure><figcaption>After</figcaption><img crossOrigin="anonymous" src={one.after} /></figure>}
        {one.before && one.after && <figure><figcaption>Changed pixels: <i style={{ fontStyle: "normal" }}>comparing…</i></figcaption><canvas ref={(el) => drawDiff(el, one)} /></figure>}
      </div>
    </div>
  );
  const why = WHY[row.status](row);
  return (
    <div className="gold">
      <div className="side">
        {rows.map((r) => {
          const cut = r.file.lastIndexOf("/") + 1;
          return (
            <div key={r.file} className={r === row || r.file === row.file ? "f on" : "f"} title={r.file} onClick={() => dispatch({ type: "FILE", file: r.file })}>
              <span className={`mark ${MARKS[r.status][1]}`}>{MARKS[r.status][0]}</span>
              <span className="w">{r.file.slice(cut)}{cut > 0 && <small>{r.file.slice(0, cut)}</small>}</span>
              <span className="n">{r.items.length || ""}</span>
            </div>
          );
        })}
        {g.listUrl && <div className="src" onClick={() => browse(g.listUrl)}>List from the workflow ↗</div>}
      </div>
      <div className="grid" key={row.file}>
        {why && <div className="why">{why}</div>}
        <div className="shots">
          {list.map((x) => (
            <div className="shot" key={x.path} title={x.path} onClick={() => dispatch({ type: "PICK", path: x.path })}>
              <div className="frame"><img loading="lazy" crossOrigin="anonymous" src={x.after || x.before} /></div>
              <div className="cap"><span className={KIND[x.kind][1]}>{KIND[x.kind][0]}</span> {short(x.path)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const Popup = ({ s, dispatch }) => {
  const d = s.data, p = s.open, close = () => dispatch({ type: "CLOSE" });
  const n = (k) => d.checks.filter((c) => c.kind === k).length;
  const ran = d ? d.checks.length - n("skip") : 0;
  const ci = !d || !ran ? ["None", "skip"] : n("fail") ? [`${n("fail")} failing`, "fail"] : n("wait") ? [`${n("wait")} running`, "wait"] : [`${n("ok")} passed`, "ok"];
  const review = d && (REVIEW[d.reviewDecision] || (d.reviewDecision === "REVIEW_REQUIRED" ? ["needed", "wait"] : ["none yet", "skip"]));
  const nGold = s.gold && s.gold.items ? s.gold.items.length : 0, listed = s.gold && s.gold.list ? s.gold.list.length : 0;
  const ui = d && (nGold > 0 || listed > 0 || (s.gold && s.gold.error) || d.labels.some((l) => isUi(l.name)) || (!s.gold && d.files.some((f) => isGolden(f.path))));
  const tabs = d ? [["summary", "Summary"], ...(ui ? [["goldens", "Goldens", nGold]] : []), ["checks", "Checks", d.checksTotal], ["files", "Files", d.changedFiles], ["talk", "Talk", d.talk.length]] : [];
  return (
    <div className={s.tab === "goldens" ? "pr wide" : "pr"} tabIndex={-1} onMouseDown={(e) => e.stopPropagation()}
         onKeyDown={(e) => { if (e.key === "Escape") s.pick ? dispatch({ type: "PICK", path: null }) : close();
           if (s.pick && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); step(s, dispatch, e.key === "ArrowRight" ? 1 : -1); } }}
         ref={(el) => { if (el && !el.dataset.ready) { el.dataset.ready = "1"; setTimeout(() => el.focus(), 0); } }}>
      <div className="top">
        <div className="line">
          <span className="name">{d ? d.repo : p.repository.name} #{p.number}</span>
          {d && <span className={`pill ${status(d)[1]}`}>{status(d)[0]}</span>}
          <button className="x" title="close" onClick={close}>×</button>
        </div>
        <h2>{d ? d.title : p.title}</h2>
        {d && <div className="by"><img className="av" src={d.author.avatar} /><span>{d.author.login}</span>
          <span className="branch" title={d.headRefName}>{d.headRefName}</span><span>→</span><span className="branch" style={{ flex: "none" }}>{d.baseRefName}</span></div>}
        {d && (
          <div className="stats">
            <div className="stat"><small>Changes</small><span><span className="ok">+{d.additions.toLocaleString()}</span> <span className="fail">−{d.deletions.toLocaleString()}</span></span></div>
            <div className="stat"><small>Checks</small><span className={ci[1]}>{ci[0]}</span></div>
            <div className="stat"><small>Review</small><span className={review[1]}>{review[0][0].toUpperCase() + review[0].slice(1)}</span></div>
            <div className="stat"><small>Merge</small><span className={merge(d)[1]}>{merge(d)[0]}</span></div>
          </div>
        )}
        {d && <div className="tabs">{tabs.map(([k, name, c]) => <button key={k} className={s.tab === k ? "on" : ""} onClick={() => dispatch({ type: "TAB", tab: k })}>{name}{c > 0 && <i>{c}</i>}</button>)}</div>}
      </div>
      <div className="body" key={s.tab + (s.pick ? "-one" : "")}>
        {d ? (s.tab === "goldens" ? <Goldens s={s} dispatch={dispatch} /> : <Tab d={d} tab={s.tab} />) : s.err ? <div className="none">{s.err}</div> : [92, 78, 85, 40, 88, 64].map((w, i) => <div className="bone" key={i} style={{ width: `${w}%` }} />)}
      </div>
      <div className="foot">
        {d && <span>{s.err ? `Couldn't refresh: ${s.err}` : `${d.commits} commit${d.commits === 1 ? "" : "s"}, opened ${ago(d.createdAt)}, updated ${ago(d.updatedAt)}`}</span>}
        <button className="go" onClick={() => { browse(p.url); close(); }}>Open on GitHub</button>
      </div>
    </div>
  );
};

export const render = (st, dispatch) => {
  const [th, out] = split(st.output);
  let s = null;
  try { s = JSON.parse(out).data.search; } catch (e) {}
  if (!s) return null;
  return (
    <div>
    <div className="root card halo" {...drag("sakura-pos4-work", vars(th, "work"))}>
      <div className="head"><b>open prs</b><span>{s.issueCount}</span></div>
      <div className="list" onScroll={(e) => { const l = e.currentTarget; l.classList.toggle("end", l.scrollTop + l.clientHeight >= l.scrollHeight - 2); }}>
      {s.nodes.map((p) => {
        const col = CI[p.commits.nodes[0]?.commit.statusCheckRollup?.state] || "#8a72a6";
        return (
          <div className={p.isDraft ? "row draft" : "row"} key={p.url} title="double-click for details"
               onDoubleClick={(e) => { e.stopPropagation(); openPr(dispatch, p); }}>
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
    {st.open && (
      <div className="backdrop" style={vars(th, "work")} onMouseDown={() => dispatch({ type: "CLOSE" })}>
        <Popup key={st.open.url} s={st} dispatch={dispatch} />
      </div>
    )}
    </div>
  );
};
