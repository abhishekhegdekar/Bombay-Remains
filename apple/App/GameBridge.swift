import GameController
import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// What the game can ask of the app, and what the app tells the game. The page's side is bridge.js.
@MainActor
final class GameBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var web: WKWebView?
    private let saves = Saves()
    private let motors = Motors()
    private var activity: NSObjectProtocol?
    private var mouseHeld = false
    private var memory: DispatchSourceMemoryPressure?
    #if DEBUG
    var testMessage: (([String: Any]) async -> Any?)?
    /// A test plays on whichever window is in front.
    static var staysAwake = false
    #endif

    override init() {
        super.init()
        let hear = { [weak self] (name: Notification.Name, act: @escaping @MainActor (GameBridge) -> Void) in
            _ = NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
                MainActor.assumeIsolated { if let self { act(self) } }
            }
        }
        hear(ProcessInfo.thermalStateDidChangeNotification) { $0.tellAll() }
        hear(.NSProcessInfoPowerStateDidChange) { $0.tellAll() }
        hear(.GCControllerDidBecomeCurrent) { $0.tellAll() }
        hear(.GCControllerDidDisconnect) { $0.tellAll() }
        #if os(macOS)
        hear(NSApplication.didResignActiveNotification) { $0.sleep() }
        hear(NSApplication.didBecomeActiveNotification) { $0.call("awake()") }
        hear(NSApplication.willTerminateNotification) { $0.saves.finish() }
        hear(NSWindow.didEnterFullScreenNotification) { $0.fullScreenIs(true) }
        hear(NSWindow.didExitFullScreenNotification) { $0.fullScreenIs(false) }
        #else
        hear(UIApplication.willResignActiveNotification) { $0.sleep() }
        hear(UIApplication.didEnterBackgroundNotification) { $0.saves.finish() }
        hear(UIApplication.didBecomeActiveNotification) { $0.call("awake()") }
        hear(UIApplication.didReceiveMemoryWarningNotification) { $0.call("shortOfMemory()") }
        #endif
        let pressure = DispatchSource.makeMemoryPressureSource(eventMask: [.critical], queue: .main)
        pressure.setEventHandler { [weak self] in MainActor.assumeIsolated { self?.call("shortOfMemory()") } }
        pressure.resume()
        memory = pressure
    }

    // MARK: To the page

    func startScript(afterCrash: Bool) -> WKUserScript {
        var facts = Device.facts().merging(news()) { $1 }
        facts["crashed"] = afterCrash
        facts["phoneMotor"] = Motors.phoneHasMotor
        let source = try! String(contentsOf: Bundle.main.url(forResource: "bridge", withExtension: "js")!, encoding: .utf8)
        return WKUserScript(source: source.replacingOccurrences(of: "__START__", with: Self.json(["facts": facts, "saves": saves.all])), injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    private func news() -> [String: Any] {
        var now = Device.state()
        now["motors"] = motors.ready
        #if os(macOS)
        now["fullScreen"] = web?.window?.styleMask.contains(.fullScreen) ?? false
        #endif
        return now
    }

    func tellAll() {
        run("window.BombayApp?.told(\(Self.json(news())))")
    }

    private func call(_ what: String) {
        run("window.bombayApp?.\(what)")
    }

    private func run(_ js: String) {
        web?.evaluateJavaScript(js)
    }

    private func sleep() {
        #if DEBUG
        if Self.staysAwake { return }
        #endif
        call("asleep()")
        holdMouse(false)
    }

    /// U+2028 and U+2029 are fine in JSON and in scripts since ES2019; "</" can't end a script given this way.
    private static func json(_ value: Any) -> String {
        String(decoding: try! JSONSerialization.data(withJSONObject: value), as: UTF8.self)
    }

    // MARK: From the page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == GameFiles.scheme, let ask = message.body as? [String: Any], let name = ask["name"] as? String else { return (nil, "not understood") }
        let on = ask["on"] as? Bool ?? false
        let number = { (key: String) in (ask[key] as? NSNumber)?.doubleValue ?? 0 }
        switch name {
        case "put":
            if let key = ask["key"] as? String, let value = ask["value"] as? String { saves.put(key, value) }
        case "remove":
            if let key = ask["key"] as? String { saves.put(key, nil) }
        case "awake":
            keepAwake(on)
        case "open":
            if let text = ask["url"] as? String, let url = URL(string: text) { openOutside(url) }
        case "file":
            if let file = ask["file"] as? String, let text = ask["base64"] as? String, let data = Data(base64Encoded: text) { give(file: file, data) }
        case "rumble":
            motors.rumble(ms: number("ms"), strong: number("strong"), weak: number("weak"))
        case "buzz":
            motors.buzz((ask["pattern"] as? [NSNumber] ?? []).map(\.doubleValue))
        case "holdMouse":
            holdMouse(on)
        case "turn":
            #if os(iOS)
            Turning.hold(sideways: on, in: web?.window)
            #endif
        case "fullScreen":
            #if os(macOS)
            if let window = web?.window, window.styleMask.contains(.fullScreen) != on { window.toggleFullScreen(nil) }
            #endif
        case "exit":
            saves.finish()
            #if os(macOS)
            NSApp.terminate(nil)
            #endif
        default:
            #if DEBUG
            if name == "test" { return (await testMessage?(ask), nil) }
            #endif
        }
        return (nil, nil)
    }

    /// Only ever web pages and mail: the game has links to its maker, nothing else.
    func openOutside(_ url: URL) {
        guard ["https", "mailto"].contains(url.scheme) else { return }
        #if os(macOS)
        NSWorkspace.shared.open(url)
        #else
        UIApplication.shared.open(url)
        #endif
    }

    /// While a drive is on, the screen stays lit, and a Mac doesn't slow the app down to save power.
    private func keepAwake(_ on: Bool) {
        #if os(iOS)
        UIApplication.shared.isIdleTimerDisabled = on
        #else
        if on, activity == nil {
            activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled, .latencyCritical], reason: "Playing")
        } else if !on, let was = activity {
            ProcessInfo.processInfo.endActivity(was)
            activity = nil
        }
        #endif
    }

    /// Holds the pointer still and out of sight. The page goes on hearing how far the mouse moves.
    private func holdMouse(_ on: Bool) {
        #if os(macOS)
        guard on != mouseHeld else { return }
        mouseHeld = on
        CGAssociateMouseAndMouseCursorPosition(on ? 0 : 1)
        if on { NSCursor.hide() } else { NSCursor.unhide() }
        #endif
    }

    #if os(macOS)
    private static let leftFull = "openInFullScreen"

    /// Full screen the first time, as games are, and where macOS turns its Game Mode on; after that as it was left.
    func openAsLeft() {
        guard let window = web?.window else { return }
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.isMovableByWindowBackground = false
        #if DEBUG
        if Self.staysAwake { return }
        #endif
        let full = UserDefaults.standard.object(forKey: Self.leftFull) as? Bool ?? true
        if full, !window.styleMask.contains(.fullScreen) { window.toggleFullScreen(nil) }
    }

    private func fullScreenIs(_ on: Bool) {
        UserDefaults.standard.set(on, forKey: Self.leftFull)
        tellAll()
    }

    private func give(file: String, _ data: Data) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = file
        panel.canCreateDirectories = true
        if panel.runModal() == .OK, let url = panel.url { try? data.write(to: url, options: .atomic) }
    }
    #else
    /// The share sheet: Files, Photos, AirDrop or a message, as the player likes.
    private func give(file: String, _ data: Data) {
        let url = URL.temporaryDirectory.appending(path: (file as NSString).lastPathComponent)
        guard (try? data.write(to: url, options: .atomic)) != nil, let web, let top = web.window?.rootViewController else { return }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = web
        sheet.popoverPresentationController?.sourceRect = CGRect(x: web.bounds.midX, y: web.bounds.midY, width: 1, height: 1)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        top.present(sheet, animated: true)
    }
    #endif
}
