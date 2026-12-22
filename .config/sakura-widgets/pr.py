#!/usr/bin/env python3
"""Details of one pull request, for the popup of the Sakura 'work' widget (read only, never writes to GitHub).

  pr.py https://github.com/<owner>/<repo>/pull/<number>     prints JSON, or {"error": "..."}
  pr.py goldens <same link>      the goldens the PR changes, with before and after links, grouped by the
                                 "Golden coverage" list that praja's pr-release-label workflow comments on the PR
Nothing is stored on disk. GitHub's rendered HTML is cut down to a small allowlist of tags before it is shown.
"""
import html
import json
import os
import re
import subprocess
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

GH = "/opt/homebrew/bin/gh"
ME = "aharshit123456"            # same account as work.sh, whichever one is active in gh

QUERY = """query($o: String!, $r: String!, $n: Int!) { repository(owner: $o, name: $r) { pullRequest(number: $n) {
  number title url state isDraft createdAt updatedAt additions deletions changedFiles bodyHTML
  mergeable mergeStateStatus reviewDecision baseRefName headRefName
  author { login avatarUrl(size: 64) } repository { nameWithOwner }
  labels(first: 10) { nodes { name color } }
  reviewRequests(first: 10) { nodes { requestedReviewer { ... on User { login } ... on Team { name } } } }
  latestReviews(first: 10) { nodes { state author { login } } }
  files(first: 100) { nodes { path additions deletions changeType } }
  comments(last: 20) { totalCount nodes { bodyHTML createdAt url author { login avatarUrl(size: 48) } } }
  reviews(last: 20) { nodes { bodyHTML createdAt state url author { login avatarUrl(size: 48) } comments { totalCount } } }
  commits(last: 1) { totalCount nodes { commit { statusCheckRollup { state contexts(first: 100) { totalCount nodes {
    __typename
    ... on CheckRun { name status conclusion detailsUrl startedAt completedAt checkSuite { workflowRun { workflow { name } } } }
    ... on StatusContext { context state targetUrl description } } } } } } }
} } }"""

KEEP = {"p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "strong", "b", "em", "i", "del", "code", "pre",
        "blockquote", "table", "thead", "tbody", "tr", "th", "td", "a", "img", "details", "summary", "kbd", "sup", "sub"}
VOID = {"br", "hr", "img"}
DROP = {"script", "style", "svg", "button", "iframe", "object", "template"}   # dropped with everything inside


class Clean(HTMLParser):
    def __init__(self):
        super().__init__()
        self.out, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in DROP:
            self.skip += 1
        elif self.skip:
            return
        elif tag == "input" and a.get("type") == "checkbox":
            self.out.append("☑ " if "checked" in a else "☐ ")
        elif tag in KEEP:
            key = {"a": "href", "img": "src"}.get(tag)
            url = a.get(key) or "" if key else ""
            if tag == "img" and not url.startswith("https://"):
                return
            self.out.append(f'<{tag} {key}="{html.escape(url)}">' if url.startswith("https://") else f"<{tag}>")

    def handle_endtag(self, tag):
        if tag in DROP:
            self.skip = max(0, self.skip - 1)
        elif not self.skip and tag in KEEP and tag not in VOID:
            self.out.append(f"</{tag}>")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(html.escape(data))


def clean(s):
    c = Clean()
    c.feed(s or "")
    c.close()
    return "".join(c.out).strip()


def sign_images(text, owner, repo, env):
    """Images committed to a private repo only load when signed in: swap them for GitHub's short-lived signed links."""
    pat = re.compile(r'(?<=<img src=")https://github\.com/%s/%s/(?:blob|raw)/([^"?]+)(?:\?[^"]*)?(?=")' % (re.escape(owner), re.escape(repo)), re.I)
    dirs = {}

    def folder(ref, path):
        if (ref, path) not in dirs:
            url = f"repos/{owner}/{repo}/contents/{urllib.parse.quote(path)}?ref={urllib.parse.quote(ref, safe='')}"
            r = subprocess.run([GH, "api", url], capture_output=True, text=True, env=env, timeout=10)
            try:
                dirs[ref, path] = {f["name"]: f["download_url"] for f in json.loads(r.stdout)}
            except Exception:
                dirs[ref, path] = {}
        return dirs[ref, path]

    def signed(m):
        parts = urllib.parse.unquote(html.unescape(m.group(1))).split("/")
        for k in range(1, min(4, len(parts))):          # a branch name can contain slashes: try the likely splits
            if len(dirs) > 12:
                break
            url = folder("/".join(parts[:k]), "/".join(parts[k:-1])).get(parts[-1])
            if url:
                return html.escape(url)
        return m.group(0)

    return pat.sub(signed, text)


def who(a):
    a = a or {}
    return {"login": a.get("login") or "ghost", "avatar": a.get("avatarUrl") or ""}


def check(c):
    if c["__typename"] == "StatusContext":
        s, name, group, url, a, b = c["state"], c["context"], "", c["targetUrl"], None, None
    else:
        s = c["conclusion"] if c["status"] == "COMPLETED" else "PENDING"
        name, url, a, b = c["name"], c["detailsUrl"], c["startedAt"], c["completedAt"]
        group = (((c.get("checkSuite") or {}).get("workflowRun") or {}).get("workflow") or {}).get("name") or ""
    kind = ("ok" if s == "SUCCESS" else "skip" if s in ("SKIPPED", "NEUTRAL", "CANCELLED", "STALE")
            else "wait" if s in ("PENDING", "EXPECTED") else "fail")
    return {"name": name, "group": group, "url": url or "", "kind": kind, "state": (s or "").lower().replace("_", " "), "from": a, "to": b}


def login():
    env = {**os.environ, "PATH": "/opt/homebrew/bin:/usr/bin:/bin"}
    tok = subprocess.run([GH, "auth", "token", "--user", ME], capture_output=True, text=True, env=env, timeout=10).stdout.strip()
    if tok:
        env["GH_TOKEN"] = tok
    return env


GOLDEN = re.compile(r"(golden|snapshot|screenshot)[^/]*/(?!.*failures/).*\.(png|jpe?g|webp)$", re.I)


LISTED = re.compile(r"^- (✅|⚠️|❌) `([^`]+)`: (.*)$", re.M)
STATUS = {"✅": "updated", "⚠️": "covered", "❌": "none"}


def workflow_list(body):
    """The UI files the workflow listed, each with its status and the golden tests that render it."""
    return [{"file": f, "status": STATUS[icon], "tests": re.findall(r"`([^`]+_test\.dart)`", rest)} for icon, f, rest in LISTED.findall(body)]


def draws(test, source):
    """Does this golden test produce a given PNG? Same idea as the workflow (the test names the image), plus the two
    cases it can't see: audit tests own the folder audit/<area>/, and names built from variables ('xmas_$x')."""
    area = re.fullmatch(r"audit/(.+)_audit_test\.dart", test)
    names = []
    for lit in re.findall(r"""'([^'\n]*)'|"([^"\n]*)\"""", source):
        lit = re.sub(r"\.png$", "", (lit[0] or lit[1]).split("/")[-1] if "${" not in (lit[0] or lit[1]) else re.sub(r".*/(?![^{]*\})", "", lit[0] or lit[1]))
        parts = re.split(r"\$\{[^}]*\}|\$\w+", lit)
        if len(parts) > 1 and len("".join(parts)) >= 5 and re.fullmatch(r"\w+", "".join(parts)):
            names.append(re.compile("[A-Za-z0-9_]+".join(map(re.escape, parts))))

    def yes(path):
        if "/goldens/audit/" in path:
            return bool(area) and f"/goldens/audit/{area.group(1)}/" in path
        name = os.path.basename(path).rsplit(".", 1)[0]
        return not area and (bool(re.search(r"(?<!\w)%s(?!\w)" % re.escape(name), source)) or any(n.fullmatch(name) for n in names))
    return yes


def goldens(owner, repo, number):
    env, base = login(), f"repos/{owner}/{repo}"

    def api(path, *more):
        r = subprocess.run([GH, "api", path, *more], capture_output=True, text=True, env=env, timeout=40)
        if r.returncode:
            raise RuntimeError((r.stderr.strip().splitlines() or ["GitHub didn't answer"])[0][:200])
        return r.stdout

    files = [json.loads(x) for x in api(f"{base}/pulls/{number}/files?per_page=100", "--paginate", "--jq",
                                        ".[] | {path: .filename, status, old: .previous_filename, sha}").splitlines()]
    files = [f for f in files if GOLDEN.search(f["path"])]
    note = [json.loads(x) for x in api(f"{base}/issues/{number}/comments?per_page=100", "--paginate", "--jq",
            '.[] | select(.body | contains("<!-- pr-ui-golden -->")) | {body, url: .html_url}').splitlines()]
    rows = workflow_list(note[0]["body"].replace("\r", "")) if note else []
    out = {"items": [], "list": rows, "listUrl": note[0]["url"] if note else ""}
    if not files:
        return out
    pr = json.loads(api(f"{base}/pulls/{number}", "--jq", "{base: .base.sha, head: .head.sha}"))
    # "before" is where the branch left its base, the same thing GitHub's own diff compares with
    fork = api(f"{base}/compare/{pr['base']}...{pr['head']}?per_page=1", "--jq", ".merge_base_commit.sha").strip()
    want = set()
    for f in files:
        if f["status"] != "removed":
            want.add((pr["head"], os.path.dirname(f["path"])))
        if f["status"] != "added":
            want.add((fork, os.path.dirname(f["old"] or f["path"])))

    def folder(key):
        try:
            rows = api(f"{base}/contents/{urllib.parse.quote(key[1])}?ref={key[0]}", "--jq", ".[] | {path, sha, url: .download_url}")
        except RuntimeError:
            return {}
        return {(key[0], r["path"]): r for r in map(json.loads, rows.splitlines())}

    found = {}
    with ThreadPoolExecutor(6) as pool:
        for part in pool.map(folder, want):
            found.update(part)
    items = []
    for f in files:
        a = found.get((fork, f["old"] or f["path"])) if f["status"] != "added" else None
        b = found.get((pr["head"], f["path"])) if f["status"] != "removed" else None
        if f["status"] == "renamed" and a and b and a["sha"] == b["sha"]:
            continue                                    # only moved, looks the same
        kind = {"added": "new", "removed": "gone"}.get(f["status"], "changed")
        items.append({"path": f["path"], "kind": kind, "before": a and a["url"], "after": b and b["url"]})
    items.sort(key=lambda i: ({"changed": 0, "new": 1, "gone": 2}[i["kind"]], i["path"]))

    # which of them belong to which line of the workflow's list
    tests = sorted({t for r in rows for t in r["tests"]})
    if tests:
        ask = " ".join(f't{n}: object(expression: {json.dumps(pr["head"] + ":test/golden/" + t)}) {{ ... on Blob {{ text }} }}' for n, t in enumerate(tests))
        blobs = json.loads(api("graphql", "-f", f"query={{ repository(owner: {json.dumps(owner)}, name: {json.dumps(repo)}) {{ {ask} }} }}"))["data"]["repository"]
        owns = {t: draws(t, (blobs[f"t{n}"] or {}).get("text") or "") for n, t in enumerate(tests)}
        for i in items:
            i["files"] = [r["file"] for r in rows if any(owns[t](i["path"]) for t in r["tests"])]
    return {**out, "items": items}


def details(owner, repo, number):
    env = login()
    r = subprocess.run([GH, "api", "graphql", "-f", f"o={owner}", "-f", f"r={repo}", "-F", f"n={number}", "-f", f"query={QUERY}"],
                       capture_output=True, text=True, env=env, timeout=25)
    try:
        p = json.loads(r.stdout)["data"]["repository"]["pullRequest"]
    except Exception:
        p = None
    if not p:
        return {"error": (r.stderr.strip().splitlines() or ["GitHub didn't answer"])[0][:200]}
    commit = (p["commits"]["nodes"] or [{"commit": {}}])[0]["commit"]
    ctx = (commit.get("statusCheckRollup") or {}).get("contexts") or {"nodes": [], "totalCount": 0}
    order = {"fail": 0, "wait": 1, "ok": 2, "skip": 3}
    reviewers = {x["author"]["login"]: x["state"] for x in p["latestReviews"]["nodes"] if x["author"]}
    for x in p["reviewRequests"]["nodes"]:
        v = x["requestedReviewer"] or {}
        if v.get("login") or v.get("name"):
            reviewers[v.get("login") or v["name"]] = "REQUESTED"
    talk = [{**who(c["author"]), "at": c["createdAt"], "url": c["url"], "html": clean(c["bodyHTML"]), "state": "", "inline": 0}
            for c in p["comments"]["nodes"]]
    talk += [{**who(c["author"]), "at": c["createdAt"], "url": c["url"], "html": clean(c["bodyHTML"]), "state": c["state"],
              "inline": c["comments"]["totalCount"]} for c in p["reviews"]["nodes"]]
    keep = ("number", "title", "url", "state", "isDraft", "createdAt", "updatedAt", "additions", "deletions", "changedFiles",
            "mergeable", "mergeStateStatus", "reviewDecision", "baseRefName", "headRefName")
    body = clean(p["bodyHTML"])
    try:
        body = sign_images(body, owner, repo, env)
    except subprocess.TimeoutExpired:
        pass
    return {**{k: p[k] for k in keep}, "repo": p["repository"]["nameWithOwner"], "author": who(p["author"]),
            "commits": p["commits"]["totalCount"], "labels": p["labels"]["nodes"], "body": body,
            "reviewers": [{"login": k, "state": v} for k, v in reviewers.items()],
            "files": sorted(p["files"]["nodes"], key=lambda f: -(f["additions"] + f["deletions"])),
            "checks": sorted(map(check, ctx["nodes"]), key=lambda c: (order[c["kind"]], c["name"].lower())), "checksTotal": ctx["totalCount"],
            "talk": sorted(talk, key=lambda c: c["at"] or "", reverse=True)}


if __name__ == "__main__":
    args = sys.argv[1:]
    job = goldens if args[:1] == ["goldens"] else details
    m = re.fullmatch(r"https://github\.com/([\w.-]+)/([\w.-]+)/pull/(\d+)", args[-1] if args else "")
    try:
        print(json.dumps(job(*m.groups()) if m else {"error": "not a pull request link"}))
    except subprocess.TimeoutExpired:
        print(json.dumps({"error": "GitHub took too long to answer"}))
    except RuntimeError as e:
        print(json.dumps({"error": str(e)}))
