import SwiftUI

/// One screen with the game on it, on a Mac, an iPhone or an iPad.
@main
struct BombayRemainsApp: App {
    @State private var game = Game()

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
