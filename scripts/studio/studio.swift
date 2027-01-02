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
typealias Four = SIMD4<Float>
struct View {
  var eye, right, up, ahead, size, lens, ground, sky, low, high, pinchLow, pinchHigh, film: Four
  var eye2, right2, up2, ahead2: Four
  var pose, pose2: (Four, Four, Four, Four, Four, Four)
  var tape, tape2, wall: Four
  var count: SIMD4<UInt32>
}
struct Clean { var n: Float; var step, last: Int32; var width: Float = 0 }
func four(_ a: [Double]) -> Four { Four((0..<4).map { $0 < a.count ? Float(a[$0]) : 0 }) }
func six(_ a: [[Double]]) -> (Four, Four, Four, Four, Four, Four) { let f = (0..<6).map { $0 < a.count ? four(a[$0]) : .zero }; return (f[0], f[1], f[2], f[3], f[4], f[5]) }

var loaded: [String: MTLTexture] = [:]
func texture(_ path: String?) -> MTLTexture {
  if let t = loaded[path ?? ""] { return t }
  let t = load(path)
  loaded[path ?? ""] = t
  return t
}
func load(_ path: String?) -> MTLTexture {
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

var built: [String: [String: MTLComputePipelineState]] = [:]
func build(_ scene: String) -> [String: MTLComputePipelineState] {
  if let b = built[scene] { return b }
  let o = MTLCompileOptions()
  o.preprocessorMacros = Dictionary(uniqueKeysWithValues: scene.split(separator: " ").map { w in
    let a = w.split(separator: "=")
    return (String(a[0]), NSNumber(value: a.count > 1 ? Int(a[1])! : 1))
  })
  o.mathMode = .fast
  do {
    let l = try gpu.makeLibrary(source: read("things") + read("light"), options: o)
    let b = try Dictionary(uniqueKeysWithValues: ["photograph", "prepare", "clean", "develop"].map { ($0, try gpu.makeComputePipelineState(function: l.makeFunction(name: $0)!)) })
    built[scene] = b
    return b
  } catch { FileHandle.standardError.write("\(error)\n".data(using: .utf8)!); exit(1) }
}

/// The big lists that hold a picture while it is made. Pictures of the same size use the same ones.
var desks: [Int: [MTLBuffer]] = [:]
func desk(_ dots: Int) -> [MTLBuffer] {
  let all = desks[dots] ?? (0..<5).map { _ in gpu.makeBuffer(length: dots * MemoryLayout<Four>.stride)! } + [gpu.makeBuffer(length: dots * 4)!]
  desks[dots] = all
  for b in all { memset(b.contents(), 0, b.length) }
  return all
}
let saving = DispatchGroup()

while let line = readLine() {
  let m = try! JSONSerialization.jsonObject(with: line.data(using: .utf8)!) as! [String: Any]
  let n = { (k: String) in m[k] as? [Double] ?? [] }
  // `then` holds what is different when the shutter closes.
  let then = m["then"] as? [String: Any] ?? [:]
  let n2 = { (k: String) in then[k] as? [Double] ?? n(k) }
  let steps = build(m["scene"] as! String)
  let (w, h, samples) = (Int(n("size")[0]), Int(n("size")[1]), Int(n("size")[2]))
  let lights = (m["lights"] as! [[Double]]).map { Light(at: four(Array($0[0..<3])), u: four(Array($0[3..<6])), v: four(Array($0[6..<9])), glow: four(Array($0[9..<12]))) }
  let seeds = (m["seeds"] as? [[Double]] ?? []).map(four), seeds2 = (then["seeds"] as? [[Double]])?.map(four) ?? seeds
  let prints = (0..<4).map { i in texture((m["prints"] as? [String] ?? []).indices.contains(i) ? (m["prints"] as! [String])[i] : nil) }
  let pose = m["pose"] as? [[Double]] ?? [], tape = n("tape").isEmpty ? [0, 0, -1e3, 1e3] : n("tape")
  // A few tries at a time, so the rest of the computer never has to wait for the chip.
  let each = max(1, min(samples, 6_000_000 / (w * h)))
  var view = View(eye: four(n("eye")), right: four(n("right")), up: four(n("up")), ahead: four(n("ahead")), size: SIMD4(Float(w), Float(h), Float(each), 0), lens: four(n("lens")),
                  ground: four(n("ground")), sky: four(n("sky")), low: four(n("low")), high: four(n("high")), pinchLow: four(n("pinchLow")), pinchHigh: four(n("pinchHigh")), film: four(n("film")),
                  eye2: four(n2("eye")), right2: four(n2("right")), up2: four(n2("up")), ahead2: four(n2("ahead")), pose: six(pose), pose2: six(then["pose"] as? [[Double]] ?? pose),
                  tape: four(tape), tape2: four(then["tape"] as? [Double] ?? tape), wall: four(n("wall")),
                  count: SIMD4(UInt32(lights.count), UInt32(seeds.count), UInt32(m["dice"] as? Int ?? 1), m["ground"] == nil ? 0 : n("wall").isEmpty ? 1 : 2))
  let all = desk(w * h), (sum, floors, facts, sides, light, bytes) = (all[0], all[1], all[2], all[3], all[4], all[5])
  let twice = seeds.isEmpty ? [.zero, .zero] : seeds + seeds2
  let seedBuffer = gpu.makeBuffer(bytes: twice, length: twice.count * MemoryLayout<Four>.stride)!
  let began = Date()
  let grid = MTLSize(width: w, height: h, depth: 1), group = MTLSize(width: 8, height: 8, depth: 1)
  func run(_ name: String, _ more: (MTLComputeCommandEncoder) -> Void = { _ in }, line: Bool = false) {
    let b = queue.makeCommandBuffer()!, e = b.makeComputeCommandEncoder()!
    e.setComputePipelineState(steps[name]!)
    e.setBuffer(sum, offset: 0, index: 0); e.setBytes(&view, length: MemoryLayout<View>.stride, index: 1)
    e.setBytes(lights, length: MemoryLayout<Light>.stride * lights.count, index: 2)
    e.setBuffer(seedBuffer, offset: 0, index: 3); e.setBuffer(floors, offset: 0, index: 4); e.setBuffer(bytes, offset: 0, index: 5)
    e.setBuffer(facts, offset: 0, index: 6); e.setBuffer(sides, offset: 0, index: 7); e.setBuffer(light, offset: 0, index: 8)
    for (i, t) in prints.enumerated() { e.setTexture(t, index: i) }
    more(e)
    if line { e.dispatchThreads(MTLSize(width: w * h, height: 1, depth: 1), threadsPerThreadgroup: MTLSize(width: 64, height: 1, depth: 1)) } else { e.dispatchThreads(grid, threadsPerThreadgroup: group) }
    e.endEncoding(); b.commit(); b.waitUntilCompleted()
    if let error = b.error { FileHandle.standardError.write("\(error)\n".data(using: .utf8)!); exit(1) }
  }
  let rounds = (samples + each - 1) / each
  for k in 1...rounds { view.size.w = Float(k); run("photograph") }
  if let times = m["clean"] as? Int, times > 0 {
    let tries = Float(rounds * each)
    var c = Clean(n: tries, step: 1, last: 0)
    run("prepare", { $0.setBytes(&c, length: MemoryLayout<Clean>.stride, index: 2) }, line: true)
    var (from, to) = (light, floors)
    for k in 0..<times {
      c.step = 1 << Int32(k); c.last = k == times - 1 ? 1 : 0
      run("clean", { $0.setBuffer(from, offset: 0, index: 0); $0.setBuffer(to, offset: 0, index: 8); $0.setBytes(&c, length: MemoryLayout<Clean>.stride, index: 2) })
      swap(&from, &to)
    }
    memcpy(sum.contents(), from.contents(), sum.length)
    memset(floors.contents(), 0, floors.length)
  }
  run("develop")
  let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  memcpy(c.data!, bytes.contents(), w * h * 4)
  let (image, out) = (c.makeImage()!, m["out"] as! String)
  // The next picture can begin while this one is written.
  saving.wait()
  DispatchQueue.global().async(group: saving) {
    let jpeg = out.hasSuffix(".jpg")
    let to = CGImageDestinationCreateWithURL(URL(fileURLWithPath: out) as CFURL, (jpeg ? "public.jpeg" : "public.png") as CFString, 1, nil)!
    CGImageDestinationAddImage(to, image, jpeg ? [kCGImageDestinationLossyCompressionQuality: 0.95] as CFDictionary : nil)
    CGImageDestinationFinalize(to)
    print("\(out) \(String(format: "%.1f", -began.timeIntervalSinceNow)) s"); fflush(stdout)
  }
}
saving.wait()
