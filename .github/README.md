# dotfiles 🌸

My Mac setup: a dense, glassy, anime-themed Zed editor plus desktop widgets that adapt to the wallpaper.

Tracked in place with a **bare repo** (`~/.dotfiles`, work tree = `$HOME`), so nothing is symlinked
and apps read their configs from the usual locations. The `dot` command is `git` for this repo.

## Screenshots

![Sakura desktop on a seaside wallpaper](screenshots/3-seaside-station.jpg)

| | |
|---|---|
| ![Same widgets re-tuned for a purple sakura wallpaper](screenshots/2-sakura-city.jpg) | ![Fern frost texture over the desktop](screenshots/4-fern-frost.jpg) |
| Every wallpaper change re-tunes the widget backdrops, accent colour and Zed's transparency | `frost style fern`: an ice texture behind the widgets (11 styles) |
| ![Habit reminder popup](screenshots/6b-reminder-popup-close.jpg) | ![Widget close-ups](screenshots/7-widgets-collage.jpg) |
| Habit reminders: a centred glass popup with Done / Snooze, run by launchd every 5 min | Clock, rotating papers/tech/news feed, reading + today tabs, open PRs, anime up next, now watching |

<details><summary>All 11 frost styles</summary>

![fern, hoar, rime, fog, cracked, snowdrift, rain, embers, ivy, petals, lightning](screenshots/5-frost-styles.jpg)
</details>

## What's here

| Path | What |
|---|---|
| `.config/zed/settings.json` · `keymap.json` · `tasks.json` | Zed: layout (files left, agent right, terminal/debugger bottom), small fonts, multi-pane keys, debugger keys without F-keys, doc/CSV tasks |
| `.config/zed/themes/` | **Sakura Night** (glass), **Sakura Window** (see-through, tuned to the wallpaper), **Manga Paper** (light), **Glacier Glass/Solid** |
| `.config/zed/theme-src/` | Python generators for the themes + an original wallpaper maker |
| `Library/Application Support/Übersicht/widgets/sakura/` | Übersicht widgets: clock, CPU/mem pills, anime "up next" shelf (AniList), now playing / now watching, a rotating feed (Hugging Face papers · HN + lobste.rs · Indian + world news), reading + daily habits tabs (search-to-add from AniList / Open Library), Claude Code sessions, open PRs (gh), frost textures, wallpaper rotator. Drag to move, double-click to reset |
| `.config/sakura-widgets/` | Data scripts for the widgets, `wall.sh` (switch/rotate wallpaper), `theme-sync.py` (re-tunes widget backdrops + Zed transparency/accent for each wallpaper), `manga.json`, `config.json` |
| `.config/sakura-widgets/popup/` | Swift source of the centred reminder popup (`swiftc -O` → `~/.local/bin/sakura-popup`); `shelf.py remind` fires it from a LaunchAgent |
| `.local/bin/dot` | the `dot` helper |
| `Pictures/zed-anime/wallpaper*.png` | original generated wallpapers |

Downloaded wallpapers are not committed (other artists' work); `wallhaven.txt` lists them and
`fetch-wallpapers.sh` re-downloads them.

## Daily use

```sh
dot status                 # what changed
dot save "tweak theme"     # commit all tracked changes + push
dot add path/to/new/file   # start tracking something new
wall.sh 3 | next | random  # (~/.config/sakura-widgets/wall.sh) change wallpaper; widgets + Zed follow
```

## New Mac

```sh
git clone --bare https://github.com/aharshit123456/dotfiles.git ~/.dotfiles
git --git-dir=$HOME/.dotfiles --work-tree=$HOME checkout   # move clashing files away first if it complains
git --git-dir=$HOME/.dotfiles --work-tree=$HOME config status.showUntrackedFiles no
brew install --cask zed ubersicht
~/.config/sakura-widgets/fetch-wallpapers.sh && ~/.config/sakura-widgets/wall.sh 1
```
Needs `gh` (logged in) for the PR widget and Homebrew `python3` with Pillow + numpy for the theme sync.
