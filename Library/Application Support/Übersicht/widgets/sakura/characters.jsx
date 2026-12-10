// 🥊🏐 Animated desktop characters (transparent gifs/webps in ./assets).
// No shell command, no refresh: only the images animate. Each costs ~2-3% of one core
// (macOS redrawing that patch of screen), so keep the cast small.
// Drag any character to move it (remembered), double-click to send it home.
// Add one: drop the file in ./assets and add a line to CAST.
import { css } from "uebersicht";

// re-checked whenever the wallpaper changes (theme-sync refreshes all widgets); hidden in FamCare mode
export const command = "[ -f $HOME/.cache/sakura-widgets/famcare-on ] && echo famcare || echo normal";
export const refreshFrequency = false;

const CAST = [
  // id (drag-position key), file, size, home position (CSS)
  { id: "ippo", file: "ippo.gif", w: 150, h: 90, pos: { right: 24, bottom: 200 } },                 // perched on the PR card
  { id: "toji", file: "toji.webp", w: 120, h: 172, pos: { right: 165, bottom: 222 } },              // perched on the PR card, left of Ippo
  { id: "hinata-kageyama", file: "hinata-kageyama.webp", w: 200, h: 154, pos: { left: 350, top: 66 } },     // beside the clock
];

const keyOf = (id) => `sakura-pos4-${id}`;
const saved = (id) => { try { return JSON.parse(localStorage.getItem(keyOf(id))) || { x: 0, y: 0 }; } catch (e) { return { x: 0, y: 0 }; } };
const drag = (id) => ({
  onMouseDown: (e) => {
    if (e.button !== 0) return;
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY, start = saved(id);
    let p = start;
    const move = (ev) => { p = { x: start.x + ev.clientX - sx, y: start.y + ev.clientY - sy }; el.style.transform = `translate(${p.x}px, ${p.y}px)`; };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); localStorage.setItem(keyOf(id), JSON.stringify(p)); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); e.preventDefault();
  },
  onDoubleClick: (e) => { localStorage.removeItem(keyOf(id)); e.currentTarget.style.transform = "translate(0px, 0px)"; },
});

// full-screen layer that ignores the mouse; only the characters themselves catch clicks
export const className = css`
  left: 0; top: 0; width: 100vw; height: 100vh; pointer-events: none;
  -webkit-user-select: none; user-select: none;
  .ch { position: absolute; pointer-events: auto; cursor: grab; }
  .ch img { width: 100%; height: 100%; object-fit: contain; pointer-events: none; -webkit-user-drag: none;
            filter: drop-shadow(0 3px 5px rgba(18, 10, 28, 0.45)); }
`;

export const render = ({ output }) => (output || "").trim() === "famcare" ? <div /> : (
  <div>
    {CAST.map((c) => {
      const p = saved(c.id);
      const style = { width: c.w, height: c.h, transform: `translate(${p.x}px, ${p.y}px)` };
      for (const k in c.pos) style[k] = c.pos[k];
      return (
        <div key={c.id} className="ch" style={style} {...drag(c.id)}>
          <img src={`sakura/assets/${c.file}`} alt="" />
        </div>
      );
    })}
  </div>
);
