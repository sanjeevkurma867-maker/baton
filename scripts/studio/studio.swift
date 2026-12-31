// Runs the two .metal files on the graphics chip. Each line on the way in asks for one picture, and a PNG comes out.
// Apple's command line tools are enough to build it: the chip's own driver compiles the rest.
import CoreGraphics
import Foundation
import ImageIO
import Metal
import simd

let gpu = MTLCreateSystemDefaultDevice()!
let queue = gpu.makeCommandQueue()!
let folder = CommandLine.arguments[1]
let read = { (name: String) in try! String(contentsOfFile: "\(folder)/\(name).metal", encoding: .utf8) }

struct Light { var at, u, v, glow: SIMD4<Float> }
struct View {
  var eye, right, up, ahead, size, lens, ground, sky, low, high, pinchLow, pinchHigh, film: SIMD4<Float>
  var count: SIMD4<UInt32>
}
func four(_ a: [Double]) -> SIMD4<Float> { SIMD4((0..<4).map { $0 < a.count ? Float(a[$0]) : 0 }) }

func texture(_ path: String?) -> MTLTexture {
  let image = path.flatMap { CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(URL(fileURLWithPath: $0) as CFURL, nil)!, 0, nil) }
  let (w, h) = (image?.width ?? 1, image?.height ?? 1)
  let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm_srgb, width: w, height: h, mipmapped: true)
  let t = gpu.makeTexture(descriptor: d)!
  guard let image else { return t }
  let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
  t.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: c.data!, bytesPerRow: w * 4)
  let b = queue.makeCommandBuffer()!, e = b.makeBlitCommandEncoder()!
  e.generateMipmaps(for: t); e.endEncoding(); b.commit(); b.waitUntilCompleted()
  return t
}

var built: [String: (MTLComputePipelineState, MTLComputePipelineState)] = [:]
func build(_ scene: String) -> (MTLComputePipelineState, MTLComputePipelineState) {
  if let b = built[scene] { return b }
  let o = MTLCompileOptions()
  o.preprocessorMacros = Dictionary(uniqueKeysWithValues: scene.split(separator: " ").map { w in
    let a = w.split(separator: "=")
    return (String(a[0]), NSNumber(value: a.count > 1 ? Int(a[1])! : 1))
  })
  o.mathMode = .fast
  do {
    let l = try gpu.makeLibrary(source: read("things") + read("light"), options: o)
    let b = (try gpu.makeComputePipelineState(function: l.makeFunction(name: "photograph")!), try gpu.makeComputePipelineState(function: l.makeFunction(name: "develop")!))
    built[scene] = b
    return b
  } catch { FileHandle.standardError.write("\(error)\n".data(using: .utf8)!); exit(1) }
}

while let line = readLine() {
  let m = try! JSONSerialization.jsonObject(with: line.data(using: .utf8)!) as! [String: Any]
  let n = { (k: String) in m[k] as? [Double] ?? [] }
  let (photograph, develop) = build(m["scene"] as! String)
  let (w, h, samples) = (Int(n("size")[0]), Int(n("size")[1]), Int(n("size")[2]))
  let lights = (m["lights"] as! [[Double]]).map { Light(at: four(Array($0[0..<3])), u: four(Array($0[3..<6])), v: four(Array($0[6..<9])), glow: four(Array($0[9..<12]))) }
  let seeds = (m["seeds"] as? [[Double]] ?? []).map(four)
  let prints = (0..<4).map { i in texture((m["prints"] as? [String] ?? []).indices.contains(i) ? (m["prints"] as! [String])[i] : nil) }
  // A few tries at a time, so the rest of the computer never has to wait for the chip.
  let each = max(1, min(samples, 6_000_000 / (w * h)))
  var view = View(eye: four(n("eye")), right: four(n("right")), up: four(n("up")), ahead: four(n("ahead")), size: SIMD4(Float(w), Float(h), Float(each), 0), lens: four(n("lens")),
                  ground: four(n("ground")), sky: four(n("sky")), low: four(n("low")), high: four(n("high")), pinchLow: four(n("pinchLow")), pinchHigh: four(n("pinchHigh")), film: four(n("film")),
                  count: SIMD4(UInt32(lights.count), UInt32(seeds.count), 1, m["ground"] == nil ? 0 : 1))
  let wide = MemoryLayout<SIMD4<Float>>.stride
  let (sum, floors, bytes) = (gpu.makeBuffer(length: w * h * wide)!, gpu.makeBuffer(length: w * h * wide)!, gpu.makeBuffer(length: w * h * 4)!)
  let seedBuffer = gpu.makeBuffer(bytes: seeds.isEmpty ? [.zero] : seeds, length: max(1, seeds.count) * wide)!
  let began = Date()
  let grid = MTLSize(width: w, height: h, depth: 1), group = MTLSize(width: 8, height: 8, depth: 1)
  func run(_ state: MTLComputePipelineState) {
    let b = queue.makeCommandBuffer()!, e = b.makeComputeCommandEncoder()!
    e.setComputePipelineState(state)
    e.setBuffer(sum, offset: 0, index: 0); e.setBytes(&view, length: MemoryLayout<View>.stride, index: 1)
    e.setBytes(lights, length: MemoryLayout<Light>.stride * lights.count, index: 2)
    e.setBuffer(seedBuffer, offset: 0, index: 3); e.setBuffer(floors, offset: 0, index: 4); e.setBuffer(bytes, offset: 0, index: 5)
    for (i, t) in prints.enumerated() { e.setTexture(t, index: i) }
    e.dispatchThreads(grid, threadsPerThreadgroup: group)
    e.endEncoding(); b.commit(); b.waitUntilCompleted()
    if let error = b.error { FileHandle.standardError.write("\(error)\n".data(using: .utf8)!); exit(1) }
  }
  let rounds = (samples + each - 1) / each
  for k in 1...rounds { view.size.w = Float(k); run(photograph) }
  run(develop)
  let c = CGContext(data: bytes.contents(), width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  let to = CGImageDestinationCreateWithURL(URL(fileURLWithPath: m["out"] as! String) as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(to, c.makeImage()!, nil)
  CGImageDestinationFinalize(to)
  print("\(m["out"]!) \(String(format: "%.1f", -began.timeIntervalSinceNow)) s"); fflush(stdout)
}
