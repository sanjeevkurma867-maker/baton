// Takes the pictures out of a film and hands them over as grey squares, exactly as web/src/seal/camera.ts
// does it in a browser: the middle of the picture, at most 1080 dots on each side, one every 0.12 seconds.
import AVFoundation
import CoreImage

setvbuf(stdout, nil, _IOFBF, 1 << 20)
let asset = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
guard let track = try await asset.loadTracks(withMediaType: .video).first else {
  FileHandle.standardError.write(Data("There is no film in this file.\n".utf8))
  exit(1)
}
let reader = try AVAssetReader(asset: asset)
let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
reader.add(output)
reader.startReading()

let paint = CIContext()
let space = CGColorSpace(name: CGColorSpace.sRGB)!
var next = 0.0
var told = false
while let sample = output.copyNextSampleBuffer() {
  let time = CMSampleBufferGetPresentationTimeStamp(sample).seconds
  if time > 20 { break }
  guard time >= next, let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
  next = time + 0.12
  let (width, height) = (CVPixelBufferGetWidth(buffer), CVPixelBufferGetHeight(buffer))
  let side = min(width, height)
  let size = min(side, 1080)
  if !told {
    for n in [width, height, size] { withUnsafeBytes(of: UInt32(n).littleEndian) { _ = fwrite($0.baseAddress, 1, 4, stdout) } }
    told = true
  }
  let middle = CGRect(x: (width - side) / 2, y: (height - side) / 2, width: side, height: side)
  guard let picture = paint.createCGImage(CIImage(cvPixelBuffer: buffer), from: middle, format: .RGBA8, colorSpace: space) else { continue }
  var color = [UInt8](repeating: 0, count: size * size * 4)
  color.withUnsafeMutableBytes { bytes in
    let board = CGContext(data: bytes.baseAddress, width: size, height: size, bitsPerComponent: 8, bytesPerRow: size * 4, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    board.interpolationQuality = .medium
    board.draw(picture, in: CGRect(x: 0, y: 0, width: size, height: size))
  }
  var gray = [UInt8](repeating: 0, count: size * size)
  for k in 0..<size * size { gray[k] = UInt8((Int(color[4 * k]) * 51 + Int(color[4 * k + 1]) * 102 + Int(color[4 * k + 2]) * 103) >> 8) }
  fwrite(gray, 1, gray.count, stdout)
}
fflush(stdout)
