import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export type Target = "tab" | "split" | "window";

// Values arrive as argv, never pasted into the script, so odd folder names cannot break it.
// Input is typed into a normal shell, so the tab stays usable after Claude exits.
export const OPEN_SCRIPT = `
on run argv
  set {startDir, typedText, openTarget} to argv
  tell application "Ghostty"
    set config to new surface configuration
    set initial working directory of config to startDir
    set initial input of config to typedText & linefeed
    if openTarget is "window" or (count of windows) is 0 then
      new window with configuration config
    else if openTarget is "split" then
      split (focused terminal of selected tab of front window) direction right with configuration config
    else
      new tab in front window with configuration config
    end if
    activate
  end tell
end run`;

export const FOCUS_SCRIPT = `
on run argv
  set wanted to item 1 of argv
  tell application "Ghostty"
    repeat with candidate in terminals
      if tty of candidate is wanted then
        focus candidate
        activate
        return "found"
      end if
    end repeat
  end tell
  return "missing"
end run`;

const osascript = async (script: string, ...args: string[]) =>
  (await run("/usr/bin/osascript", ["-e", script, ...args], { timeout: 15_000 })).stdout.trim();

export const openInGhostty = (folder: string, command: string, target: Target) =>
  osascript(OPEN_SCRIPT, folder, command, target);

export const focusTty = async (tty: string) => (await osascript(FOCUS_SCRIPT, tty)) === "found";
