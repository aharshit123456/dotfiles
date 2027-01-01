import { closeMainWindow, showToast, Toast } from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { focusTty, openInGhostty, type Target } from "./ghostty";
import { loadLive, type Session } from "./sessions";

export const resumeCommand = (session: Session, fork = false) =>
  `claude --resume ${session.id}${fork ? " --fork-session" : ""}`;

export async function resume(session: Session, { target = "tab" as Target, fork = false } = {}) {
  try {
    if (!fork) {
      // Check again now: the list may be a few minutes old.
      const live = (await loadLive()).get(session.id);
      if (live) {
        if (live.tty && (await focusTty(live.tty))) {
          await closeMainWindow();
          return;
        }
        await showToast({
          style: Toast.Style.Failure,
          title: "Already running outside Ghostty",
          message: "Fork it to open a separate copy",
        });
        return;
      }
    }
    if (!session.cwdExists) {
      await showToast({ style: Toast.Style.Failure, title: "Folder no longer exists", message: session.cwd });
      return;
    }
    await openInGhostty(session.cwd, resumeCommand(session, fork), target);
    await closeMainWindow();
  } catch (error) {
    await showFailureToast(error, { title: "Could not open the session in Ghostty" });
  }
}
