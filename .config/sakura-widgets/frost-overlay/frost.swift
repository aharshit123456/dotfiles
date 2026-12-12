// Frost over the whole screen: a click-through, capture-hidden overlay above every app.
// Build:  swiftc -O frost.swift -o ~/.local/bin/frost-overlay -framework AppKit -framework QuartzCore
// Run:    frost-overlay [--flakes] [--opacity 0.6]      (normally via the `frost` command)
import AppKit
import QuartzCore

let home = FileManager.default.homeDirectoryForCurrentUser.path
let texturePath = "\(home)/Library/Application Support/Übersicht/widgets/sakura/assets/frost.png"
let args = CommandLine.arguments
let withFlakes = args.contains("--flakes")
let frostOpacity: Float = {
    if let i = args.firstIndex(of: "--opacity"), i + 1 < args.count, let v = Float(args[i + 1]) { return v }
    return 0.6                                   // lighter than the desktop widget so app text stays readable
}()
let meltRadius: CGFloat = 170                    // clear circle around the cursor (points)

/// Soft radial "hole" used as a mask: opaque everywhere, clear in the middle.
func holeImage(clear: CGFloat, end: CGFloat, size: Int = 1024) -> CGImage {
    let cs = CGColorSpaceCreateDeviceGray()
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: cs, bitmapInfo: CGImageAlphaInfo.alphaOnly.rawValue)!
    ctx.setFillColor(gray: 0, alpha: 1)
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
    let c = CGFloat(size) / 2
    let g = CGGradient(colorsSpace: cs, colors: [CGColor(gray: 0, alpha: 0), CGColor(gray: 0, alpha: 0),
                                                 CGColor(gray: 0, alpha: 1)] as CFArray,
                       locations: [0, clear, end])!
    ctx.setBlendMode(.copy)
    ctx.drawRadialGradient(g, startCenter: CGPoint(x: c, y: c), startRadius: 0,
                           endCenter: CGPoint(x: c, y: c), endRadius: c, options: [.drawsAfterEndLocation])
    return ctx.makeImage()!
}

/// Small glowing ice speck for the particle emitter.
func flakeImage(size: Int = 24) -> CGImage {
    let cs = CGColorSpaceCreateDeviceRGB()
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let c = CGFloat(size) / 2
    let g = CGGradient(colorsSpace: cs, colors: [CGColor(red: 0.95, green: 0.98, blue: 1, alpha: 1),
                                                 CGColor(red: 0.8, green: 0.9, blue: 1, alpha: 0)] as CFArray,
                       locations: [0, 1])!
    ctx.drawRadialGradient(g, startCenter: CGPoint(x: c, y: c), startRadius: 0,
                           endCenter: CGPoint(x: c, y: c), endRadius: c, options: [])
    return ctx.makeImage()!
}

final class FrostWindow: NSWindow {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

final class Overlay {
    let window: FrostWindow
    let frost = CALayer()
    let mask = CALayer()
    let screen: NSScreen

    init(screen: NSScreen, texture: CGImage, hole: (CGFloat) -> CGImage, flake: CGImage) {
        self.screen = screen
        window = FrostWindow(contentRect: screen.frame, styleMask: .borderless, backing: .buffered, defer: false)
        window.isOpaque = false
        window.backgroundColor = .clear
        window.hasShadow = false
        window.ignoresMouseEvents = true                         // clicks and typing pass through
        window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.screenSaverWindow)))
        window.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
        window.sharingType = .none                               // keep it out of screenshots / screen shares
        window.isReleasedWhenClosed = false

        let root = CALayer()
        root.frame = CGRect(origin: .zero, size: screen.frame.size)
        let view = NSView(frame: root.frame)
        view.wantsLayer = true
        view.layer = root
        window.contentView = view

        frost.frame = root.bounds
        frost.contents = texture
        frost.contentsGravity = .resize
        frost.opacity = frostOpacity
        frost.contentsScale = screen.backingScaleFactor
        // mask: opaque everywhere except a soft hole at its centre; the layer is twice the screen's
        // longest side so it still covers every pixel wherever the cursor is
        let side = 2 * max(screen.frame.width, screen.frame.height) + 200
        mask.contents = hole(side)
        mask.bounds = CGRect(x: 0, y: 0, width: side, height: side)
        mask.position = CGPoint(x: -side, y: -side)
        frost.mask = mask
        root.addSublayer(frost)

        if withFlakes {
            let em = CAEmitterLayer()
            em.emitterShape = .line
            em.emitterPosition = CGPoint(x: root.bounds.midX, y: root.bounds.maxY + 10)
            em.emitterSize = CGSize(width: root.bounds.width, height: 1)
            em.renderMode = .additive
            let cell = CAEmitterCell()
            cell.contents = flake
            cell.birthRate = 0.9
            cell.lifetime = 22
            cell.velocity = 28
            cell.velocityRange = 14
            cell.emissionLongitude = -.pi / 2                    // downwards (AppKit y points up)
            cell.emissionRange = .pi / 10
            cell.yAcceleration = -3
            cell.xAcceleration = 2
            cell.scale = 0.35
            cell.scaleRange = 0.25
            cell.alphaSpeed = -0.06                              // melts on the way down
            cell.spin = 0.4
            cell.spinRange = 1.2
            em.emitterCells = [cell]
            root.addSublayer(em)
        }
        window.orderFrontRegardless()
        frost.opacity = 0
        let fade = CABasicAnimation(keyPath: "opacity")         // "freezing over" when it starts
        fade.fromValue = 0
        fade.toValue = frostOpacity
        fade.duration = 4
        frost.add(fade, forKey: "in")
        frost.opacity = frostOpacity
    }

    func moveHole(to p: NSPoint) {
        let local = CGPoint(x: p.x - screen.frame.minX, y: p.y - screen.frame.minY)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        mask.position = local
        CATransaction.commit()
    }
}

final class App: NSObject, NSApplicationDelegate {
    var overlays: [Overlay] = []
    var lastMove = Date.distantPast

    func applicationDidFinishLaunching(_ n: Notification) {
        guard let src = NSImage(contentsOfFile: texturePath),
              let texture = src.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
            FileHandle.standardError.write("frost: texture not found at \(texturePath)\n".data(using: .utf8)!)
            exit(1)
        }
        let hole: (CGFloat) -> CGImage = { side in
            let half = side / 2
            return holeImage(clear: meltRadius * 0.35 / half, end: meltRadius / half)
        }
        let flake = flakeImage()
        overlays = NSScreen.screens.map { Overlay(screen: $0, texture: texture, hole: hole, flake: flake) }
        // follow the cursor without needing any permission (mouse-move monitors don't need Accessibility)
        NSEvent.addGlobalMonitorForEvents(matching: [.mouseMoved, .leftMouseDragged, .rightMouseDragged]) { [weak self] _ in
            self?.cursorMoved()
        }
        cursorMoved()
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification,
                                               object: nil, queue: .main) { _ in
            // displays changed: simplest correct thing is to restart cleanly
            let p = Process(); p.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
            p.arguments = Array(CommandLine.arguments.dropFirst()); try? p.run(); exit(0)
        }
        signal(SIGTERM) { _ in exit(0) }
    }

    func cursorMoved() {
        let now = Date()
        if now.timeIntervalSince(lastMove) < 1.0 / 40 { return }  // at most 40 updates a second
        lastMove = now
        let p = NSEvent.mouseLocation
        for o in overlays { o.moveHole(to: p) }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)                              // no Dock icon, no menu bar
let delegate = App()
app.delegate = delegate
app.run()
