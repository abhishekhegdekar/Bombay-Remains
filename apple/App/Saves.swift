import Foundation

/// The game's saves: a few texts by name, in one file that is swapped whole, so a crash never leaves half a save.
@MainActor
final class Saves {
    private(set) var all: [String: String]
    private let file: URL
    private let writer = DispatchQueue(label: "saves", qos: .utility)

    init() {
        var name = "Bombay Remains"
        #if DEBUG
        // A script plays a new game each time, and never the person's own.
        if ProcessInfo.processInfo.environment["BOMBAY_TEST"] != nil {
            name = "Bombay Remains test"
            try? FileManager.default.removeItem(at: .applicationSupportDirectory.appending(path: name, directoryHint: .isDirectory))
        }
        #endif
        let folder = URL.applicationSupportDirectory.appending(path: name, directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        file = folder.appending(path: "saves.json")
        all = (try? JSONDecoder().decode([String: String].self, from: Data(contentsOf: file))) ?? [:]
    }

    func put(_ key: String, _ value: String?) {
        all[key] = value
        let (now, file) = (all, file)
        writer.async {
            guard let data = try? JSONEncoder().encode(now) else { return }
            try? data.write(to: file, options: .atomic)
        }
    }

    /// Waits for the last save to be on the disk, before the app goes.
    func finish() {
        writer.sync {}
    }
}
