import { Action, ActionPanel, Color, Icon, List } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { homedir } from "node:os";
import { basename } from "node:path";
import { useState } from "react";
import { resume, resumeCommand } from "./resume";
import { loadSessions, type Session } from "./sessions";

const DAY = 86_400_000;

function groupOf(session: Session) {
  if (session.live) return "Open now";
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (session.updatedAt >= midnight) return "Today";
  if (session.updatedAt >= midnight - DAY) return "Yesterday";
  if (session.updatedAt >= midnight - 6 * DAY) return "This week";
  return "Older";
}
const GROUPS = ["Open now", "Today", "Yesterday", "This week", "Older"];

const tilde = (path: string) => path.replace(homedir(), "~");
const quote = (text: string) =>
  text.slice(0, 1500).replace(/[\\`*_{}[\]<>#|]/g, "\\$&").split("\n").map((line) => `> ${line}`).join("\n");

function liveColor(status: string) {
  if (status === "busy") return Color.Orange;
  return status === "idle" ? Color.Green : Color.Magenta;
}

function Detail({ session }: { session: Session }) {
  const { Label, Link, Separator, TagList } = List.Item.Detail.Metadata;
  const prompt = session.lastPrompt ? `**Last prompt**\n\n${quote(session.lastPrompt)}` : "";
  return (
    <List.Item.Detail
      markdown={`### ${quote(session.title).slice(2)}\n\n${prompt}`}
      metadata={
        <List.Item.Detail.Metadata>
          {session.live && (
            <TagList title="Status">
              <TagList.Item text={session.live.status} color={liveColor(session.live.status)} />
            </TagList>
          )}
          <Label title="Folder" text={tilde(session.cwd) + (session.cwdExists ? "" : " (missing)")} />
          {session.branch && <Label title="Branch" text={session.branch} />}
          {session.prUrl && (
            <Link title="Pull request" text={session.prNumber ? `#${session.prNumber}` : "Open"} target={session.prUrl} />
          )}
          <Separator />
          <Label title="Last active" text={new Date(session.updatedAt).toLocaleString()} />
        </List.Item.Detail.Metadata>
      }
    />
  );
}

export default function Command() {
  const { data = [], isLoading, revalidate } = useCachedPromise(() => loadSessions(), [], { keepPreviousData: true });
  const [folder, setFolder] = useState("all");
  const folders = [...new Set(data.map((session) => session.cwd))];
  const shown = folder === "all" ? data : data.filter((session) => session.cwd === folder);

  return (
    <List
      isLoading={isLoading}
      isShowingDetail={shown.length > 0}
      searchBarPlaceholder="Search by title, folder, branch, PR or last prompt"
      searchBarAccessory={
        <List.Dropdown tooltip="Folder" onChange={setFolder}>
          <List.Dropdown.Item title="All folders" value="all" />
          {folders.map((path) => (
            <List.Dropdown.Item key={path} title={tilde(path)} value={path} />
          ))}
        </List.Dropdown>
      }
    >
      <List.EmptyView title="No Claude sessions found" />
      {GROUPS.map((group) => (
        <List.Section key={group} title={group}>
          {shown
            .filter((session) => groupOf(session) === group)
            .map((session) => (
              <List.Item
                key={session.id}
                title={session.title}
                icon={
                  session.live
                    ? { source: Icon.CircleFilled, tintColor: liveColor(session.live.status) }
                    : { source: session.cwdExists ? Icon.Bubble : Icon.Warning, tintColor: Color.SecondaryText }
                }
                keywords={[
                  basename(session.cwd),
                  ...(session.branch ? [session.branch, ...session.branch.split(/[/_-]/)] : []),
                  ...(session.prNumber ? [String(session.prNumber), `#${session.prNumber}`] : []),
                  ...(session.lastPrompt?.slice(0, 300).split(/\s+/) ?? []),
                ]}
                accessories={[{ date: new Date(session.updatedAt) }]}
                detail={<Detail session={session} />}
                actions={
                  <ActionPanel>
                    <Action
                      title={session.live ? "Jump to Session" : "Resume in New Tab"}
                      icon={session.live ? Icon.ArrowRightCircle : Icon.Terminal}
                      onAction={() => resume(session)}
                    />
                    {!session.live && (
                      <>
                        <Action
                          title="Resume in Split"
                          icon={Icon.AppWindowSidebarRight}
                          shortcut={{ modifiers: ["cmd"], key: "d" }}
                          onAction={() => resume(session, { target: "split" })}
                        />
                        <Action
                          title="Resume in New Window"
                          icon={Icon.AppWindow}
                          shortcut={{ modifiers: ["cmd"], key: "n" }}
                          onAction={() => resume(session, { target: "window" })}
                        />
                      </>
                    )}
                    <Action
                      title="Fork in New Tab"
                      icon={Icon.CopyClipboard}
                      shortcut={{ modifiers: ["cmd", "shift"], key: "f" }}
                      onAction={() => resume(session, { fork: true })}
                    />
                    <ActionPanel.Section>
                      {session.prUrl && (
                        <Action.OpenInBrowser
                          title="Open Pull Request"
                          url={session.prUrl}
                          shortcut={{ modifiers: ["cmd"], key: "o" }}
                        />
                      )}
                      {session.cwdExists && (
                        <Action.Open
                          title="Open Folder in Zed"
                          icon={Icon.Code}
                          target={session.cwd}
                          application="Zed"
                          shortcut={{ modifiers: ["cmd"], key: "e" }}
                        />
                      )}
                      <Action.CopyToClipboard
                        title="Copy Resume Command"
                        content={`cd '${session.cwd.replaceAll("'", "'\\''")}' && ${resumeCommand(session)}`}
                        shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                      />
                      <Action
                        title="Refresh"
                        icon={Icon.ArrowClockwise}
                        shortcut={{ modifiers: ["cmd"], key: "r" }}
                        onAction={revalidate}
                      />
                    </ActionPanel.Section>
                  </ActionPanel>
                }
              />
            ))}
        </List.Section>
      ))}
    </List>
  );
}
