import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSessions, parsePs, parseSession } from "../src/sessions.ts";

const lines = (...entries: object[]) => entries.map((entry) => JSON.stringify(entry)).join("\n");

test("keeps the newest title and the folder the session belongs to", () => {
  const session = parseSession(
    "id", "-tmp-my-app",
    lines(
      { cwd: "/tmp/other", entrypoint: "cli" },
      { cwd: "/tmp/my_app", gitBranch: "HEAD" },
      { aiTitle: "Old" }, { aiTitle: "New" }, { prUrl: "https://x/pull/7", prNumber: 7 },
    ) + '\n{"aiTitle": "cut of',
    1,
  );
  assert.equal(session?.title, "New");
  assert.equal(session?.cwd, "/tmp/my_app");
  assert.equal(session?.branch, undefined);
  assert.equal(session?.prNumber, 7);
});

test("a custom title wins, and the first real prompt is the fallback", () => {
  const base = { cwd: "/tmp", entrypoint: "cli" };
  assert.equal(parseSession("i", "-tmp", lines(base, { customTitle: "Mine" }, { aiTitle: "AI" }), 1)?.title, "Mine");
  const user = (content: unknown) => ({ ...base, type: "user", message: { content } });
  assert.equal(
    parseSession("i", "-tmp", lines(user("<command>x</command>"), user([{ type: "text", text: "fix\nit" }])), 1)?.title,
    "fix it",
  );
});

test("hides scripted runs and files with no folder", () => {
  assert.equal(parseSession("i", "-tmp", lines({ cwd: "/tmp", entrypoint: "sdk-ts" }), 1), undefined);
  assert.equal(parseSession("i", "-tmp", "{}", 1), undefined);
});

test("only counts processes that are Claude", () => {
  const found = parsePs(" 10 ttys000  claude\n 11 ttys001  /bin/zsh\n 12 ??  /opt/homebrew/bin/claude\n");
  assert.deepEqual([...found], [[10, "/dev/ttys000"], [12, undefined]]);
});

test("loads the real sessions on this Mac quickly", async () => {
  const start = performance.now();
  const sessions = await loadSessions();
  const took = performance.now() - start;
  console.log(`${sessions.length} sessions in ${took.toFixed(0)} ms; open: ${sessions.filter((s) => s.live).length}; missing folder: ${sessions.filter((s) => !s.cwdExists).length}; untitled: ${sessions.filter((s) => s.title === "Untitled session").length}`);
  assert.ok(sessions.length > 0);
  assert.ok(took < 2000);
});
