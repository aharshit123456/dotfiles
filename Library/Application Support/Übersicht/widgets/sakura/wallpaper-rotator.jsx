// 🖼 Invisible: switches to the next wallpaper every 30 minutes (pool: ~/Pictures/zed-anime/wallhaven,
// plus ~/Pictures/zed-anime/private when `wall.sh private on`). "tick 30" only changes the wallpaper
// if the last change was 30+ minutes ago, so extra refreshes can never cause a loop. Ticks log to
// ~/.cache/sakura-widgets/tick.log.
import { css } from "uebersicht";

export const command = "$HOME/.config/sakura-widgets/wall.sh tick 30; $HOME/.config/sakura-widgets/wall.sh sync";
export const refreshFrequency = 60 * 1000;
export const className = css`left: 0; top: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none;`;
export const render = () => <div />;
