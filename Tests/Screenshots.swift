// Run from the repository root with "swift Tests/Screenshots.swift".
// Only the bundled demo runs. No filesystem bridge or user-selected files.
import AppKit
import WebKit

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let output = root.appendingPathComponent("docs/screenshots", isDirectory: true)
let html = try String(contentsOf: root.appendingPathComponent("Leafsort.html"), encoding: .utf8)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

@MainActor final class Capture: NSObject, WKNavigationDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1060, height: 720),
                          styleMask: [.titled], backing: .buffered, defer: false)
    let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1060, height: 720))
    var started = false
    func begin() {
        web.navigationDelegate = self
        window.contentView = web
        window.appearance = NSAppearance(named: .aqua)
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        web.loadHTMLString(html, baseURL: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 40) { fatalError("Timed out waiting for demo") }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard !started else { return }
        started = true
        // Skip the WebGL model on runners without GPU support.
        advance("document.querySelector('#content img')?.naturalWidth > 0", name: "image")
    }
    func advance(_ condition: String, name: String) {
        web.evaluateJavaScript("document.getElementById('keep').click()") { _, error in
            if let problem = error { fatalError(problem.localizedDescription) }
            self.waitForPreview(condition, name: name)
        }
    }
    func waitForPreview(_ test: String, name: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
            self.web.evaluateJavaScript(test) { value, error in
                if let problem = error { fatalError(problem.localizedDescription) }
                guard (value as? Bool) == true else {
                    return self.waitForPreview(test, name: name)
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { self.save(name) }
            }
        }
    }
    func save(_ name: String) {
        let settings = WKSnapshotConfiguration()
        settings.snapshotWidth = 1590
        web.takeSnapshot(with: settings) { image, error in
            guard let data = image?.tiffRepresentation,
                  let rep = NSBitmapImageRep(data: data),
                  let bytes = rep.representation(using: .png, properties: [:]) else {
                fatalError(error?.localizedDescription ?? "Snapshot unavailable")
            }
            do { try bytes.write(to: output.appendingPathComponent(name + ".png"), options: .atomic) }
            catch { fatalError(error.localizedDescription) }
            print("Captured \(name) (\(rep.pixelsWide) × \(rep.pixelsHigh))")
            if name == "image" {
                self.advance("!!document.querySelector('#content canvas:not([hidden])')", name: "audio")
            } else {
                exit(0)
            }
        }
    }
}
MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    let capture = Capture()
    capture.begin()
    withExtendedLifetime(capture) { app.run() }
}
