import { showToast, Toast } from "@raycast/api";
import { resume } from "./resume";
import { loadSessions } from "./sessions";

export default async function Command() {
  const last = (await loadSessions()).find((session) => session.cwdExists);
  if (!last) {
    await showToast({ style: Toast.Style.Failure, title: "No Claude sessions found" });
    return;
  }
  await resume(last);
}
