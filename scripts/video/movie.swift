// Makes a film out of pictures and voices. It reads a list of them from a JSON file, and writes an MP4
// with 30 pictures a second. The website cannot do this, and a Mac brings everything that is needed.
import AVFoundation
import CoreGraphics
import ImageIO

struct Item: Decodable { let at: Double; let file: String }
struct Reel: Decodable { let pictures: [Item]; let sounds: [Item]; let seconds: Double }

let reel = try JSONDecoder().decode(Reel.self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
let out = URL(fileURLWithPath: CommandLine.arguments[2])
let (width, height, rate, hertz) = (1920, 1080, 30, 48_000.0)
try? FileManager.default.removeItem(at: out)

// Every voice goes into one long track.
let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: hertz, channels: 1, interleaved: false)!
var track = [Float](repeating: 0, count: Int(reel.seconds * hertz) + 1)
for sound in reel.sounds {
  let file = try AVAudioFile(forReading: URL(fileURLWithPath: sound.file))
  let source = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length))!
  try file.read(into: source)
  let converter = AVAudioConverter(from: file.processingFormat, to: format)!
  let room = AVAudioFrameCount(Double(file.length) * hertz / file.processingFormat.sampleRate) + 4096
  let ready = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: room)!
  var given = false
  converter.convert(to: ready, error: nil) { _, status in
    status.pointee = given ? .endOfStream : .haveData
    given = true
    return source
  }
  let voice = UnsafeBufferPointer(start: ready.floatChannelData![0], count: Int(ready.frameLength))
  // Somebody who sat further away from the microphone should not be quieter.
  let loud = voice.map { $0 * $0 }.filter { $0 > 0.0001 }
  let gain = loud.isEmpty ? 1 : min(6, 0.11 / (loud.reduce(0, +) / Float(loud.count)).squareRoot())
  let start = Int(sound.at * hertz)
  for (k, value) in voice.enumerated() where start + k < track.count { track[start + k] += max(-0.98, min(0.98, value * gain)) }
}

let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: 9_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: rate * 2,
  ],
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
    AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
])
let audio = AVAssetWriterInput(mediaType: .audio, outputSettings: [
  AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: hertz, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 128_000,
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
])
writer.add(video)
writer.add(audio)
writer.startWriting()
writer.startSession(atSourceTime: .zero)

let space = CGColorSpace(name: CGColorSpace.sRGB)!
func paint(_ path: String) -> CVPixelBuffer {
  var buffer: CVPixelBuffer!
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
  CVPixelBufferLockBaseAddress(buffer, [])
  let board = CGContext(
    data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
    space: space, bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  board.interpolationQuality = .high
  let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil)!
  board.draw(CGImageSourceCreateImageAtIndex(source, 0, nil)!, in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(buffer, [])
  return buffer
}

let frames = Int(reel.seconds * Double(rate))
var (picture, shown, next, given) = (0, -1, 0, 0)
var buffer: CVPixelBuffer!
let group = DispatchGroup()
group.enter()
video.requestMediaDataWhenReady(on: DispatchQueue(label: "video")) {
  while video.isReadyForMoreMediaData {
    if next == frames {
      video.markAsFinished()
      group.leave()
      return
    }
    // The newest picture at this moment stays until there is another one.
    while picture + 1 < reel.pictures.count && reel.pictures[picture + 1].at <= Double(next) / Double(rate) { picture += 1 }
    if picture != shown { autoreleasepool { buffer = paint(reel.pictures[picture].file) } }
    shown = picture
    adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(next), timescale: CMTimeScale(rate)))
    next += 1
  }
}
group.enter()
audio.requestMediaDataWhenReady(on: DispatchQueue(label: "audio")) {
  while audio.isReadyForMoreMediaData {
    let count = min(4096, track.count - given)
    if count <= 0 {
      audio.markAsFinished()
      group.leave()
      return
    }
    var block: CMBlockBuffer!
    let bytes = count * 4
    CMBlockBufferCreateWithMemoryBlock(allocator: nil, memoryBlock: nil, blockLength: bytes, blockAllocator: nil, customBlockSource: nil, offsetToData: 0, dataLength: bytes, flags: 0, blockBufferOut: &block)
    track.withUnsafeBytes { _ = CMBlockBufferReplaceDataBytes(with: $0.baseAddress! + given * 4, blockBuffer: block, offsetIntoDestination: 0, dataLength: bytes) }
    var sample: CMSampleBuffer!
    CMAudioSampleBufferCreateReadyWithPacketDescriptions(allocator: nil, dataBuffer: block, formatDescription: format.formatDescription, sampleCount: count, presentationTimeStamp: CMTime(value: CMTimeValue(given), timescale: CMTimeScale(hertz)), packetDescriptions: nil, sampleBufferOut: &sample)
    audio.append(sample)
    given += count
  }
}
group.wait()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
if writer.status != .completed {
  FileHandle.standardError.write(Data("\(writer.error.map { "\($0)" } ?? "The film could not be written.")\n".utf8))
  exit(1)
}
