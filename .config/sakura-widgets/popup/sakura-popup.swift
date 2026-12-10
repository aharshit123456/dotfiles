// sakura-popup: a small floating reminder card for the Sakura habit reminders.
// Shows above every window (all Spaces, full-screen apps too), centred on screen, with Done / Snooze buttons
// that write straight back through shelf.py. Closes itself when everything is handled, or after 15 min.
//
// Build:  swiftc -O -o ~/.local/bin/sakura-popup ~/.config/sakura-widgets/popup/sakura-popup.swift
// Usage:  sakura-popup <base64 json>   {"title": "...", "accent": "#ff8fc7",
//                                       "items": [{"id", "label", "body", "count", "target"}]}
import AppKit
import WebKit

let python = "/opt/homebrew/bin/python3"
let shelf = NSString(string: "~/.config/sakura-widgets/shelf.py").expandingTildeInPath

final class Panel: NSPanel {
    override var canBecomeKey: Bool { true }
}

final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandler {
    let payload: String
    var panel: Panel!
    var web: WKWebView!
    let width: CGFloat = 420
    var screen = NSRect.zero
    var shown = false

    init(payload: String) { self.payload = payload }

    func applicationDidFinishLaunching(_ note: Notification) {
        screen = (NSScreen.main ?? NSScreen.screens[0]).visibleFrame
        let frame = centred(160)
        panel = Panel(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.level = .statusBar
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.isMovableByWindowBackground = true
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]

        let blur = NSVisualEffectView(frame: NSRect(origin: .zero, size: frame.size))
        blur.material = .hudWindow
        blur.blendingMode = .behindWindow
        blur.state = .active
        blur.wantsLayer = true
        blur.layer?.cornerRadius = 18
        blur.layer?.masksToBounds = true
        blur.autoresizingMask = [.width, .height]

        let cfg = WKWebViewConfiguration()
        cfg.userContentController.add(self, name: "ui")
        web = WKWebView(frame: blur.bounds, configuration: cfg)
        web.autoresizingMask = [.width, .height]
        web.setValue(false, forKey: "drawsBackground")
        blur.addSubview(web)
        panel.contentView = blur

        web.loadHTMLString(page(payload), baseURL: nil)

        // stays hidden until the page reports its height, then fades in centred (see "size")
        panel.alphaValue = 0
        Timer.scheduledTimer(withTimeInterval: 15 * 60, repeats: false) { _ in self.close() }
    }

    func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard let d = msg.body as? [String: Any], let type = d["type"] as? String else { return }
        switch type {
        case "size":
            if let h = d["h"] as? Double {
                let f = centred(CGFloat(h))
                if shown {
                    panel.setFrame(f, display: true, animate: true)
                } else {
                    // first paint: rise a little while fading in
                    shown = true
                    NSSound(named: "Glass")?.play()
                    panel.setFrame(f.offsetBy(dx: 0, dy: -18), display: true)
                    panel.orderFrontRegardless()
                    NSAnimationContext.runAnimationGroup { ctx in
                        ctx.duration = 0.32
                        ctx.timingFunction = CAMediaTimingFunction(name: .easeOut)
                        panel.animator().alphaValue = 1
                        panel.animator().setFrame(f, display: true)
                    }
                }
            }
        case "tick", "snooze":
            // only habit ids and minutes get through, never free text
            guard let id = d["id"] as? String, id.range(of: "^[A-Za-z0-9_]{1,40}$", options: .regularExpression) != nil else { return }
            var args = [shelf, type == "tick" ? "habit-tick" : "snooze", id]
            if type == "snooze" { args.append(String(max(1, min(240, (d["min"] as? Int) ?? 15)))) }
            let p = Process()
            p.executableURL = URL(fileURLWithPath: python)
            p.arguments = ["-I"] + args
            p.standardOutput = FileHandle.nullDevice
            try? p.run()
        case "close":
            close()
        default:
            break
        }
    }

    // centred on the screen, nudged slightly above the middle like a system alert
    func centred(_ h: CGFloat) -> NSRect {
        NSRect(x: screen.midX - width / 2, y: screen.midY - h / 2 + screen.height * 0.08, width: width, height: h)
    }

    func close() {
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.25
            panel.animator().alphaValue = 0
            panel.animator().setFrameOrigin(NSPoint(x: panel.frame.minX, y: panel.frame.minY - 14))
        }, completionHandler: { NSApp.terminate(nil) })
    }

    func page(_ b64: String) -> String {
        return """
        <!doctype html><html><head><meta charset="utf-8"><style>
        :root { --accent: #ff8fc7; }
        * { box-sizing: border-box; }
        html, body { margin: 0; background: transparent; font-family: -apple-system, sans-serif; color: #fbeaff;
                     -webkit-user-select: none; cursor: default; overflow: hidden; }
        .card { padding: 14px 14px 12px; background: linear-gradient(135deg, rgba(255,143,199,0.16), rgba(120,80,200,0.14) 60%, rgba(23,13,36,0.25));
              }
        .head { display: flex; align-items: center; gap: 8px; font-size: 10px; letter-spacing: 0.22em; text-transform: uppercase; margin-bottom: 8px; }
        .head b { color: var(--accent); font-weight: 700; letter-spacing: 0.12em; }
        .head .time { margin-left: auto; opacity: 0.6; letter-spacing: 0.08em; }
        .x { width: 20px; height: 20px; border-radius: 50%; border: 0; background: rgba(255,255,255,0.1); color: #fff; cursor: pointer; font-size: 12px; line-height: 20px; padding: 0; }
        .x:hover { background: rgba(255,255,255,0.22); }
        .item { display: flex; align-items: center; gap: 11px; padding: 8px; margin: 0 -6px; border-radius: 12px; transition: opacity .25s, transform .25s, background .2s; }
        .item:hover { background: rgba(255,255,255,0.06); }
        .item.gone { opacity: 0; transform: translateX(20px); }
        .icon { width: 38px; height: 38px; flex: none; border-radius: 11px; display: flex; align-items: center; justify-content: center; font-size: 20px;
                background: rgba(255,255,255,0.1); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.08); }
        .txt { flex: 1; min-width: 0; }
        .lbl { font-size: 13.5px; font-weight: 650; }
        .body { font-size: 11.5px; opacity: 0.75; margin-top: 1px; }
        .dots { display: flex; gap: 4px; margin-top: 5px; }
        .dots i { width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1.4px rgba(255,255,255,0.4); }
        .dots i.on { background: var(--accent); box-shadow: 0 0 6px var(--accent); }
        .btns { display: flex; flex-direction: column; gap: 5px; }
        button.b { font: inherit; font-size: 11px; border: 0; border-radius: 8px; padding: 5px 11px; cursor: pointer; white-space: nowrap; }
        .done { background: var(--accent); color: #170d24; font-weight: 700; }
        .done:hover { filter: brightness(1.1); }
        .snz { background: rgba(255,255,255,0.1); color: #fbeaff; }
        .snz:hover { background: rgba(255,255,255,0.2); }
        .ok { font-size: 12px; color: #8ff0d0; font-weight: 600; }
        </style></head><body><div class="card" id="card"></div><script>
        const d = JSON.parse(decodeURIComponent(escape(atob("\(b64)"))));
        if (d.accent) document.documentElement.style.setProperty("--accent", d.accent);
        const post = (m) => window.webkit.messageHandlers.ui.postMessage(m);
        const ICONS = [[/gym|workout|lift|exercise/, "🏋️"], [/protein|meal|eat|food/, "🍗"], [/skip|rope|jump/, "🪢"], [/office|work/, "💼"],
                       [/water|drink|hydrat/, "💧"], [/read|book|manga/, "📖"], [/walk|step|run/, "👟"], [/sleep|bed/, "😴"], [/med|pill|vitamin/, "💊"],
                       [/stretch|yoga/, "🧘"], [/code|leetcode/, "💻"]];
        const icon = (l) => (ICONS.find(([r]) => r.test(l.toLowerCase())) || [0, "🌸"])[1];
        const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
        const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        let left = d.items.length;
        const card = document.getElementById("card");
        card.innerHTML = `<div class="head"><b>${esc(d.title || "reminder")}</b><span class="time">${now}</span><button class="x" id="x">×</button></div>` +
          d.items.map((it, n) => `<div class="item" id="i${n}"><div class="icon">${icon(it.label)}</div>
            <div class="txt"><div class="lbl">${esc(it.label)}</div><div class="body">${esc(it.body)}</div>
            ${it.target > 1 ? `<div class="dots">${Array.from({ length: it.target }, (_, k) => `<i class="${k < it.count ? "on" : ""}"></i>`).join("")}</div>` : ""}</div>
            <div class="btns"><button class="b done" data-n="${n}">Done ✓</button><button class="b snz" data-n="${n}">Snooze 15m</button></div></div>`).join("");
        const finish = (n, how) => {
          const el = document.getElementById("i" + n);
          el.querySelector(".btns").innerHTML = `<span class="ok">${how}</span>`;
          setTimeout(() => { el.classList.add("gone"); setTimeout(() => { el.remove(); size(); if (--left === 0) post({ type: "close" }); }, 260); }, 650);
        };
        card.addEventListener("click", (e) => {
          const b = e.target.closest("button"); if (!b) return;
          if (b.id === "x") return post({ type: "close" });
          const n = +b.dataset.n, it = d.items[n];
          if (b.classList.contains("done")) { post({ type: "tick", id: it.id }); finish(n, "nice ✓"); }
          else { post({ type: "snooze", id: it.id, min: 15 }); finish(n, "in 15 min"); }
        });
        const size = () => post({ type: "size", h: Math.ceil(card.getBoundingClientRect().height) });
        size(); new ResizeObserver(size).observe(card);
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") post({ type: "close" }); });
        </script></body></html>
        """
    }
}

let args = CommandLine.arguments
guard args.count > 1, Data(base64Encoded: args[1]) != nil else {
    FileHandle.standardError.write("usage: sakura-popup <base64 json>\n".data(using: .utf8)!)
    exit(2)
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = App(payload: args[1])
app.delegate = delegate
app.run()
