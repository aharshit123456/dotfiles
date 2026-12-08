"""Generate the 'Sakura' Zed theme family (original anime/manga-inspired palettes).
Sakura Night  = dark twilight glass with blossom pink.   Manga Paper = ink on off-white paper."""
import json, sys

NIGHT = dict(
    dark=True, glass=True,
    base="#120a1c", surface="#170d24", raised="#22143a", line="#3a2557",
    text="#fbeaff", muted="#b79cc9", faint="#7d6596", dim="#574470",
    cursor="#ff8fc7",
    keyword="#ff8fc7", function="#8ad8ff", type="#c3a6ff", string="#8ff0d0",
    number="#ffe58a", constant="#ffb38a", comment="#8a72a6", self_="#ff6b8b",
    property="#d9c2ff", attribute="#ffb38a", operator="#ffa8d8", punct="#a48bbd",
    title="#ff8fc7", link="#8ad8ff",
    red="#ff6b8b", green="#9cf0a8", yellow="#ffe58a", blue="#9ab4ff",
    magenta="#ff8fc7", cyan="#8ad8ff", orange="#ffb38a", violet="#c3a6ff",
    accents=["#ff8fc7", "#8ad8ff", "#c3a6ff", "#8ff0d0", "#ffe58a", "#ffb38a"],
    players=["#ff8fc7", "#8ad8ff", "#c3a6ff", "#8ff0d0", "#ffe58a", "#ffb38a", "#9ab4ff", "#ff6b8b"],
)

PAPER = dict(
    dark=False, glass=False,
    base="#efe9dc", surface="#f8f4eb", raised="#fffdf8", line="#d6cdbb",
    text="#1b1a20", muted="#5a5663", faint="#948e9c", dim="#bab3be",
    cursor="#d7263d",
    keyword="#d7263d", function="#2459c7", type="#7b3fbf", string="#2f7d4a",
    number="#c2185b", constant="#c2185b", comment="#8f8a93", self_="#d7263d",
    property="#3b4a8c", attribute="#d9730d", operator="#d7263d", punct="#6b6672",
    title="#1b1a20", link="#2459c7",
    red="#d7263d", green="#2f7d4a", yellow="#a87900", blue="#2459c7",
    magenta="#c2185b", cyan="#0f8b8d", orange="#d9730d", violet="#7b3fbf",
    accents=["#d7263d", "#2459c7", "#7b3fbf", "#0f8b8d", "#d9730d", "#c2185b"],
    players=["#d7263d", "#2459c7", "#7b3fbf", "#0f8b8d", "#d9730d", "#c2185b", "#2f7d4a", "#a87900"],
)

def a(c, al): return f"{c}{al:02x}"

def style(P):
    dark, glass = P["dark"], P["glass"]
    bg = lambda c, al: a(c, al) if glass else c
    ov = "#ffffff" if dark else "#1b1a20"          # overlay colour for hovers etc.
    clear = "#00000000"
    s = {
        "background.appearance": "blurred" if glass else "opaque",
        "background": bg(P["base"], 0xB8),
        "surface.background": bg(P["surface"], 0x99),
        "elevated_surface.background": bg(P["raised"], 0xEE),
        "panel.background": bg(P["surface"], 0x88) if glass else P["base"],
        "panel.focused_border": a(P["cursor"], 0x90),
        "panel.indent_guide": a(P["line"], 0xC0),
        "panel.indent_guide_active": a(P["cursor"], 0x70),
        "panel.indent_guide_hover": a(P["cursor"], 0x50),
        "pane.focused_border": a(P["cursor"], 0x80),
        "pane_group.border": P["line"] if not glass else a(P["line"], 0xA0),
        "border": P["line"] if not glass else a(P["line"], 0xA0),
        "border.variant": a(P["line"], 0x80),
        "border.focused": a(P["cursor"], 0xA0),
        "border.selected": a(P["cursor"], 0x80),
        "border.transparent": clear,
        "border.disabled": a(P["dim"], 0x60),

        "element.background": a(ov, 0x0d),
        "element.hover": a(ov, 0x14),
        "element.active": a(P["cursor"], 0x2a),
        "element.selected": a(P["cursor"], 0x22),
        "element.disabled": a(ov, 0x08),
        "drop_target.background": a(P["cursor"], 0x22),
        "ghost_element.background": clear,
        "ghost_element.hover": a(ov, 0x12),
        "ghost_element.active": a(P["cursor"], 0x24),
        "ghost_element.selected": a(P["cursor"], 0x1e),
        "ghost_element.disabled": clear,

        "text": P["text"], "text.muted": P["muted"], "text.placeholder": P["faint"],
        "text.disabled": P["dim"], "text.accent": P["cursor"],
        "icon": P["text"], "icon.muted": P["muted"], "icon.disabled": P["dim"],
        "icon.placeholder": P["faint"], "icon.accent": P["cursor"],

        "title_bar.background": bg(P["base"], 0x66),
        "title_bar.inactive_background": bg(P["base"], 0x99),
        "status_bar.background": bg(P["base"], 0x66),
        "toolbar.background": clear if glass else P["surface"],
        "tab_bar.background": bg(P["base"], 0x55),
        "tab.inactive_background": clear if glass else P["base"],
        "tab.active_background": bg(P["raised"], 0xB0) if glass else P["surface"],
        "search.match_background": a(P["yellow"], 0x40),

        "scrollbar.thumb.background": a(ov, 0x1c),
        "scrollbar.thumb.hover_background": a(P["cursor"], 0x50),
        "scrollbar.thumb.border": clear,
        "scrollbar.track.background": clear,
        "scrollbar.track.border": clear,

        "editor.foreground": P["text"],
        "editor.background": bg(P["surface"], 0xA6),
        "editor.gutter.background": clear if glass else P["surface"],
        "editor.subheader.background": bg(P["raised"], 0xB0) if glass else P["base"],
        "editor.active_line.background": a(ov, 0x09) if dark else a(P["cursor"], 0x0a),
        "editor.highlighted_line.background": a(P["cursor"], 0x14),
        "editor.line_number": P["dim"] if dark else P["faint"],
        "editor.active_line_number": P["cursor"],
        "editor.invisible": a(P["dim"], 0x90),
        "editor.wrap_guide": a(ov, 0x0d),
        "editor.active_wrap_guide": a(ov, 0x1a),
        "editor.indent_guide": a(ov, 0x10),
        "editor.indent_guide_active": a(P["cursor"], 0x50),
        "editor.document_highlight.read_background": a(P["blue"], 0x24),
        "editor.document_highlight.write_background": a(P["violet"], 0x2a),
        "editor.document_highlight.bracket_background": a(P["cursor"], 0x2a),

        "terminal.background": clear if glass else P["surface"],
        "terminal.foreground": P["text"],
        "terminal.bright_foreground": "#ffffff" if dark else "#000000",
        "terminal.dim_foreground": P["muted"],
        "link_text.hover": P["link"],
        "minimap.thumb.background": a(ov, 0x14),
    }
    ansi = dict(black=P["dim"] if dark else P["text"], red=P["red"], green=P["green"], yellow=P["yellow"],
                blue=P["blue"], magenta=P["magenta"], cyan=P["cyan"], white=P["text"] if dark else P["muted"])
    for n, c in ansi.items():
        s[f"terminal.ansi.{n}"] = c
        s[f"terminal.ansi.bright_{n}"] = c
        s[f"terminal.ansi.dim_{n}"] = a(c, 0xB0)
    for name, col in [("error", P["red"]), ("warning", P["yellow"]), ("info", P["blue"]),
                      ("hint", P["cyan"]), ("success", P["green"]), ("created", P["green"]),
                      ("modified", P["blue"]), ("deleted", P["red"]), ("renamed", P["violet"]),
                      ("conflict", P["orange"]), ("predictive", P["faint"]), ("hidden", P["dim"]),
                      ("ignored", P["faint"]), ("unreachable", P["muted"])]:
        s[name] = col
        s[f"{name}.background"] = a(col, 0x1c)
        s[f"{name}.border"] = a(col, 0x60)
    for k, c in [("added", P["green"]), ("modified", P["blue"]), ("deleted", P["red"]),
                 ("renamed", P["violet"]), ("conflict", P["orange"]), ("ignored", P["faint"])]:
        s[f"version_control.{k}"] = c
    s["accents"] = P["accents"]
    s["players"] = [{"cursor": c, "background": c, "selection": a(c, 0x38 if dark else 0x2a)} for c in P["players"]]

    def sx(color, italic=False, bold=False):
        return {"color": color, "font_style": "italic" if italic else None, "font_weight": 700 if bold else None}
    s["syntax"] = {
        "keyword": sx(P["keyword"], bold=not dark), "preproc": sx(P["keyword"]),
        "function": sx(P["function"]), "function.method": sx(P["function"]),
        "function.builtin": sx(P["function"]), "constructor": sx(P["type"]),
        "type": sx(P["type"]), "type.builtin": sx(P["type"]), "enum": sx(P["type"]),
        "variant": sx(P["constant"]),
        "string": sx(P["string"]), "string.escape": sx(P["number"]), "string.regex": sx(P["number"]),
        "string.special": sx(P["number"]), "string.special.symbol": sx(P["constant"]),
        "number": sx(P["number"]), "boolean": sx(P["constant"]),
        "constant": sx(P["constant"]), "constant.builtin": sx(P["constant"]),
        "comment": sx(P["comment"], italic=True), "comment.doc": sx(P["comment"], italic=True),
        "variable": sx(P["text"]), "variable.special": sx(P["self_"], italic=True),
        "variable.parameter": sx(P["property"]), "property": sx(P["property"]),
        "attribute": sx(P["attribute"]), "label": sx(P["link"]), "tag": sx(P["keyword"]),
        "operator": sx(P["operator"]), "punctuation": sx(P["punct"]),
        "punctuation.bracket": sx(P["punct"]), "punctuation.delimiter": sx(P["punct"]),
        "punctuation.special": sx(P["keyword"]), "punctuation.list_marker": sx(P["keyword"]),
        "embedded": sx(P["text"]), "primary": sx(P["text"]),
        "title": sx(P["title"], bold=True), "emphasis": sx(P["link"], italic=True),
        "emphasis.strong": sx(P["keyword"], bold=True), "link_text": sx(P["link"]),
        "link_uri": sx(P["link"], italic=True), "text.literal": sx(P["string"]),
        "predictive": sx(P["faint"], italic=True), "hint": sx(P["faint"]),
    }
    return s

def window_style(opacity=0.73, accent=None):
    """Sakura Night, but see-through WITHOUT blur, so the wallpaper shows behind the code.
    opacity = total opacity of the editor/panels over the wallpaper (0..1). theme-sync.py raises it
    for bright wallpapers so code keeps its contrast. accent = highlight colour (cursor, focus, borders),
    picked from the wallpaper by theme-sync.py; syntax colours never change."""
    P = dict(NIGHT)
    if accent:
        P["cursor"] = accent
        P["players"] = [accent] + NIGHT["players"][1:]
    s = style(P)
    b = 0x60 / 255                                   # window background layer
    lay = lambda op: max(0, min(255, round(255 * (1 - (1 - op) / (1 - b)))))  # alpha of the layer on top
    chrome = max(b, opacity - 0.18)                  # title/status/tab bars stay a bit more see-through
    s.update({
        "background.appearance": "transparent",
        "background": a(P["base"], 0x60),
        "surface.background": a(P["surface"], lay(opacity - 0.05)),
        "editor.background": a(P["surface"], lay(opacity)),
        "panel.background": a(P["surface"], lay(opacity - 0.05)),
        "editor.subheader.background": a(P["raised"], lay(min(1, opacity + 0.05))),
        "title_bar.background": a(P["base"], lay(chrome)),
        "title_bar.inactive_background": a(P["base"], lay(min(1, chrome + 0.1))),
        "status_bar.background": a(P["base"], lay(chrome)),
        "tab_bar.background": a(P["base"], lay(chrome)),
        "tab.active_background": a(P["raised"], lay(min(1, opacity + 0.05))),
    })
    return s


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--window-opacity", type=float, default=0.73)
    ap.add_argument("--accent", default=None)
    args = ap.parse_args()
    theme = {
        "$schema": "https://zed.dev/schema/themes/v0.2.0.json",
        "name": "Sakura",
        "author": "custom",
        "themes": [
            {"name": "Sakura Night", "appearance": "dark", "style": style(NIGHT)},
            {"name": "Sakura Window", "appearance": "dark", "style": window_style(args.window_opacity, args.accent)},
            {"name": "Manga Paper", "appearance": "light", "style": style(PAPER)},
        ],
    }
    json.dump(theme, open(args.out, "w"), indent=2)
    print("wrote", args.out, "window_opacity=%.2f accent=%s" % (args.window_opacity, args.accent))
