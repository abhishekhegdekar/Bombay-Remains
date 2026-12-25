import SwiftUI
import WebKit

#if os(macOS)
struct GameView: NSViewRepresentable {
    let game: Game
    func makeNSView(context: Context) -> WKWebView { game.web }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#else
struct GameView: UIViewRepresentable {
    let game: Game
    func makeUIView(context: Context) -> WKWebView { game.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#endif

/// The game's page in a web view, which draws it through Metal in a process of its own.
@MainActor
final class Game: NSObject {
    let web: WKWebView
    private let bridge: GameBridge
    private var started = false

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(GameFiles(), forURLScheme: GameFiles.scheme)
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .nonPersistent()
        config.preferences.isTextInteractionEnabled = false
        #if os(macOS)
        // Without this a page is only told of keys, not of Tab, on Macs with keyboard navigation off.
        config.preferences.tabFocusesLinks = true
        #else
        config.allowsInlineMediaPlayback = true
        #endif
        bridge = GameBridge()
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "bombay")
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 1440, height: 900), configuration: config)
        super.init()
        bridge.web = web
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsLinkPreview = false
        web.underPageBackgroundColor = .init(red: 13 / 255, green: 15 / 255, blue: 20 / 255, alpha: 1)
        #if os(iOS)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        #endif
        #if DEBUG
        web.isInspectable = true
        #endif
        load(afterCrash: false)
    }

    /// Opens the page with the device's facts and the saves already in it, because it asks for them at once.
    private func load(afterCrash: Bool) {
        let content = web.configuration.userContentController
        content.removeAllUserScripts()
        content.addUserScript(bridge.startScript(afterCrash: afterCrash))
        web.load(URLRequest(url: GameFiles.start))
    }
}

extension Game: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        bridge.tellAll()
        guard !started else { return }
        started = true
        #if os(macOS)
        web.window?.makeFirstResponder(web)
        bridge.openAsLeft()
        #endif
        #if DEBUG
        SelfTest.runIfAsked(web, bridge)
        #endif
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == GameFiles.scheme || url.scheme == "blob" || url.scheme == "data" { return .allow }
        bridge.openOutside(url)
        return .cancel
    }

    /// The system ended the page, most often for want of memory: it starts again from the save, one step lighter.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load(afterCrash: true)
    }
}

extension Game: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { bridge.openOutside(url) }
        return nil
    }

    #if os(macOS)
    /// "Import a save".
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        return panel.runModal() == .OK ? panel.urls : nil
    }
    #else
    /// Tilt steering: the player has just switched it on in the game.
    func webView(_ webView: WKWebView, decideDeviceOrientationAndMotionPermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo) async -> WKPermissionDecision {
        .grant
    }
    #endif
}
