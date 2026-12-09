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

let source = """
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
"""
let script = NSAppleScript(source: source)!
var compiled = false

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
    let res = script.executeAndReturnError(&err).stringValue ?? "stopped"
    let ms = Int(Date().timeIntervalSince1970 * 1000)
    playing = res.hasPrefix("playing")
    write(res == "stopped" ? "\(ms)\tstopped" : "\(ms)\t\(res)")
}

DistributedNotificationCenter.default().addObserver(forName: Notification.Name("com.spotify.client.PlaybackStateChanged"),
                                                    object: nil, queue: .main) { _ in sample() }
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
RunLoop.main.run()
