// Makes one film out of many pictures and one sound: movie film.mp4 sound.wav pictures.txt 60 10
// The last two are how many pictures a second has, and how many million bits. Every line of the list is a picture.
import AVFoundation
import CoreGraphics
import ImageIO

func stop(_ why: String) -> Never {
  FileHandle.standardError.write(Data("\(why)\n".utf8))
  exit(1)
}
let words = CommandLine.arguments
guard words.count == 6, let rate = Int32(words[4]), let megabits = Double(words[5]) else { stop("movie film.mp4 sound.wav pictures.txt 60 10") }
let out = URL(fileURLWithPath: words[1]), files = try String(contentsOfFile: words[3], encoding: .utf8).split(separator: "\n").map(String.init)
func open(_ file: String) -> CGImage {
  guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary) else { stop("There is no picture in \(file)") }
  return image
}
let first = open(files[0]), (width, height) = (first.width, first.height)
try? FileManager.default.removeItem(at: out)

let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.hevc, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: megabits * 1_000_000, AVVideoExpectedSourceFrameRateKey: rate, AVVideoMaxKeyFrameIntervalDurationKey: 2],
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
  kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any],
])
let track = try AVAudioFile(forReading: URL(fileURLWithPath: words[2])), format = track.processingFormat
let audio = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: format.sampleRate, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 320_000])
writer.add(video)
writer.add(audio)
guard writer.startWriting() else { stop("\(String(describing: writer.error))") }
writer.startSession(atSourceTime: .zero)

let space = CGColorSpace(name: CGColorSpace.sRGB)!
func paint(_ file: String) -> CVPixelBuffer {
  var buffer: CVPixelBuffer!
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
  CVPixelBufferLockBaseAddress(buffer, [])
  let board = CGContext(
    data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
    space: space, bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  board.interpolationQuality = .none
  board.draw(open(file), in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(buffer, [])
  return buffer
}

// Several pictures are opened at the same time, and written in their order.
let group = DispatchGroup(), wide = 8
var (next, ready): (Int, [CVPixelBuffer]) = (0, [])
group.enter()
video.requestMediaDataWhenReady(on: DispatchQueue(label: "video")) {
  while video.isReadyForMoreMediaData {
    if ready.isEmpty {
      let from = next, count = min(wide, files.count - from)
      if count == 0 {
        video.markAsFinished()
        group.leave()
        return
      }
      autoreleasepool {
        var some = [CVPixelBuffer?](repeating: nil, count: count)
        some.withUnsafeMutableBufferPointer { all in
          let all = all
          DispatchQueue.concurrentPerform(iterations: count) { k in autoreleasepool { all[k] = paint(files[from + k]) } }
        }
        ready = some.reversed().map { $0! }
      }
    }
    adaptor.append(ready.removeLast(), withPresentationTime: CMTime(value: CMTimeValue(next), timescale: rate))
    next += 1
  }
}
var given: Int64 = 0
group.enter()
audio.requestMediaDataWhenReady(on: DispatchQueue(label: "audio")) {
  while audio.isReadyForMoreMediaData {
    let piece = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4096)!
    try? track.read(into: piece)
    if piece.frameLength == 0 {
      audio.markAsFinished()
      group.leave()
      return
    }
    var sample: CMSampleBuffer!
    var timing = CMSampleTimingInfo(duration: CMTime(value: 1, timescale: CMTimeScale(format.sampleRate)), presentationTimeStamp: CMTime(value: given, timescale: CMTimeScale(format.sampleRate)), decodeTimeStamp: .invalid)
    CMSampleBufferCreate(allocator: nil, dataBuffer: nil, dataReady: false, makeDataReadyCallback: nil, refcon: nil, formatDescription: format.formatDescription, sampleCount: CMItemCount(piece.frameLength), sampleTimingEntryCount: 1, sampleTimingArray: &timing, sampleSizeEntryCount: 0, sampleSizeArray: nil, sampleBufferOut: &sample)
    CMSampleBufferSetDataBufferFromAudioBufferList(sample, blockBufferAllocator: nil, blockBufferMemoryAllocator: nil, flags: 0, bufferList: piece.audioBufferList)
    audio.append(sample)
    given += Int64(piece.frameLength)
  }
}
group.wait()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
if writer.status != .completed { stop(writer.error.map { "\($0)" } ?? "The film could not be written.") }
