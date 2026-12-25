package com.abhishekhegdekar.bombayremains;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Hands the game its own files out of the app, as if they came from a web site. The address is one Google
 * keeps free for this: nothing is ever asked of the internet, and the page still counts as a secure one,
 * which the tilt sensor and controllers need.
 */
final class AssetServer {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/index.html";

    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("json", "application/json");
        TYPES.put("webp", "image/webp");
        TYPES.put("png", "image/png");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("m4a", "audio/mp4");
        TYPES.put("mp3", "audio/mpeg");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("wasm", "application/wasm");
    }

    private final AssetManager assets;

    AssetServer(AssetManager assets) {
        this.assets = assets;
    }

    /** The answer to a request from the page. Anything that is not in the app is "not found": it never goes out. */
    WebResourceResponse answer(WebResourceRequest request) {
        Uri url = request.getUrl();
        String scheme = url.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
        String path = url.getPath();
        if (!HOST.equals(url.getHost()) || path == null || path.contains("..")) return missing();
        if (path.equals("/")) path = "/index.html";
        InputStream in;
        try {
            in = assets.open("www" + path, AssetManager.ACCESS_RANDOM);
        } catch (IOException e) {
            return missing();
        }
        String type = typeOf(path);
        String charset = type.startsWith("text/") || type.equals("application/json") ? "utf-8" : null;
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        String range = header(request, "Range");
        if (range != null) {
            long[] part = part(range, size(in));
            if (part != null) {
                // Android's web view skips to the start of the part by itself, so it gets the whole file.
                headers.put("Content-Range", "bytes " + part[0] + "-" + part[1] + "/" + part[2]);
                return new WebResourceResponse(type, charset, 206, "Partial Content", headers, in);
            }
        }
        return new WebResourceResponse(type, charset, 200, "OK", headers, in);
    }

    private static int size(InputStream in) {
        try {
            return in.available();
        } catch (IOException e) {
            return 0;
        }
    }

    /** First byte, last byte and full size for a header such as "bytes=100-", or null when it makes no sense. */
    static long[] part(String range, long size) {
        if (size <= 0 || !range.startsWith("bytes=") || range.contains(",")) return null;
        String[] ends = range.substring(6).trim().split("-", -1);
        if (ends.length != 2) return null;
        try {
            long from = ends[0].isEmpty() ? size - Long.parseLong(ends[1]) : Long.parseLong(ends[0]);
            long to = ends[0].isEmpty() || ends[1].isEmpty() ? size - 1 : Long.parseLong(ends[1]);
            from = Math.max(0, from);
            to = Math.min(size - 1, to);
            return from > to ? null : new long[] {from, to, size};
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String header(WebResourceRequest request, String name) {
        Map<String, String> all = request.getRequestHeaders();
        if (all == null) return null;
        for (Map.Entry<String, String> h : all.entrySet()) {
            if (name.equalsIgnoreCase(h.getKey())) return h.getValue();
        }
        return null;
    }

    private static String typeOf(String path) {
        String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
        return type != null ? type : "application/octet-stream";
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }
}
