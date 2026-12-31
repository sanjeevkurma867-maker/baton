// Joins films into one, 1920 by 1080 dots. They may come from anywhere: a phone held upright, another
// phone, or movie.swift. Whatever a film does not fill has the colour of the site.
import AVFoundation
import CoreGraphics

let paths = CommandLine.arguments[2...].map { URL(fileURLWithPath: $0) }
let out = URL(fileURLWithPath: CommandLine.arguments[1])
let size = CGSize(width: 1920, height: 1080)
try? FileManager.default.removeItem(at: out)

// All the sound becomes one piece, because some players stop at the end of the first one.
let hertz = 48_000.0
var sound: [Float] = []

/// The sound of a film, about as loud as that of the others. A film without any is silent.
func listen(to film: AVURLAsset, count: Int) async throws -> [Float] {
  var heard = [Float](repeating: 0, count: count)
  guard let track = try await film.loadTracks(withMediaType: .audio).first else { return heard }
  let reader = try AVAssetReader(asset: film)
  let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
    AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: hertz, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 32,
    AVLinearPCMIsFloatKey: true, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false,
  ])
  reader.add(output)
  reader.startReading()
  while let sample = output.copyNextSampleBuffer() {
    guard let data = CMSampleBufferGetDataBuffer(sample) else { continue }
    let first = max(0, Int((CMSampleBufferGetPresentationTimeStamp(sample).seconds * hertz).rounded()))
    let size = min(CMBlockBufferGetDataLength(data) / 4, count - first)
    if size > 0 { heard.withUnsafeMutableBytes { _ = CMBlockBufferCopyDataBytes(data, atOffset: 0, dataLength: size * 4, destination: $0.baseAddress! + first * 4) } }
  }
  let loud = heard.map { $0 * $0 }.filter { $0 > 0.0001 }
  let gain = loud.isEmpty ? 1 : min(6, 0.11 / (loud.reduce(0, +) / Float(loud.count)).squareRoot())
  return heard.map { max(-0.98, min(0.98, $0 * gain)) }
}

func save(_ sound: [Float], to file: URL) throws {
  let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: hertz, channels: 1, interleaved: false)!
  let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(sound.count))!
  buffer.frameLength = buffer.frameCapacity
  sound.withUnsafeBufferPointer { buffer.floatChannelData![0].update(from: $0.baseAddress!, count: sound.count) }
  try AVAudioFile(forWriting: file, settings: format.settings).write(from: buffer)
}

let all = AVMutableComposition()
let video = all.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
var at = CMTime.zero
var steps: [AVMutableVideoCompositionInstruction] = []
for path in paths {
  let film = AVURLAsset(url: path)
  guard let seen = try await film.loadTracks(withMediaType: .video).first else {
    FileHandle.standardError.write(Data("There is no film in \(path.lastPathComponent).\n".utf8))
    exit(1)
  }
  let (whole, natural, turn) = try await seen.load(.timeRange, .naturalSize, .preferredTransform)
  try video.insertTimeRange(whole, of: seen, at: at)
  sound += try await listen(to: film, count: Int(((at + whole.duration).seconds * hertz).rounded()) - sound.count)
  let upright = CGRect(origin: .zero, size: natural).applying(turn)
  let scale = min(size.width / upright.width, size.height / upright.height)
  let place = turn
    .concatenating(CGAffineTransform(translationX: -upright.minX, y: -upright.minY))
    .concatenating(CGAffineTransform(scaleX: scale, y: scale))
    .concatenating(CGAffineTransform(translationX: (size.width - upright.width * scale) / 2, y: (size.height - upright.height * scale) / 2))
  let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: video)
  layer.setTransform(place, at: at)
  let step = AVMutableVideoCompositionInstruction()
  step.timeRange = CMTimeRange(start: at, duration: whole.duration)
  step.layerInstructions = [layer]
  step.backgroundColor = CGColor(srgbRed: 211 / 255, green: 168 / 255, blue: 120 / 255, alpha: 1)
  steps.append(step)
  at = at + whole.duration
}
let voice = out.deletingPathExtension().appendingPathExtension("caf")
try save(sound, to: voice)
let audio = all.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
try audio.insertTimeRange(CMTimeRange(start: .zero, duration: at), of: await AVURLAsset(url: voice).loadTracks(withMediaType: .audio)[0], at: .zero)

let look = AVMutableVideoComposition()
look.renderSize = size
look.frameDuration = CMTime(value: 1, timescale: 30)
look.instructions = steps
look.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
look.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
look.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2

let export = AVAssetExportSession(asset: all, presetName: AVAssetExportPreset1920x1080)!
export.videoComposition = look
export.shouldOptimizeForNetworkUse = true
try await export.export(to: out, as: .mp4)
try FileManager.default.removeItem(at: voice)
print(Int(at.seconds.rounded()))
