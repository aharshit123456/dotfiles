// Frost over the whole screen: a click-through, capture-hidden overlay above every app.
// Build:  swiftc -O frost.swift -o ~/.local/bin/frost-overlay -framework AppKit -framework QuartzCore
// Run:    frost-overlay [--particles snow|rain|embers|petals|leaves] [--opacity 0.6]      (normally via the `frost` command)
import AppKit
import QuartzCore

let home = FileManager.default.homeDirectoryForCurrentUser.path
let texturePath = "\(home)/Library/Application Support/Übersicht/widgets/sakura/assets/frost.png"
let args = CommandLine.arguments
/// Particle kind: snow | rain | embers | petals | leaves | none   (--flakes is the old name for snow)
let particleKind: String = {
    if let i = args.firstIndex(of: "--particles"), i + 1 < args.count { return args[i + 1] }
    return args.contains("--flakes") ? "snow" : "none"
}()
/// Cursor trail: sparkle | petals | embers | droplets | leaves | sparks | none
let trailKind: String = {
    if let i = args.firstIndex(of: "--trail"), i + 1 < args.count { return args[i + 1] }
    return "none"
}()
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

/// Draws a particle sprite for each kind.
func particleImage(_ kind: String) -> CGImage {
    let cs = CGColorSpaceCreateDeviceRGB()
    let (w, h) = kind == "rain" ? (6, 48) : (kind == "petals" || kind == "leaves" ? (28, 28) : (24, 24))
    let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                        space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let cw = CGFloat(w), ch = CGFloat(h)
    switch kind {
    case "rain":                                   // thin streak, bright head at the bottom
        let g = CGGradient(colorsSpace: cs, colors: [CGColor(red: 0.85, green: 0.92, blue: 1, alpha: 0.9),
                                                     CGColor(red: 0.85, green: 0.92, blue: 1, alpha: 0)] as CFArray, locations: [0, 1])!
        ctx.clip(to: CGRect(x: cw * 0.3, y: 0, width: cw * 0.4, height: ch))
        ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: 0), end: CGPoint(x: 0, y: ch), options: [])
    case "petals", "leaves":
        let col = kind == "petals" ? CGColor(red: 1, green: 0.72, blue: 0.8, alpha: 0.95)
                                   : CGColor(red: 0.36, green: 0.62, blue: 0.3, alpha: 0.95)
        ctx.setFillColor(col)
        ctx.addEllipse(in: CGRect(x: cw * 0.28, y: ch * 0.08, width: cw * 0.44, height: ch * 0.84))
        ctx.fillPath()
        ctx.setFillColor(kind == "petals" ? CGColor(red: 1, green: 0.88, blue: 0.92, alpha: 0.7)
                                          : CGColor(red: 0.25, green: 0.45, blue: 0.2, alpha: 0.9))
        ctx.fill(CGRect(x: cw * 0.48, y: ch * 0.12, width: cw * 0.04, height: ch * 0.76))
    default:                                       // glowing speck: ice (white-blue) or ember (orange)
        let (inner, outer): (CGColor, CGColor) = {
            switch kind {
            case "embers":   return (CGColor(red: 1, green: 0.85, blue: 0.5, alpha: 1), CGColor(red: 1, green: 0.35, blue: 0.05, alpha: 0))
            case "droplets": return (CGColor(red: 0.85, green: 0.94, blue: 1, alpha: 1), CGColor(red: 0.45, green: 0.7, blue: 1, alpha: 0))
            case "sparks":   return (CGColor(red: 1, green: 1, blue: 1, alpha: 1), CGColor(red: 0.7, green: 0.55, blue: 1, alpha: 0))
            default:         return (CGColor(red: 0.95, green: 0.98, blue: 1, alpha: 1), CGColor(red: 0.8, green: 0.9, blue: 1, alpha: 0))
            }
        }()
        let g = CGGradient(colorsSpace: cs, colors: [inner, outer] as CFArray, locations: [0, 1])!
        ctx.drawRadialGradient(g, startCenter: CGPoint(x: cw / 2, y: ch / 2), startRadius: 0,
                               endCenter: CGPoint(x: cw / 2, y: ch / 2), endRadius: cw / 2, options: [])
    }
    return ctx.makeImage()!
}

/// GPU particle emitter tuned per element (AppKit y points up).
func emitter(_ kind: String, in b: CGRect) -> CAEmitterLayer? {
    guard kind != "none" else { return nil }
    let em = CAEmitterLayer(), c = CAEmitterCell()
    em.emitterShape = .line
    em.emitterSize = CGSize(width: b.width, height: 1)
    em.emitterPosition = CGPoint(x: b.midX, y: b.maxY + 20)
    c.contents = particleImage(kind)
    c.emissionLongitude = -.pi / 2
    switch kind {
    case "rain":
        c.birthRate = 9; c.lifetime = 2.2; c.velocity = 700; c.velocityRange = 200
        c.emissionRange = .pi / 60; c.scale = 0.6; c.scaleRange = 0.3; c.alphaRange = 0.4
    case "embers":                                 // rise from the bottom, wobble, burn out
        em.emitterPosition = CGPoint(x: b.midX, y: -10); em.renderMode = .additive
        c.emissionLongitude = .pi / 2; c.birthRate = 3; c.lifetime = 9; c.velocity = 70; c.velocityRange = 40
        c.emissionRange = .pi / 6; c.xAcceleration = 4; c.scale = 0.3; c.scaleRange = 0.2; c.alphaSpeed = -0.12
    case "petals", "leaves":                       // blown in from the top-left, tumbling
        em.emitterPosition = CGPoint(x: b.width * 0.3, y: b.maxY + 20)
        c.birthRate = kind == "petals" ? 1.2 : 0.5; c.lifetime = 26; c.velocity = 45; c.velocityRange = 20
        c.emissionLongitude = -.pi / 2.6; c.emissionRange = .pi / 5; c.xAcceleration = 6; c.yAcceleration = -4
        c.spin = 1.2; c.spinRange = 2.5; c.scale = kind == "petals" ? 0.55 : 0.75; c.scaleRange = 0.25; c.alphaSpeed = -0.03
    default:                                       // snow
        em.renderMode = .additive
        c.birthRate = 0.9; c.lifetime = 22; c.velocity = 28; c.velocityRange = 14; c.emissionRange = .pi / 10
        c.yAcceleration = -3; c.xAcceleration = 2; c.scale = 0.35; c.scaleRange = 0.25; c.alphaSpeed = -0.06
        c.spin = 0.4; c.spinRange = 1.2
    }
    em.emitterCells = [c]
    return em
}

/// Small burst emitter that sits at the cursor; switched on only while the mouse moves.
func trailEmitter(_ kind: String) -> CAEmitterLayer? {
    guard kind != "none" else { return nil }
    let em = CAEmitterLayer(), c = CAEmitterCell()
    em.emitterShape = .point
    em.birthRate = 0                               // off until the mouse moves
    c.contents = particleImage(kind == "sparkle" ? "snow" : kind)
    c.emissionRange = 2 * .pi
    c.lifetime = 1.1; c.lifetimeRange = 0.4
    c.velocity = 22; c.velocityRange = 18
    c.scale = 0.22; c.scaleRange = 0.12; c.scaleSpeed = -0.12
    c.alphaSpeed = -0.9
    c.birthRate = 45
    switch kind {
    case "petals", "leaves":
        c.birthRate = 9; c.lifetime = 1.8; c.scale = kind == "petals" ? 0.42 : 0.5; c.yAcceleration = -60
        c.spin = 2; c.spinRange = 4; c.alphaSpeed = -0.55
    case "embers":
        em.renderMode = .additive; c.yAcceleration = 45; c.birthRate = 35
    case "droplets":
        c.yAcceleration = -120; c.birthRate = 25; c.velocity = 10
    case "sparks":
        em.renderMode = .additive; c.velocity = 70; c.velocityRange = 50; c.lifetime = 0.35; c.birthRate = 60
    default:                                       // sparkle (ice)
        em.renderMode = .additive; c.yAcceleration = -15
    }
    em.emitterCells = [c]
    return em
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
    var trail: CAEmitterLayer?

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

        if let em = emitter(particleKind, in: root.bounds) { root.addSublayer(em) }
        if let t = trailEmitter(trailKind) { root.addSublayer(t); trail = t }   // not masked: stays visible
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
        if let t = trail {
            t.emitterPosition = local
            t.birthRate = screen.frame.contains(p) ? 1 : 0
        }
        CATransaction.commit()
    }

    func stopTrail() { trail?.birthRate = 0 }
}

final class App: NSObject, NSApplicationDelegate {
    var overlays: [Overlay] = []
    var lastMove = Date.distantPast
    var idle: Timer?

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
        idle?.invalidate()
        idle = Timer.scheduledTimer(withTimeInterval: 0.12, repeats: false) { [weak self] _ in
            self?.overlays.forEach { $0.stopTrail() }            // mouse stopped: no new particles
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)                              // no Dock icon, no menu bar
let delegate = App()
app.delegate = delegate
app.run()
