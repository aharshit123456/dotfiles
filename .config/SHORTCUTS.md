# Sakura setup — every shortcut

Open this any time: `keys` in a terminal, or Raycast → "Sakura Shortcuts".

## Zed — layout & panes
| Keys | Does |
|---|---|
| `⌘K Z` | Zen: hide/show every panel |
| `⌘K ⇧Z` | Centered layout (reading mode) |
| `⌘K M` | Zoom the current pane full screen (agent, terminal, debugger too) |
| `⌘\` | Split right with the same file (VS Code default) |
| `⌘K \` | Move the current tab into a new pane on the right |
| `⌘K -` | Move the current tab into a new pane below |
| `⌘K J` | Join all panes back into one |
| `⌃⌘ ← → ↑ ↓` | Jump between panes |

## Zed — panels
| Keys | Does |
|---|---|
| `⌘K A` | Agent (Claude) panel |
| `⌘K E` | File explorer |
| `⌘K O` | Outline (symbols in this file) |
| `⌘K G` | Git panel |
| `⌘K D` | Debugger panel |
| `⌘↩` (in file explorer) | Open the file in its Mac app (PDF → Preview, xlsx → Excel) |

## Zed — tasks
| Keys | Does |
|---|---|
| `⌘K ;` | Pick a task: claude session · pytest current file · ruff check · git diff stat vs staging · docs tools |
| `⌘K R` | Rerun the last task |
| `⌘K P` | Read a PDF / Excel / Word file as Markdown |
| `⌘K T` | Explore a CSV / Excel table (VisiData) |
| `⌘K L` | Quick Look a file |

## Zed — debugger (Python, famcare_sutram has configs for uvicorn / pytest / current script)
| Keys | Does |
|---|---|
| `⌘K ⇧D` (or `fn F5`) | Start / pick a debug config |
| `⌘K B` (or `fn F9`) | Toggle breakpoint |
| `⌘⌥C` (or `fn F5`) | Continue |
| `⌘⌥O` (or `fn F10`) | Step over |
| `⌘⌥I` (or `fn F11`) | Step into |
| `⌘⌥U` | Step out |
| `⌘K X` | Stop |

## Terminal (zsh)
| Type | Does |
|---|---|
| `z <part of folder>` | Jump to a folder you've visited (`z famc`, `z sutram`) |
| `ll` | List with git status + relative times |
| `lt` | Folder tree, 2 levels, ignoring gitignored |
| `ls` / `cat` | With icons / with syntax highlighting |
| `⌃R` | Fuzzy search command history |
| `⌃T` | Fuzzy pick a file and paste its path |
| `keys` | This cheat sheet |

## Wallpapers (`wall` in a terminal, or Raycast)
| Command | Does |
|---|---|
| `wall` | List the wallpapers in rotation |
| `wall next` / `wall random` / `wall 3` | Change now |
| `wall private off` | **Before calls**: drop private wallpapers, swaps immediately if one is up |
| `wall private on` / `wall private status` | Put them back / check |
| `wall famcare toggle` (Raycast: **FamCare Mode**) | FamCare look: FamCare wallpapers, teal accent, no characters or private wallpapers. Run again to switch back exactly as before |
| `wall now` | Which wallpaper is showing |

## Raycast (type the name)
FamCare Mode · Next Wallpaper · Random Wallpaper · Private Wallpapers Off · Private Wallpapers On ·
Spotify Play/Pause · Spotify Next Track · Search AniList `<title>` · Search Manga (MangaDex) `<title>` · Sticky Note `<tasks>` · Sakura Shortcuts

## Sticky notes
| Do | Gets |
|---|---|
| Raycast → Sticky Note, or `note buy milk` in a terminal | New note with one task |
| `note "groceries: milk; eggs"` | Titled note with a list (`;` separates tasks) |
| Yellow **+** pad on the desktop | Empty note, start typing (Enter adds the next task) |
| Click / double-click a task | Tick it / edit it (clear the text to remove it) |
| Drag · hover → ● · × | Move · change colour · remove |
| `note` / `note undo` (or ↩ by the pad) | List them / bring back what was removed |

## Desktop widgets
| Action | Does |
|---|---|
| Drag any widget | Move it (remembered) |
| Double-click a widget | Snap it back to its default spot |
| Click a paper | Open it on Hugging Face |
| Double-click a PR | Popup with its summary, checks, files and talk (Esc closes) |
| ⏮ ⏯ ⏭ on Now Playing | Control Spotify |

## Git diffs (delta)
`git diff`, `git show`, `git log -p` open side-by-side with syntax colours and line numbers.
| Keys (in the diff view) | Does |
|---|---|
| `n` / `N` | Next / previous file |
| `q` | Quit |
| `/text` | Search |

## Mac
| Action | Does |
|---|---|
| Mouse to bottom-right corner | Show desktop (peek at widgets) |
| Mouse to top-left corner | Mission Control |
| `⌃⌘Q` | Lock: a private wallpaper is swapped for a safe one until you unlock |
| Unlock / log in | おかえり card for ~4 s (Ippo or Hinata & Kageyama, time, how long you were away) |

## Desktop characters
Drag to move, double-click to send home. Add one: put a gif/webp in
`~/Library/Application Support/Übersicht/widgets/sakura/assets/` and add a line to `CAST` in `characters.jsx`.
Lock screen message / account picture: `~/.config/sakura-widgets/lockscreen-admin.sh` (asks for your password).
