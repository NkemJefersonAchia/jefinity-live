// Jefinity Speech: live, on-device speech recognition for macOS 26 and later.
// The app sends 16 kHz mono 16-bit audio over a local connection; words come back
// as they are spoken. Recognition runs on this Mac: audio is never sent anywhere.
//
// In:  [1 byte type][4 bytes length, little-endian][payload]
//      B = begin sentence (UInt32 id)   A = audio   E = end sentence   X = drop all
// Out: one JSON object per line
import AppKit
import AVFoundation
import Network
import Speech

let args = CommandLine.arguments
func arg(_ name: String) -> String? { args.firstIndex(of: name).flatMap { $0 + 1 < args.count ? args[$0 + 1] : nil } }
let port = UInt16(arg("--port") ?? "") ?? 0
let token = arg("--token") ?? ""
let hints = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "Samuel", "Kings",
  "Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalm", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon",
  "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah",
  "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts",
  "Romans", "First Corinthians", "Second Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians",
  "First Thessalonians", "Second Thessalonians", "First Timothy", "Second Timothy", "Titus", "Philemon", "Hebrews",
  "James", "First Peter", "Second Peter", "First John", "Jude", "Revelation", "chapter", "verse",
  "Goliath", "Nebuchadnezzar", "Zacchaeus", "Lazarus", "Nicodemus", "Bethlehem", "Galilee", "Pharaoh", "Elijah", "Elisha"]
let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!
let link = NWConnection(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: max(port, 1))!, using: .tcp)

func send(_ o: [String: Any]) {
  guard var d = try? JSONSerialization.data(withJSONObject: o) else { return }
  d.append(10); link.send(content: d, completion: .contentProcessed { _ in })
}

@available(macOS 26.0, *)
final class Sentence {
  let feed: AsyncStream<AnalyzerInput>.Continuation
  let work: Task<Void, Never>
  init(id: UInt32, locale: Locale) {
    let (audio, feed) = AsyncStream<AnalyzerInput>.makeStream()
    self.feed = feed
    work = Task {
      let words = DictationTranscriber(locale: locale, contentHints: [.farField], transcriptionOptions: [],
        reportingOptions: [.volatileResults, .frequentFinalization], attributeOptions: [])
      let analyzer = SpeechAnalyzer(modules: [words], options: .init(priority: .high, modelRetention: .processLifetime))
      let reader = Task { () -> String in
        var kept = "", all = ""
        for try await r in words.results {
          let t = String(r.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
          all = [kept, t].filter { !$0.isEmpty }.joined(separator: " ")
          if r.isFinal { kept = all }
          if !Task.isCancelled { send(["event": "text", "id": id, "text": all, "final": false]) }
        }
        return all
      }
      do {
        let context = AnalysisContext(); context.contextualStrings[.general] = hints
        try await analyzer.setContext(context)
        try await analyzer.start(inputSequence: audio)
        try await analyzer.finalizeAndFinishThroughEndOfInput()
        let text = try await reader.value
        if !Task.isCancelled { send(["event": "text", "id": id, "text": text, "final": true]) }
      } catch {
        reader.cancel(); await analyzer.cancelAndFinishNow()
        if !Task.isCancelled { send(["event": "error", "id": id, "message": "\(error)"]) }
      }
    }
  }
  func add(_ data: Data) {
    let frames = AVAudioFrameCount(data.count / 2)
    guard frames > 0, let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { return }
    b.frameLength = frames
    data.withUnsafeBytes { _ = memcpy(b.int16ChannelData![0], $0.baseAddress!, Int(frames) * 2) }
    feed.yield(AnalyzerInput(buffer: b))
  }
}

@available(macOS 26.0, *)
final class Engine {
  var current: Sentence?, open: [Sentence] = [], locale = Locale(identifier: "en_US")
  func start() {
    link.stateUpdateHandler = { s in
      switch s {
      case .ready: send(["event": "hello", "token": token]); self.check(); self.next()
      case .failed, .cancelled: exit(0)
      default: break
      }
    }
    link.start(queue: .main)
  }
  // Only speech models already on this Mac are used; nothing is downloaded here.
  func check() {
    Task { @MainActor in
      let have = await DictationTranscriber.installedLocales.map { $0.identifier(.bcp47) }
      let wanted = (arg("--locales") ?? "en-US").split(separator: ",").map(String.init) + ["en-US"]
      let pick = wanted.first { have.contains($0) } ?? have.first { $0.hasPrefix("en") }
      if let pick = pick { self.locale = Locale(identifier: pick) }
      send(["event": "status", "ready": pick != nil, "locale": pick ?? ""])
    }
  }
  func next() {
    link.receive(minimumIncompleteLength: 5, maximumLength: 5) { d, _, _, e in
      guard let d = d, d.count == 5, e == nil else { exit(0) }
      let b = [UInt8](d), n = Int(b[1]) | Int(b[2]) << 8 | Int(b[3]) << 16 | Int(b[4]) << 24
      if n == 0 { self.handle(b[0], Data()); self.next(); return }
      guard n < 4_000_000 else { exit(1) }
      link.receive(minimumIncompleteLength: n, maximumLength: n) { p, _, _, e in
        guard let p = p, p.count == n, e == nil else { exit(0) }
        self.handle(b[0], p); self.next()
      }
    }
  }
  func handle(_ type: UInt8, _ data: Data) {
    switch type {
    case 66:                                             // B
      guard data.count == 4 else { return }
      current?.feed.finish()
      let s = Sentence(id: data.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) }, locale: locale)
      current = s; open.append(s); if open.count > 4 { open.removeFirst() }
    case 65: current?.add(data)                          // A
    case 69: current?.feed.finish(); current = nil       // E
    case 88:                                             // X
      for s in open { s.work.cancel(); s.feed.finish() }
      open = []; current = nil
    default: break
    }
  }
}

guard port > 0 else { print("Started by Jefinity; not meant to be opened directly."); exit(2) }
guard #available(macOS 26.0, *) else { exit(3) }
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let engine = Engine()
engine.start()
app.run()
