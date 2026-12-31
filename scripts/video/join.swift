// Joins films into one, 1920 by 1080 dots. They may come from anywhere: a phone held upright, another
// phone, or movie.swift. Whatever a film does not fill has the colour of the site.
import AVFoundation
import CoreGraphics

let paths = CommandLine.arguments[2...].map { URL(fileURLWithPath: $0) }
let out = URL(fileURLWithPath: CommandLine.arguments[1])
let size = CGSize(width: 1920, height: 1080)
try? FileManager.default.removeItem(at: out)

let all = AVMutableComposition()
let video = all.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
let audio = all.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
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
  if let heard = try await film.loadTracks(withMediaType: .audio).first {
    let length = try await heard.load(.timeRange)
    try audio.insertTimeRange(CMTimeRange(start: length.start, duration: min(length.duration, whole.duration)), of: heard, at: at)
  }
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
print(Int(at.seconds.rounded()))
