"""Generate the 'Glacier' Zed theme family: a cool, icy palette.
Glacier Glass = frosted see-through window (blurred). Glacier Solid = same colours, opaque."""
import json, sys

P = dict(
    base="#070b16", surface="#0b1222", raised="#111a30", line="#1c2a48",
    text="#dbe6ff", muted="#8293bd", faint="#4f5e85", dim="#36425f",
    cyan="#5ee7ff", ice="#a5f3fc", blue="#7aa2ff", sky="#7dd3fc",
    violet="#b69cff", teal="#5eead4", mint="#9ef0c4", pink="#f5a3d7",
    peach="#ffb38a", gold="#fcd581", red="#ff7a93", green="#7ef0b0",
)

def a(hex6, alpha):  # hex colour + alpha (0-255)
    return f"{hex6}{alpha:02x}"

def style(glass: bool):
    # Glass: every big surface is see-through so the blurred desktop shows behind it.
    bg = lambda c, al: a(c, al) if glass else c
    s = {
        "background.appearance": "blurred" if glass else "opaque",
        "background": bg(P["base"], 0xB8),
        "surface.background": bg(P["surface"], 0x99),
        "elevated_surface.background": bg(P["raised"], 0xE6),
        "panel.background": bg(P["surface"], 0x80),
        "panel.focused_border": a(P["cyan"], 0x80),
        "panel.indent_guide": a(P["line"], 0xC0),
        "panel.indent_guide_active": a(P["cyan"], 0x60),
        "panel.indent_guide_hover": a(P["cyan"], 0x40),
        "pane.focused_border": a(P["cyan"], 0x70),
        "pane_group.border": a(P["line"], 0x90),
        "border": a(P["line"], 0x90),
        "border.variant": a(P["line"], 0x60),
        "border.focused": a(P["cyan"], 0x90),
        "border.selected": a(P["cyan"], 0x70),
        "border.transparent": "#00000000",
        "border.disabled": a(P["dim"], 0x60),

        "element.background": "#ffffff0d",
        "element.hover": "#ffffff14",
        "element.active": a(P["cyan"], 0x26),
        "element.selected": a(P["cyan"], 0x1f),
        "element.disabled": "#ffffff08",
        "drop_target.background": a(P["cyan"], 0x22),
        "ghost_element.background": "#00000000",
        "ghost_element.hover": "#ffffff12",
        "ghost_element.active": a(P["cyan"], 0x22),
        "ghost_element.selected": a(P["cyan"], 0x1c),
        "ghost_element.disabled": "#00000000",

        "text": P["text"], "text.muted": P["muted"], "text.placeholder": P["faint"],
        "text.disabled": P["dim"], "text.accent": P["cyan"],
        "icon": P["text"], "icon.muted": P["muted"], "icon.disabled": P["dim"],
        "icon.placeholder": P["faint"], "icon.accent": P["cyan"],

        "title_bar.background": bg(P["base"], 0x66),
        "title_bar.inactive_background": bg(P["base"], 0x99),
        "status_bar.background": bg(P["base"], 0x66),
        "toolbar.background": "#00000000" if glass else P["surface"],
        "tab_bar.background": bg(P["base"], 0x55),
        "tab.inactive_background": "#00000000" if glass else P["base"],
        "tab.active_background": bg(P["raised"], 0xB0),
        "search.match_background": a(P["gold"], 0x33),

        "scrollbar.thumb.background": "#ffffff1a",
        "scrollbar.thumb.hover_background": a(P["cyan"], 0x40),
        "scrollbar.thumb.border": "#00000000",
        "scrollbar.track.background": "#00000000",
        "scrollbar.track.border": "#00000000",

        "editor.foreground": P["text"],
        "editor.background": bg(P["surface"], 0xA6),
        "editor.gutter.background": "#00000000" if glass else P["surface"],
        "editor.subheader.background": bg(P["raised"], 0xB0),
        "editor.active_line.background": "#ffffff09",
        "editor.highlighted_line.background": a(P["cyan"], 0x12),
        "editor.line_number": P["dim"],
        "editor.active_line_number": P["cyan"],
        "editor.invisible": a(P["dim"], 0x90),
        "editor.wrap_guide": "#ffffff0d",
        "editor.active_wrap_guide": "#ffffff1a",
        "editor.indent_guide": "#ffffff0f",
        "editor.indent_guide_active": a(P["cyan"], 0x40),
        "editor.document_highlight.read_background": a(P["blue"], 0x22),
        "editor.document_highlight.write_background": a(P["violet"], 0x2a),
        "editor.document_highlight.bracket_background": a(P["cyan"], 0x26),

        "terminal.background": "#00000000" if glass else P["surface"],
        "terminal.foreground": P["text"],
        "terminal.bright_foreground": "#ffffff",
        "terminal.dim_foreground": P["muted"],
        "terminal.ansi.black": "#1b2438", "terminal.ansi.bright_black": "#4f5e85", "terminal.ansi.dim_black": "#111827",
        "terminal.ansi.red": P["red"], "terminal.ansi.bright_red": "#ffa3b5", "terminal.ansi.dim_red": "#b85468",
        "terminal.ansi.green": P["green"], "terminal.ansi.bright_green": "#b4f7d2", "terminal.ansi.dim_green": "#4fa87a",
        "terminal.ansi.yellow": P["gold"], "terminal.ansi.bright_yellow": "#fde8b0", "terminal.ansi.dim_yellow": "#b39450",
        "terminal.ansi.blue": P["blue"], "terminal.ansi.bright_blue": "#a9c2ff", "terminal.ansi.dim_blue": "#5470b3",
        "terminal.ansi.magenta": P["violet"], "terminal.ansi.bright_magenta": "#d4c4ff", "terminal.ansi.dim_magenta": "#7c68b3",
        "terminal.ansi.cyan": P["cyan"], "terminal.ansi.bright_cyan": P["ice"], "terminal.ansi.dim_cyan": "#3ea3b3",
        "terminal.ansi.white": P["text"], "terminal.ansi.bright_white": "#ffffff", "terminal.ansi.dim_white": P["muted"],

        "link_text.hover": P["cyan"],
        "minimap.thumb.background": "#ffffff14",
    }
    # Status colours (diagnostics, git, etc.)
    for name, col in [("error", P["red"]), ("warning", P["gold"]), ("info", P["blue"]),
                      ("hint", P["teal"]), ("success", P["green"]), ("created", P["green"]),
                      ("modified", P["sky"]), ("deleted", P["red"]), ("renamed", P["violet"]),
                      ("conflict", P["peach"]), ("predictive", P["faint"]), ("hidden", P["dim"]),
                      ("ignored", P["faint"]), ("unreachable", P["muted"])]:
        s[name] = col
        s[f"{name}.background"] = a(col, 0x1a)
        s[f"{name}.border"] = a(col, 0x55)
    for k, c in [("added", P["green"]), ("modified", P["sky"]), ("deleted", P["red"]),
                 ("renamed", P["violet"]), ("conflict", P["peach"]), ("ignored", P["faint"])]:
        s[f"version_control.{k}"] = c

    s["accents"] = [P["cyan"], P["violet"], P["teal"], P["blue"], P["pink"], P["peach"]]
    s["players"] = [
        {"cursor": c, "background": c, "selection": a(c, 0x33)}
        for c in [P["cyan"], P["violet"], P["teal"], P["pink"], P["peach"], P["blue"], P["mint"], P["gold"]]
    ]

    def sx(color, italic=False, bold=False):
        return {"color": color, "font_style": "italic" if italic else None,
                "font_weight": 700 if bold else None}
    s["syntax"] = {
        "keyword": sx(P["violet"]),
        "function": sx(P["cyan"]),
        "function.method": sx(P["cyan"]),
        "function.builtin": sx(P["sky"]),
        "constructor": sx(P["sky"]),
        "type": sx(P["teal"]),
        "type.builtin": sx(P["teal"]),
        "enum": sx(P["teal"]),
        "variant": sx(P["peach"]),
        "string": sx(P["mint"]),
        "string.escape": sx(P["gold"]),
        "string.regex": sx(P["gold"]),
        "string.special": sx(P["gold"]),
        "string.special.symbol": sx(P["peach"]),
        "number": sx(P["peach"]),
        "boolean": sx(P["peach"]),
        "constant": sx(P["peach"]),
        "constant.builtin": sx(P["peach"]),
        "comment": sx("#5a6a94", italic=True),
        "comment.doc": sx("#6b7ca8", italic=True),
        "variable": sx(P["text"]),
        "variable.special": sx(P["pink"], italic=True),
        "variable.parameter": sx("#c7d6ff"),
        "property": sx("#9cc2ff"),
        "attribute": sx(P["pink"]),
        "label": sx(P["blue"]),
        "tag": sx(P["blue"]),
        "operator": sx("#8fb4ff"),
        "punctuation": sx("#7d89ad"),
        "punctuation.bracket": sx("#8e9ac0"),
        "punctuation.delimiter": sx("#7d89ad"),
        "punctuation.special": sx(P["pink"]),
        "punctuation.list_marker": sx(P["cyan"]),
        "preproc": sx(P["violet"]),
        "embedded": sx(P["text"]),
        "primary": sx(P["text"]),
        "title": sx(P["cyan"], bold=True),
        "emphasis": sx(P["sky"], italic=True),
        "emphasis.strong": sx(P["peach"], bold=True),
        "link_text": sx(P["blue"]),
        "link_uri": sx(P["cyan"], italic=True),
        "text.literal": sx(P["mint"]),
        "predictive": sx(P["faint"], italic=True),
        "hint": sx(P["faint"]),
    }
    return s

theme = {
    "$schema": "https://zed.dev/schema/themes/v0.2.0.json",
    "name": "Glacier",
    "author": "custom",
    "themes": [
        {"name": "Glacier Glass", "appearance": "dark", "style": style(True)},
        {"name": "Glacier Solid", "appearance": "dark", "style": style(False)},
    ],
}
json.dump(theme, open(sys.argv[1], "w"), indent=2)
print("wrote", sys.argv[1])
