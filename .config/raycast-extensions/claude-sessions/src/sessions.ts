// Reads Claude Code's local session files. No Raycast imports, so it can be tested with plain node.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { open, readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Session files reach hundreds of MB; everything we show sits near the start or the end.
const CHUNK = 64 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type Live = { status: string; tty?: string };

export type Session = {
  id: string;
  title: string;
  cwd: string;
  cwdExists: boolean;
  branch?: string;
  lastPrompt?: string;
  prUrl?: string;
  prNumber?: number;
  updatedAt: number;
  live?: Live;
};

type Entry = Record<string, unknown>;

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

function parseLines(text: string): Entry[] {
  const entries: Entry[] = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("{")) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      // A line cut off at the chunk boundary, or one still being written.
    }
  }
  return entries;
}

function promptText(entry: Entry): string | undefined {
  if (entry.type !== "user" || entry.isMeta) return undefined;
  const content = (entry.message as Entry | undefined)?.content;
  const text = Array.isArray(content)
    ? str((content as Entry[]).find((part) => part.type === "text")?.text)
    : str(content);
  return text?.startsWith("<") ? undefined : text;
}

/** Claude names each project folder after its path, with everything but letters and digits turned into "-". */
export const encodePath = (path: string) => path.replace(/[^A-Za-z0-9]/g, "-");

export function parseSession(id: string, folder: string, text: string, updatedAt: number): Session | undefined {
  const entries = parseLines(text);
  const entrypoints = new Set<string>();
  const cwds: string[] = [];
  let aiTitle, customTitle, branch, lastPrompt, prUrl, firstPrompt: string | undefined;
  let prNumber: number | undefined;

  for (const entry of entries) {
    const entrypoint = str(entry.entrypoint);
    if (entrypoint) entrypoints.add(entrypoint);
    const cwd = str(entry.cwd);
    if (cwd) cwds.push(cwd);
    aiTitle = str(entry.aiTitle) ?? aiTitle;
    customTitle = str(entry.customTitle) ?? customTitle;
    branch = str(entry.gitBranch) ?? branch;
    lastPrompt = str(entry.lastPrompt) ?? lastPrompt;
    firstPrompt ??= promptText(entry);
    if (str(entry.prUrl)) {
      prUrl = str(entry.prUrl);
      prNumber = typeof entry.prNumber === "number" ? entry.prNumber : undefined;
    }
  }

  // Scripted runs (claude -p, the SDK) are not conversations to go back to.
  if (entrypoints.size > 0 && [...entrypoints].every((e) => e.startsWith("sdk"))) return undefined;

  // --resume only works from the folder the session belongs to, which may not be the last one it visited.
  const cwd = cwds.find((path) => encodePath(path) === folder) ?? cwds[0];
  if (!cwd) return undefined;

  const title = customTitle ?? aiTitle ?? firstPrompt ?? lastPrompt ?? "Untitled session";
  return {
    id,
    title: title.replace(/\s+/g, " ").slice(0, 120),
    cwd,
    cwdExists: existsSync(cwd),
    branch: branch === "HEAD" ? undefined : branch,
    lastPrompt,
    prUrl,
    prNumber,
    updatedAt,
  };
}

async function readEnds(path: string): Promise<{ text: string; mtime: number }> {
  const file = await open(path, "r");
  try {
    const { size, mtimeMs } = await file.stat();
    const read = async (start: number, length: number) => {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await file.read(buffer, 0, length, start);
      return buffer.toString("utf8", 0, bytesRead);
    };
    const text =
      size <= CHUNK * 2 ? await read(0, size) : (await read(0, CHUNK)) + "\n" + (await read(size - CHUNK, CHUNK));
    return { text, mtime: mtimeMs };
  } finally {
    await file.close();
  }
}

/** Parses `ps -o pid=,tty=,comm=` into the ttys of processes that really are Claude (pids get reused). */
export function parsePs(output: string): Map<number, string | undefined> {
  const found = new Map<number, string | undefined>();
  for (const line of output.split("\n")) {
    const match = line.trim().match(/^(\d+)\s+(\S+)\s+(.+)$/);
    if (!match || !/claude/i.test(match[3])) continue;
    found.set(Number(match[1]), match[2].startsWith("?") ? undefined : `/dev/${match[2]}`);
  }
  return found;
}

export async function loadLive(claudeDir = join(homedir(), ".claude")): Promise<Map<string, Live>> {
  const live = new Map<string, Live>();
  const dir = join(claudeDir, "sessions");
  const names = (await readdir(dir).catch(() => [])).filter((name) => name.endsWith(".json"));
  const records = await Promise.all(
    names.map(async (name) => {
      try {
        return JSON.parse(await readFile(join(dir, name), "utf8")) as Entry;
      } catch {
        return undefined;
      }
    }),
  );
  const running = records.filter((r): r is Entry => typeof r?.pid === "number" && !!str(r.sessionId));
  if (running.length === 0) return live;

  // ps exits non-zero when some pids are gone but still prints the rest.
  const ps = await run("/bin/ps", ["-o", "pid=,tty=,comm=", "-p", running.map((r) => r.pid).join(",")]).catch(
    (error) => ({ stdout: String(error.stdout ?? "") }),
  );
  const processes = parsePs(ps.stdout);
  for (const record of running) {
    const pid = record.pid as number;
    if (!processes.has(pid)) continue;
    live.set(record.sessionId as string, { status: str(record.status) ?? "open", tty: processes.get(pid) });
  }
  return live;
}

export async function loadSessions(claudeDir = join(homedir(), ".claude")): Promise<Session[]> {
  const projects = join(claudeDir, "projects");
  const folders = (await readdir(projects, { withFileTypes: true })).filter((entry) => entry.isDirectory());
  const [live, ...groups] = await Promise.all([
    loadLive(claudeDir),
    ...folders.map(async ({ name: folder }) => {
      const files = await readdir(join(projects, folder));
      return Promise.all(
        files.map(async (file) => {
          const id = file.replace(/\.jsonl$/, "");
          if (id === file || !UUID.test(id)) return undefined;
          try {
            const { text, mtime } = await readEnds(join(projects, folder, file));
            return parseSession(id, folder, text, mtime);
          } catch {
            return undefined; // Removed while we were reading.
          }
        }),
      );
    }),
  ]);
  return groups
    .flat()
    .filter((session): session is Session => !!session)
    .map((session) => ({ ...session, live: live.get(session.id) }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
