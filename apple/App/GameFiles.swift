import Foundation
import UniformTypeIdentifiers
import WebKit

/// Hands the page its files out of the app, parts of files too: music starts from the middle.
final class GameFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "bombay"
    static let start = URL(string: "bombay://game/index.html")!

    private let root = Bundle.main.resourceURL!.appending(path: "www", directoryHint: .isDirectory).standardizedFileURL

    private static let types = [
        "html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json", "webmanifest": "application/manifest+json",
        "webp": "image/webp", "png": "image/png", "jpg": "image/jpeg", "svg": "image/svg+xml", "woff2": "font/woff2",
        "m4a": "audio/mp4", "mp3": "audio/mpeg", "glb": "model/gltf-binary", "wasm": "application/wasm",
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let file = path(for: url), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didReceive(HTTPURLResponse(url: task.request.url ?? Self.start, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            task.didFinish()
            return
        }
        var headers = [
            "Content-Type": Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream",
            "Access-Control-Allow-Origin": "bombay://game",
            "Accept-Ranges": "bytes",
            "Cache-Control": "no-store",
            // Nothing from outside the app, ever.
            "Content-Security-Policy": "default-src bombay: data: blob: 'unsafe-inline' 'wasm-unsafe-eval'",
        ]
        var body = data
        var status = 200
        if let asked = task.request.value(forHTTPHeaderField: "Range"), let part = Self.range(asked, of: data.count) {
            body = data.subdata(in: part)
            status = 206
            headers["Content-Range"] = "bytes \(part.lowerBound)-\(part.upperBound - 1)/\(data.count)"
        }
        headers["Content-Length"] = String(body.count)
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(body)
        task.didFinish()
    }

    /// Every answer is whole before `start` returns, so there is never one to stop.
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    /// The file a page's address stands for, never one outside the game's own folder.
    private func path(for url: URL) -> URL? {
        let file = root.appending(path: url.path(percentEncoded: false)).standardizedFileURL
        return file.path.hasPrefix(root.path) ? file : nil
    }

    /// "bytes=100-", "bytes=100-199" and "bytes=-100".
    static func range(_ header: String, of size: Int) -> Range<Int>? {
        guard header.hasPrefix("bytes="), size > 0 else { return nil }
        let ends = header.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard ends.count == 2 else { return nil }
        if ends[0].isEmpty {
            guard let last = Int(ends[1]), last > 0 else { return nil }
            return max(0, size - last)..<size
        }
        guard let from = Int(ends[0]), from >= 0, from < size else { return nil }
        let to = Int(ends[1]) ?? size - 1
        return to >= from ? from..<min(to, size - 1) + 1 : nil
    }
}
