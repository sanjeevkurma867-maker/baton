// Safari's engine with nobody looking at it. It reads one command per line, as JSON, and answers the same way.
// Chrome has this built in. Safari does not, but WebKit is part of macOS, and every iPhone runs it.
import AppKit
import WebKit

func say(_ what: [String: Any]) {
  guard let line = try? JSONSerialization.data(withJSONObject: what) else { return }
  FileHandle.standardOutput.write(line + Data([10]))
}

final class Tab: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  let view: WKWebView
  private let window: NSWindow
  private let name: String

  /// `share` is another tab of the same device, so both see the same storage.
  init(_ name: String, size: NSSize, script: String, share: Tab?) {
    self.name = name
    let config = WKWebViewConfiguration()
    config.websiteDataStore = share?.view.configuration.websiteDataStore ?? .nonPersistent()
    config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    view = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: config)
    // Far outside the screen. The page has to believe that somebody is looking, or its timers slow down.
    window = NSWindow(contentRect: NSRect(origin: NSPoint(x: -5000, y: -5000), size: size), styleMask: [.borderless], backing: .buffered, defer: false)
    super.init()
    if view.responds(to: NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")) {
      view.setValue(false, forKey: "windowOcclusionDetectionEnabled")
    }
    config.userContentController.add(self, name: "trouble")
    view.navigationDelegate = self
    window.contentView = view
    window.orderBack(nil)
  }

  func resize(_ size: NSSize) {
    window.setContentSize(size)
    view.setFrameSize(size)
  }
  private func trouble(_ text: String) { say(["tab": name, "trouble": text]) }
  func userContentController(_ from: WKUserContentController, didReceive message: WKScriptMessage) { trouble("\(message.body)") }
  func webView(_ view: WKWebView, didFailProvisionalNavigation to: WKNavigation!, withError e: Error) { trouble("It did not load: \(e.localizedDescription)") }
  func webViewWebContentProcessDidTerminate(_ view: WKWebView) { trouble("The page crashed.") }
}

var tabs: [String: Tab] = [:]

func obey(_ order: [String: Any]) {
  let id = order["id"] as? Int ?? 0
  let name = order["tab"] as? String ?? ""
  let numbers = order["numbers"] as? [Double] ?? []
  func done(_ value: Any? = nil) { say(["id": id, "value": value ?? NSNull()]) }
  func fail(_ why: String) { say(["id": id, "error": why]) }

  if order["do"] as? String == "open" {
    let tab = Tab(name, size: NSSize(width: numbers[0], height: numbers[1]), script: order["code"] as? String ?? "", share: tabs[order["share"] as? String ?? ""])
    tabs[name] = tab
    tab.view.load(URLRequest(url: URL(string: order["url"] as! String)!))
    return done()
  }
  guard let tab = tabs[name] else { return fail("There is no such tab.") }
  switch order["do"] as? String {
  case "run":
    tab.view.callAsyncJavaScript(order["code"] as! String, arguments: [:], in: nil, in: .page) { result in
      switch result {
      case .success(let value): done(value)
      case .failure(let e): fail((e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription)
      }
    }
  case "size":
    tab.resize(NSSize(width: numbers[0], height: numbers[1]))
    done()
  case "picture":
    let part = WKSnapshotConfiguration()
    if numbers.count == 4 { part.rect = NSRect(x: numbers[0], y: numbers[1], width: numbers[2], height: numbers[3]) }
    tab.view.takeSnapshot(with: part) { image, e in
      guard let tiff = image?.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) else {
        return fail(e?.localizedDescription ?? "There is no picture.")
      }
      done(png.base64EncodedString())
    }
  default: fail("What?")
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited) // no icon in the dock, and it never takes the keyboard
var rest = Data()
FileHandle.standardInput.readabilityHandler = { input in
  let more = input.availableData
  if more.isEmpty { exit(0) }
  rest.append(more)
  while let end = rest.firstIndex(of: 10) {
    let line = rest.subdata(in: rest.startIndex..<end)
    rest.removeSubrange(rest.startIndex...end)
    if let order = try? JSONSerialization.jsonObject(with: line) as? [String: Any] { DispatchQueue.main.async { obey(order) } }
  }
}
say(["ready": true])
app.run()
