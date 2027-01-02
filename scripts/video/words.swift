// Says when each word in a recording is spoken. It listens on this computer, and nothing is sent anywhere.
import AVFoundation
import Speech
for path in CommandLine.arguments.dropFirst() {
  let listener = SpeechTranscriber(locale: Locale(identifier: "en_IN"), transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange])
  let analyzer = SpeechAnalyzer(modules: [listener])
  async let heard = listener.results.reduce(into: [[String: Any]]()) { all, r in
    for run in r.text.runs { if let t = run.audioTimeRange { all.append(["word": String(r.text[run.range].characters), "from": t.start.seconds, "to": t.end.seconds]) } }
  }
  let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
  if let last = try await analyzer.analyzeSequence(from: file) { try await analyzer.finalizeAndFinish(through: last) }
  print(String(data: try JSONSerialization.data(withJSONObject: ["file": path, "words": try await heard], options: [.sortedKeys]), encoding: .utf8)!)
}
