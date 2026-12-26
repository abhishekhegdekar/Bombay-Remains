import SwiftUI

/// One screen with the game on it, on a Mac, an iPhone or an iPad.
@main
struct BombayRemainsApp: App {
    @State private var game = Game()
    #if os(iOS)
    @UIApplicationDelegateAdaptor(Turning.self) private var turning
    #endif

    var body: some Scene {
        #if os(macOS)
        Window("Bombay Remains", id: "game") {
            // Below the title bar: under it, the window's own buttons would cover the score, and beside the notch
            // the top of the page is cut off.
            GameView(game: game)
                .frame(minWidth: 960, minHeight: 600)
                .background(Color.ink.ignoresSafeArea())
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 1440, height: 900)
        .commands {
            // A game has no documents, text or toolbars, so those menus go.
            CommandGroup(replacing: .newItem) {}
            CommandGroup(replacing: .undoRedo) {}
            CommandGroup(replacing: .pasteboard) {}
            CommandGroup(replacing: .help) {
                Link("Bombay Remains on GitHub", destination: URL(string: "https://github.com/abhishekhegdekar/Bombay-Remains")!)
            }
        }
        #else
        WindowGroup {
            GameView(game: game)
                .ignoresSafeArea()
                .background(Color.ink)
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
                // Steering near an edge must not open Control Center: the first swipe there is the game's.
                .defersSystemGestures(on: .all)
        }
        #endif
    }
}

extension Color {
    /// The game's own dark, so nothing flashes before its first picture.
    static let ink = Color(red: 13 / 255, green: 15 / 255, blue: 20 / 255)
}

#if os(iOS)
/// Story Mode is played with the screen on its side: the game asks, and the system turns the screen, also with
/// the rotation lock on. An iPad window beside another app can't be turned; there the page asks the player.
final class Turning: NSObject, UIApplicationDelegate {
    @MainActor private static var allowed: UIInterfaceOrientationMask = .all

    @MainActor static func hold(sideways: Bool, in window: UIWindow?) {
        allowed = sideways ? .landscape : .all
        window?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        if sideways { window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: .landscape)) { _ in } }
    }

    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        Self.allowed
    }
}
#endif
