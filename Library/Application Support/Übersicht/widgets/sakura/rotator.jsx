// 🖼 Invisible: switches to the next wallpaper in ~/Pictures/zed-anime/wallhaven every 30 minutes.
// "tick 30" only changes the wallpaper if the last change was 30+ minutes ago, so extra refreshes
// (e.g. the theme sync refreshing all widgets) can never cause a loop. Change 30 to taste.
export const command = "$HOME/.config/sakura-widgets/wall.sh tick 30";
export const refreshFrequency = 60 * 1000;
export const render = () => null;
