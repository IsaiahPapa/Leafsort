import AppKit
import WebKit
import QuickLookThumbnailing
import PDFKit
import Darwin
import AVFoundation

struct Stamp: Equatable {
    let folder: Bool
    let device: dev_t
    let inode: ino_t
    let bytes: off_t
    let seconds: Int
    let nanos: Int

    init?(_ url: URL) {
        var info = stat()
        guard url.withUnsafeFileSystemRepresentation({ lstat($0!, &info) }) == 0,
              [mode_t(S_IFREG),mode_t(S_IFDIR)].contains(info.st_mode & mode_t(S_IFMT)) else { return nil }
        folder = (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFDIR)
        device = info.st_dev
        inode = info.st_ino
        bytes = info.st_size
        seconds = Int(info.st_mtimespec.tv_sec)
        nanos = Int(info.st_mtimespec.tv_nsec)
    }
}

struct Entry {
    let id: String
    let url: URL
    let relative: String
    let stamp: Stamp
    var unchanged: Bool {
        url.resolvingSymlinksInPath().path == url.path && Stamp(url) == stamp
    }
    var sameFolder: Bool {
        guard stamp.folder, url.resolvingSymlinksInPath().path == url.path, let new = Stamp(url) else { return false }
        return new.folder && new.device == stamp.device && new.inode == stamp.inode
    }
    var row: [String: Any] {
        ["id":id, "name":url.lastPathComponent, "path":relative, "folder":stamp.folder, "size":stamp.bytes, "time":stamp.seconds * 1000]
    }
}

func scan(_ folder: URL, deep: Bool, base: URL? = nil) throws -> [Entry] {
    let root = folder.resolvingSymlinksInPath().standardizedFileURL
    let device = Stamp(root)?.device
    var options: FileManager.DirectoryEnumerationOptions = [.skipsHiddenFiles, .skipsPackageDescendants]
    if !deep { options.insert(.skipsSubdirectoryDescendants) }
    var problem: Error?
    guard let walk = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey],
             options: options, errorHandler: { _, err in problem = err; return false }) else {
        throw CocoaError(.fileReadNoPermission)
    }
    var found: [Entry] = []
    for case let file as URL in walk {
        guard let stamp = Stamp(file) else { continue }
        if stamp.folder {
            if deep { continue }
            walk.skipDescendants()
            let flags = try file.resourceValues(forKeys:[.isPackageKey,.isVolumeKey])
            if flags.isPackage == true || flags.isVolume == true || stamp.device != device { continue }
        }
        let path = file.pathComponents.dropFirst((base ?? root).pathComponents.count).joined(separator:"/")
        found.append(Entry(id: UUID().uuidString, url: file, relative: path, stamp: stamp))
    }
    if let error = problem { throw error }
    return found.sorted {
        if $0.stamp.folder != $1.stamp.folder { return $0.stamp.folder }
        return $0.relative.localizedStandardCompare($1.relative) == .orderedAscending
    }
}

func png(_ cg: CGImage) -> String? {
    NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:])?.base64EncodedString()
}

func pdfImage(_ url: URL, number: Int) -> (String, Int)? {
    guard let doc = PDFDocument(url: url), !doc.isLocked, number >= 0, number < doc.pageCount,
          let page = doc.page(at: number) else { return nil }
    let bounds = page.bounds(for: .cropBox)
    guard bounds.width > 0, bounds.height > 0 else { return nil }
    let scale = 1900 / max(bounds.width, bounds.height)
    let image = page.thumbnail(of: NSSize(width: bounds.width*scale, height: bounds.height*scale), for: .cropBox)
    guard let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil),
          let encoded = png(cg) else { return nil }
    return (encoded, doc.pageCount)
}

final class Host: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var entries: [String: Entry] = [:]
    var request: QLThumbnailGenerator.Request?
    var latest = 0
    var busy = false
    var sourceRoot: URL?
    var player: AVAudioPlayer?
    var clock: Timer?
    var wasPlaying = false
    var playerID: String?
    var previewID: String?

    func applicationDidFinishLaunching(_ note: Notification) {
        let bar = NSMenu()
        let item = NSMenuItem()
        bar.addItem(item)
        let menu = NSMenu()
        item.submenu = menu
        menu.addItem(withTitle: "About Leafsort", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Hide Leafsort", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        menu.addItem(withTitle: "Quit Leafsort", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let win = NSMenuItem()
        bar.addItem(win)
        let wmenu = NSMenu(title: "Window")
        win.submenu = wmenu
        wmenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        wmenu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "leafsort")
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1060, height: 740),
            styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
        window.title = "Leafsort Flow"
        window.contentMinSize = NSSize(width: 760, height: 550)
        window.isReleasedWhenClosed = false
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        NSApp.activate(ignoringOtherApps: true)
        guard let url = Bundle.main.url(forResource: "Leafsort", withExtension: "html"),
              let html = try? String(contentsOf: url, encoding: .utf8) else { fatalError("Missing Leafsort.html") }
        web.loadHTMLString(html, baseURL: nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        busy ? .terminateCancel : .terminateNow
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.request.url?.absoluteString == "about:blank" ? .allow : .cancel)
    }
    func emit(_ values: [String:Any]) {
        web.callAsyncJavaScript("window.receive(payload)", arguments: ["payload": values],
                                in: nil, in: .page, completionHandler: nil)
    }
    func choose(_ deep: Bool) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false
        panel.prompt = "Review folder"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        stopPlayback()
        busy = true
        emit(["action":"busy","value":true])
        DispatchQueue.global(qos: .userInitiated).async {
            let result = Result { try scan(url, deep: deep) }
            DispatchQueue.main.async {
                self.busy = false
                switch result {
                case .success(let files):
                    self.sourceRoot = url.resolvingSymlinksInPath().standardizedFileURL
                    self.entries = Dictionary(uniqueKeysWithValues: files.map { ($0.id, $0) })
                    self.emit(["action":"folder", "name":url.lastPathComponent, "files":files.map { $0.row }])
                case .failure(let error):
                    self.emit(["action":"error", "reason":error.localizedDescription])
                }
            }
        }
    }
    func listFolder(_ entry: Entry, ticket: Int, enter: Bool) {
        guard let root = sourceRoot else { return }
        if enter { busy = true }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                guard entry.sameFolder else { throw CocoaError(.fileReadNoSuchFile) }
                let files = try scan(entry.url, deep:false, base:root)
                let all = try FileManager.default.contentsOfDirectory(atPath:entry.url.path).count
                DispatchQueue.main.async {
                    if enter { self.busy = false }
                    guard self.latest == ticket, self.previewID == entry.id else { return }
                    if enter {
                        for f in files { self.entries[f.id] = f }
                        self.emit(["action":"children","ticket":ticket,"files":files.map { $0.row }])
                    } else {
                        self.emit(["action":"directory","ticket":ticket,"count":all,"visible":files.count,
                                   "files":files.prefix(5).map { $0.row }])
                    }
                }
            } catch {
                DispatchQueue.main.async {
                    if enter { self.busy = false }
                    guard self.latest == ticket else { return }
                    self.emit(["action":enter ? "error" : "folderError","ticket":ticket,"reason":error.localizedDescription])
                }
            }
        }
    }

    func stopPlayback() {
        clock?.invalidate()
        clock = nil
        wasPlaying = false
        player?.stop()
        player = nil
        playerID = nil
    }
    func sendAudioState(_ ticket:Int) {
        guard let audio = player, ticket == latest else { return }
        wasPlaying = audio.isPlaying
        emit(["action":"audioState","ticket":ticket,"playing":audio.isPlaying,"time":audio.currentTime])
    }
    func prepareAudio(_ entry:Entry,ticket:Int) {
        DispatchQueue.global(qos:.userInitiated).async {
            do {
                let audio = try AVAudioPlayer(contentsOf:entry.url)
                guard audio.duration.isFinite, audio.duration > 0, audio.prepareToPlay() else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                DispatchQueue.main.async {
                    guard self.latest == ticket, self.previewID == entry.id else { return }
                    self.player = audio
                    self.playerID = entry.id
                    self.emit(["action":"audioReady","ticket":ticket,"duration":audio.duration])
                    self.clock = Timer.scheduledTimer(withTimeInterval:0.12,repeats:true) { [weak self] _ in
                        guard let host = self, host.wasPlaying || host.player?.isPlaying == true else { return }
                        host.sendAudioState(ticket)
                    }
                    if audio.duration <= 300 { self.audioPeaks(entry,ticket:ticket) }
                }
            } catch {
                DispatchQueue.main.async {
                    guard ticket == self.latest else { return }
                    // Unusual WAV variants get a second decoder in the web view.
                    if entry.stamp.bytes <= 32*1024*1024, let bytes = try? Data(contentsOf:entry.url) {
                        self.emit(["action":"blob","ticket":ticket,"data":bytes.base64EncodedString()])
                    } else {
                        self.emit(["action":"audioError","ticket":ticket,"reason":error.localizedDescription])
                    }
                }
            }
        }
    }
    func audioPeaks(_ entry:Entry,ticket:Int) {
        DispatchQueue.global(qos:.utility).async {
            guard let file = try? AVAudioFile(forReading:entry.url), file.length > 0,
                  let buf = AVAudioPCMBuffer(pcmFormat:file.processingFormat, frameCapacity:8192) else { return }
            var levels = [Float](repeating:0,count:175)
            let length = file.length
            var offset:Int64 = 0
            while offset < length {
                if offset % 262144 == 0 && DispatchQueue.main.sync(execute:{self.latest != ticket}) { return }
                do { try file.read(into:buf,frameCount:8192) } catch { return }
                guard buf.frameLength > 0, let channel = buf.floatChannelData?[0] else { break }
                for i in 0..<Int(buf.frameLength) {
                    let k = min(174,Int(Double(offset + Int64(i)) / Double(length) * 175))
                    let a = abs(channel[i])
                    if a.isFinite && a > levels[k] { levels[k] = a }
                }
                offset += Int64(buf.frameLength)
            }
            let peaks = levels.map { Double($0.squareRoot()) }
            DispatchQueue.main.async {
                if ticket == self.latest { self.emit(["action":"peaks","ticket":ticket,"levels":peaks]) }
            }
        }
    }

    func thumbnail(_ entry: Entry, ticket: Int) {
        guard latest == ticket else { return }
        let req = QLThumbnailGenerator.Request(fileAt: entry.url, size: CGSize(width: 1600, height: 1400),
                                               scale: 1, representationTypes: [.thumbnail])
        request = req
        QLThumbnailGenerator.shared.generateBestRepresentation(for: req) { thumb, _ in
            let encoded = thumb.flatMap { png($0.cgImage) }
            DispatchQueue.main.async {
                guard ticket == self.latest else { return }
                if let data = encoded {
                    self.emit(["action":"image","ticket":ticket,"data":data])
                } else { self.emit(["action":"missing","ticket":ticket]) }
            }
        }
    }
    func preview(_ entry: Entry, ticket: Int, page: Int) {
        let ext = entry.url.pathExtension.lowercased()
        if entry.stamp.folder { listFolder(entry, ticket:ticket, enter:false); return }
        if ["wav","wave","aif","aiff","mp3","m4a","caf"].contains(ext) {
            prepareAudio(entry,ticket:ticket)
            return
        }
        let textTypes: Set<String> = ["md","txt","log","json","xml","yaml","yml","csv","py","js","html","css","swift","c","cpp","h","ts","rs","gcode","mtl","ini","sh","toml","tsx","jsx","scss","less","ino","ppd","srt","vtt","php","sql","scad","lua","lock","patch","ndjson","tex","tsv","gltf","webmanifest","ics"]
        if textTypes.contains(ext) {
            DispatchQueue.global(qos:.userInitiated).async {
                if let file = try? FileHandle(forReadingFrom: entry.url) {
                    defer { try? file.close() }
                    if let data = try? file.read(upToCount: 160000), !data.contains(0) {
                        let text = String(decoding: data, as: UTF8.self)
                        DispatchQueue.main.async {
                            if ticket == self.latest {
                                self.emit(["action":"text", "ticket":ticket, "data":text])
                            }
                        }
                        return
                    }
                }
                DispatchQueue.main.async { self.thumbnail(entry,ticket:ticket) }
            }
            return
        }
        // Send only the directory end of a ZIP. Never unpack its members.
        if ext == "zip" {
            DispatchQueue.global(qos:.userInitiated).async {
                if let file = try? FileHandle(forReadingFrom: entry.url) {
                    defer { try? file.close() }
                    do {
                        let end = try file.seekToEnd()
                        let limit: UInt64 = 4194304
                        try file.seek(toOffset: end > limit ? end - limit : 0)
                        if let data = try file.read(upToCount: Int(limit)) {
                            let encoded = data.base64EncodedString()
                            DispatchQueue.main.async {
                                if ticket == self.latest {
                                    self.emit(["action":"archive","data":encoded,"ticket":ticket])
                                }
                            }
                            return
                        }
                    } catch { /* Try the system thumbnail below. */ }
                }
                DispatchQueue.main.async { self.thumbnail(entry,ticket:ticket) }
            }
            return
        }
        // Use local typed blobs for vector artwork, animation, media and fonts.
        // Large files go to Quick Look so memory use stays bounded.
        let direct: Set<String> = ["svg","png","gif","webp","avif","bmp","ico","jpg","jpeg","wav","mp3","m4a","opus","ogg","mp4","mov","webm","mpeg","ttf","otf","woff","woff2"]
        let raw = direct.contains(ext) && entry.stamp.bytes <= 32*1024*1024
        guard raw || ext == "pdf" || (["obj","stl","step","stp"].contains(ext) && entry.stamp.bytes <= 64*1024*1024) else {
            thumbnail(entry,ticket:ticket)
            return
        }
        DispatchQueue.global(qos:.userInitiated).async {
            var response: [String:Any]?
            if ext == "pdf" {
                if let (pngString,count) = pdfImage(entry.url,number:page) {
                    response = ["action":"image","data":pngString,"pages":count,"ticket":ticket]
                }
            } else if let bytes = try? Data(contentsOf:entry.url) {
                response = ["action": (raw ? "blob" : "mesh"),"data":bytes.base64EncodedString(),"ticket":ticket]
            }
            let output = response
            DispatchQueue.main.async {
                guard ticket == self.latest else { return }
                if let output = output { self.emit(output) }
                else { self.thumbnail(entry,ticket:ticket) }
            }
        }
    }
    func trash(_ ids: [String]) {
        var seen = Set<String>()
        let selected = ids.filter { seen.insert($0).inserted }.compactMap { entries[$0] }
        let folders = Set(selected.filter { $0.stamp.folder }.map { $0.url.path })
        let batch = selected.filter { item in
            var cursor = item.url.deletingLastPathComponent()
            while cursor.pathComponents.count > 1 {
                if folders.contains(cursor.path) { return false }
                cursor = cursor.deletingLastPathComponent()
            }
            return true
        }
        let folderNames = batch.filter { $0.stamp.folder }.map { $0.relative }
        let count = folderNames.count
        let alert = NSAlert()
        alert.messageText = "Move \(batch.count) selected items to Trash?"
        alert.informativeText = "Changed files will be skipped. You can restore moved files in Finder."
        if count > 0 {
            alert.alertStyle = .warning
            let others = batch.count - count
            let label = count == 1 ? "1 entire folder" : "\(count) entire folders"
            let rest = others == 0 ? "" : (others == 1 ? " and 1 other item" : " and \(others) other items")
            alert.messageText = "Move \(label)\(rest) to Trash?"
            alert.informativeText = "This includes ALL contents, even hidden files, subfolders, and files marked Keep.\n\n" + folderNames.prefix(5).joined(separator:"\n") + (count > 5 ? "\n…and \(count-5) more folders" : "")
        }
        alert.addButton(withTitle:"Cancel")
        alert.addButton(withTitle:count > 0 ? (count == 1 ? "Trash Entire Folder" : "Trash Entire Folders") : "Move to Trash")
        guard !batch.isEmpty, alert.runModal() == .alertSecondButtonReturn else {
            emit(["action":"busy","value":false])
            return
        }
        busy = true
        DispatchQueue.global(qos:.userInitiated).async {
            var moved: [String] = [], failed: [String] = []
            for entry in batch {
                guard entry.unchanged else { failed.append(entry.relative + " (changed or missing)"); continue }
                do {
                    try FileManager.default.trashItem(at: entry.url, resultingItemURL:nil)
                    moved.append(entry.id)
                } catch { failed.append(entry.relative + " — " + error.localizedDescription) }
            }
            let idsDone = moved, errors = failed
            DispatchQueue.main.async {
                self.busy = false
                let movedEntries = idsDone.compactMap { self.entries[$0] }
                let removedPaths = Set(movedEntries.filter { $0.stamp.folder }.map { $0.url.path })
                let touched = Set(movedEntries.map { $0.url.deletingLastPathComponent().path })
                for id in idsDone { self.entries.removeValue(forKey:id) }
                for (id,item) in Array(self.entries) {
                    if removedPaths.contains(where:{ item.url.path.hasPrefix($0 + "/") }) {
                        self.entries.removeValue(forKey:id)
                    } else if touched.contains(item.url.path), item.sameFolder, let fresh = Stamp(item.url) {
                        self.entries[id] = Entry(id:id,url:item.url,relative:item.relative,stamp:fresh)
                    }
                }
                self.emit(["action":"done","ids":idsDone,"failed":errors])
            }
        }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard !busy, message.frameInfo.isMainFrame, let data = message.body as? [String:Any],
              let action = data["action"] as? String else { return }
        if action == "stop" {
            latest = max(latest, data["ticket"] as? Int ?? latest)
            previewID = nil
            stopPlayback()
            return
        }
        if action == "choose" { choose(data["deep"] as? Bool ?? false); return }
        if action == "trash", let ids = data["ids"] as? [String] { trash(ids); return }
        guard let id = data["id"] as? String, let entry = entries[id] else { return }
        if action == "reveal" { NSWorkspace.shared.activateFileViewerSelecting([entry.url]); return }
        guard let ticket = data["ticket"] as? Int, ticket >= latest else { return }
        if action == "audioControl" {
            guard ticket == latest, playerID == id, let audio = player else { return }
            switch data["op"] as? String {
            case "play":
                if audio.currentTime >= audio.duration { audio.currentTime = 0 }
                if !audio.play() { emit(["action":"audioError","ticket":ticket,"reason":"Playback failed. Check your audio output."]) }
            case "pause": audio.pause()
            case "seek": if let t = data["time"] as? Double { audio.currentTime = max(0,min(t,audio.duration)) }
            default: break
            }
            sendAudioState(ticket)
            return
        }
        if action == "enter" {
            guard entry.stamp.folder, ticket == latest, previewID == id, entry.sameFolder else {
                emit(["action":"error","reason":"Folder changed. Reopen the parent to refresh."]); return
            }
            listFolder(entry,ticket:ticket,enter:true)
            return
        }
        if action == "preview" { stopPlayback(); previewID = id }
        latest = ticket
        if let req = request { QLThumbnailGenerator.shared.cancel(req); request = nil }
        guard entry.unchanged else { emit(["action":"missing","ticket":ticket]); return }
        if action == "preview" { preview(entry,ticket:ticket,page:data["page"] as? Int ?? 0) }
        else if action == "thumbnail" { thumbnail(entry,ticket:ticket) }
    }
}

if CommandLine.arguments.contains("--check-player") {
    let sample = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        .appendingPathComponent("Samples/Practice folder/Deeper/Chime 24-bit.wav")
    do {
        let player = try AVAudioPlayer(contentsOf: sample)
        guard player.duration > 0, player.prepareToPlay() else { throw CocoaError(.fileReadCorruptFile) }
        print("PASS Native player prepared the 24-bit WAV sample.")
    } catch {
        print("The native player could not prepare the WAV sample. Check the audio output. " + error.localizedDescription)
    }
    exit(0)
}

// Command-line check for macOS builders. No write access or Trash calls.
if CommandLine.arguments.contains("--test-samples") {
    let samples = URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appendingPathComponent("Samples")
    let testEntries = try scan(samples, deep: true)
    precondition(testEntries.count == 5 && testEntries.allSatisfy { $0.unchanged })
    let top = try scan(samples, deep: false)
    precondition(top.count == 4 && top.first?.stamp.folder == true)
    let sound = samples.appendingPathComponent("Practice folder/Deeper/Chime 24-bit.wav")
    let wave = try AVAudioFile(forReading:sound)
    precondition(wave.length == 44100)
    let pdf = samples.appendingPathComponent("Pyramid drawing.pdf")
    precondition(pdfImage(pdf, number: 0)?.1 == 2)
    precondition(pdfImage(pdf, number: 1)?.1 == 2)
    print("PASS nested folder scan, WAV and PDFKit")
    exit(0)
}

let app = NSApplication.shared
let host = Host()
app.setActivationPolicy(.regular)
app.delegate = host
app.run()
