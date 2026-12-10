// Build: swiftc -O -o ~/.local/bin/spotify-listen ~/.config/sakura-widgets/spotify-listen/main.swift
// Run at login: launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.sakura.spotify-listen.plist
// spotify-listen: keeps ~/.cache/sakura-widgets/spotify-now.txt up to date for the spotify + lyrics widgets.
// Spotify broadcasts com.spotify.client.PlaybackStateChanged on play/pause/skip/track change; we only ask
// Spotify (in-process AppleScript, no osascript launch) when that fires, plus every 30 s while playing
// to catch seeks. Idle cost ~0. Never launches Spotify.
// Line format: <epoch ms> TAB <playing|paused|stopped> TAB <id> TAB <name> TAB <artist> TAB <album> TAB <art url> TAB <duration ms> TAB <position s>
//          or: off
import AppKit

let dir = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".cache/sakura-widgets")
let out = dir.appendingPathComponent("spotify-now.txt")
let bundle = "com.spotify.client"
var playing = false

// The 3 s timeout matters: right after login Spotify can take minutes to answer Apple events, and
// this runs on the main thread, so without it every listener here (track changes, lock safety) froze.
let source = """
with timeout of 3 seconds
  tell application id "com.spotify.client"
    if player state is stopped then return "stopped"
    if player state is playing then
      set s to "playing"
    else
      set s to "paused"
    end if
    set t to current track
    set p to player position
    return s & tab & (id of t) & tab & (name of t) & tab & (artist of t) & tab & (album of t) & tab & (artwork url of t) & tab & (duration of t) & tab & (p as string)
  end tell
end timeout
"""
let script = NSAppleScript(source: source)!
var compiled = false
var retries = 0

func write(_ line: String) {
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let tmp = dir.appendingPathComponent("spotify-now.txt.tmp")
    try? (line + "\n").write(to: tmp, atomically: false, encoding: .utf8)
    _ = try? FileManager.default.replaceItemAt(out, withItemAt: tmp)
}

func running() -> Bool { !NSRunningApplication.runningApplications(withBundleIdentifier: bundle).isEmpty }

func sample() {
    guard running() else { playing = false; write("off"); return }
    if !compiled { var e: NSDictionary?; compiled = script.compileAndReturnError(&e) }
    var err: NSDictionary?
    guard let res = script.executeAndReturnError(&err).stringValue else {
        // No answer (still starting up, busy, or timed out): keep the last line and ask again soon,
        // for up to ~2 minutes. The next play/pause/skip notification starts over anyway.
        if retries < 24 {
            retries += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { sample() }
        }
        return
    }
    retries = 0
    let ms = Int(Date().timeIntervalSince1970 * 1000)
    playing = res.hasPrefix("playing")
    write(res == "stopped" ? "\(ms)\tstopped" : "\(ms)\t\(res)")
}

DistributedNotificationCenter.default().addObserver(forName: Notification.Name("com.spotify.client.PlaybackStateChanged"),
                                                    object: nil, queue: .main) { _ in retries = 0; sample() }
let ws = NSWorkspace.shared.notificationCenter
for n in [NSWorkspace.didLaunchApplicationNotification, NSWorkspace.didTerminateApplicationNotification] {
    ws.addObserver(forName: n, object: nil, queue: .main) { note in
        let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
        if app?.bundleIdentifier == bundle {
            if n == NSWorkspace.didTerminateApplicationNotification { playing = false; write("off") }
            else { DispatchQueue.main.asyncAfter(deadline: .now() + 3) { sample() } }
        }
    }
}
Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { _ in if playing { sample() } }
sample()

// ───────────── Lock screen safety + welcome card ─────────────
// The lock screen shows the desktop wallpaper, so on screensaver start / lock we run `wall.sh lock`
// (swaps a private image for a safe one) and `wall.sh unlock` when you're back. On unlock (and at login)
// a small card fades in over everything for ~4 s: a character, おかえり, the time, how long you were away.
// Test the card: spotify-listen --welcome
let home = FileManager.default.homeDirectoryForCurrentUser
let wallSh = home.appendingPathComponent(".config/sakura-widgets/wall.sh")
let assets = home.appendingPathComponent("Library/Application Support/Übersicht/widgets/sakura/assets")
let welcomeCast = ["ippo.gif", "hinata-kageyama.gif"]
let testMode = CommandLine.arguments.contains("--welcome")
var locked = false
var lockedAt: Date?
var lastWelcome = Date.distantPast

func wall(_ arg: String) {
    if testMode { return }
    let p = Process(); p.executableURL = wallSh; p.arguments = [arg]
    p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
    try? p.run()
}

func accent() -> NSColor {
    let f = dir.appendingPathComponent("wall-theme.json")
    if let d = try? Data(contentsOf: f), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
       let hex = (j["accent"] as? String)?.replacingOccurrences(of: "#", with: ""), hex.count == 6, let v = Int(hex, radix: 16) {
        return NSColor(srgbRed: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
    return NSColor(srgbRed: 1, green: 0.56, blue: 0.78, alpha: 1)
}

func label(_ s: String, _ font: NSFont, _ color: NSColor) -> NSTextField {
    let l = NSTextField(labelWithString: s); l.font = font; l.textColor = color; l.sizeToFit(); return l
}

var welcomeWin: NSWindow?
func showWelcome(away: TimeInterval?) {
    guard Date().timeIntervalSince(lastWelcome) > 20, let screen = NSScreen.main else { return }
    lastWelcome = Date()
    welcomeWin?.orderOut(nil)
    let W: CGFloat = 540, H: CGFloat = 150
    let f = screen.frame
    let rect = NSRect(x: f.midX - W / 2, y: f.minY + f.height * 0.16, width: W, height: H)
    let win = NSWindow(contentRect: rect, styleMask: .borderless, backing: .buffered, defer: false)
    win.isOpaque = false; win.backgroundColor = .clear; win.hasShadow = true
    win.level = .statusBar; win.ignoresMouseEvents = true; win.isReleasedWhenClosed = false
    win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]

    let fx = NSVisualEffectView(frame: NSRect(x: 0, y: 0, width: W, height: H))
    fx.material = .hudWindow; fx.blendingMode = .behindWindow; fx.state = .active
    fx.appearance = NSAppearance(named: .darkAqua)
    fx.wantsLayer = true; fx.layer?.cornerRadius = 22; fx.layer?.masksToBounds = true
    win.contentView = fx

    // character (animated gif), left
    let iv = NSImageView(frame: NSRect(x: 12, y: 8, width: 200, height: H - 16))
    iv.image = NSImage(contentsOf: assets.appendingPathComponent(welcomeCast.randomElement()!))
    iv.animates = true; iv.imageScaling = .scaleProportionallyUpOrDown
    fx.addSubview(iv)

    // text, right
    let hour = Calendar.current.component(.hour, from: Date())
    let sub = hour < 5 ? "Still up? Go easy tonight" : hour < 12 ? "おはよう · Good morning" : hour < 18 ? "こんにちは · Good afternoon" : "こんばんは · Good evening"
    let df = DateFormatter(); df.dateFormat = "EEE d MMM · HH:mm"
    var meta = df.string(from: Date())
    if let a = away, a >= 60 {
        let m = Int(a / 60)
        meta += m < 60 ? " · away \(m) min" : " · away \(m / 60) h \(m % 60) min"
    }
    let x: CGFloat = 226
    let t1 = label("おかえり、Harshit", .systemFont(ofSize: 30, weight: .heavy), accent())
    let t2 = label(sub, .systemFont(ofSize: 14, weight: .semibold), NSColor(white: 1, alpha: 0.92))
    let t3 = label(meta, .monospacedDigitSystemFont(ofSize: 12, weight: .regular), NSColor(white: 1, alpha: 0.65))
    t1.setFrameOrigin(NSPoint(x: x, y: 80)); t2.setFrameOrigin(NSPoint(x: x + 2, y: 54)); t3.setFrameOrigin(NSPoint(x: x + 2, y: 32))
    [t1, t2, t3].forEach { fx.addSubview($0) }

    // fade + rise in, hold, fade out
    win.alphaValue = 0
    win.setFrameOrigin(NSPoint(x: rect.minX, y: rect.minY - 14))
    win.orderFrontRegardless()
    NSAnimationContext.runAnimationGroup { c in
        c.duration = 0.45; c.timingFunction = CAMediaTimingFunction(name: .easeOut)
        win.animator().alphaValue = 1; win.animator().setFrameOrigin(rect.origin)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 4.2) {
        NSAnimationContext.runAnimationGroup({ c in c.duration = 0.7; win.animator().alphaValue = 0 },
                                            completionHandler: { win.orderOut(nil); iv.animates = false; if welcomeWin === win { welcomeWin = nil } })
    }
    welcomeWin = win
}

let dnc = DistributedNotificationCenter.default()
func on(_ name: String, _ f: @escaping () -> Void) {
    dnc.addObserver(forName: Notification.Name(name), object: nil, queue: .main) { _ in f() }
}
on("com.apple.screensaver.didstart") { if lockedAt == nil { lockedAt = Date() }; wall("lock") }
on("com.apple.screenIsLocked") { locked = true; if lockedAt == nil { lockedAt = Date() }; wall("lock") }
on("com.apple.screensaver.didstop") {
    // screensaver dismissed without a lock (password not required yet): put things back
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { if !locked { wall("unlock"); lockedAt = nil } }
}
on("com.apple.screenIsUnlocked") {
    locked = false; wall("unlock")
    let away = lockedAt.map { Date().timeIntervalSince($0) }; lockedAt = nil
    showWelcome(away: away)
}

// At start (login, or the helper restarting): clear a stale lock from a crash/reboot,
// and greet if this looks like a fresh login (system up < 5 min).
if FileManager.default.fileExists(atPath: dir.appendingPathComponent("locked").path) { wall("unlock") }
if ProcessInfo.processInfo.systemUptime < 300 || testMode {
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { showWelcome(away: testMode ? 2520 : nil) }
}
if testMode { DispatchQueue.main.asyncAfter(deadline: .now() + 8) { exit(0) } }

let app = NSApplication.shared
app.setActivationPolicy(.accessory)   // no Dock icon, no menu bar
app.run()
