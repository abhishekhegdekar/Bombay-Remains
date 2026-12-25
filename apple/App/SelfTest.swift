#if DEBUG
import WebKit

/// Lets a script play the game and look at it, in debug builds only: tools/apple/play.mjs starts the app with
/// BOMBAY_TEST set to the script's text and reads what it prints.
@MainActor
enum SelfTest {
    static func runIfAsked(_ web: WKWebView, _ bridge: GameBridge) {
        let env = ProcessInfo.processInfo.environment
        guard let coded = env["BOMBAY_TEST"], let data = Data(base64Encoded: coded) else { return }
        GameBridge.staysAwake = true
        let folder = URL(filePath: env["BOMBAY_SHOTS"] ?? NSTemporaryDirectory(), directoryHint: .isDirectory)
        bridge.testMessage = { ask in
            if let line = ask["say"] as? String { say(line) }
            if let shot = ask["shot"] as? String, let picture = try? await web.takeSnapshot(configuration: nil) {
                try? jpeg(picture)?.write(to: folder.appending(path: "\(shot).jpg"))
            }
            return true
        }
        #if os(macOS)
        NSApp.activate(ignoringOtherApps: true)
        web.window?.makeKeyAndOrderFront(nil)
        if let full = web.window?.screen?.visibleFrame, env["BOMBAY_BIG"] != nil { web.window?.setFrame(full, display: true) }
        #endif
        Task {
            do {
                _ = try await web.callAsyncJavaScript(String(decoding: data, as: UTF8.self), contentWorld: .page)
            } catch {
                say("FAIL the test stopped: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            }
            say("THE END")
            exit(0)
        }
    }

    private static func say(_ line: String) {
        print("BR> \(line)")
        fflush(stdout)
    }

    #if os(macOS)
    private static func jpeg(_ picture: NSImage) -> Data? {
        guard let bits = picture.tiffRepresentation.flatMap(NSBitmapImageRep.init(data:)) else { return nil }
        return bits.representation(using: .jpeg, properties: [.compressionFactor: 0.8])
    }
    #else
    private static func jpeg(_ picture: UIImage) -> Data? { picture.jpegData(compressionQuality: 0.8) }
    #endif
}
#endif
