// Runs rays.metal on the graphics chip. One order per line comes in as JSON, and grey pictures go out.
// Apple's command line tools are enough to build it: the chip's own driver compiles the shader.
import Foundation
import Metal
import MetalPerformanceShaders
import simd

setvbuf(stdout, nil, _IOFBF, 1 << 22)
let gpu = MTLCreateSystemDefaultDevice()!
let queue = gpu.makeCommandQueue()!
let library = try! gpu.makeLibrary(source: String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8), options: nil)
let trace = try! gpu.makeComputePipelineState(function: library.makeFunction(name: "trace")!)
let develop = try! gpu.makeComputePipelineState(function: library.makeFunction(name: "develop")!)

struct Light { var at, u, v, glow: SIMD4<Float> }
struct Seed { var at, look: SIMD4<Float> }
struct View { var eye, right, down, ahead, size, shake, phone, room: SIMD4<Float>; var count: SIMD4<UInt32>; var head, cut, printed: SIMD4<Float> }
struct Film { var a, b: SIMD4<Float>; var c: SIMD4<UInt32> }
func four(_ a: [Double]) -> SIMD4<Float> { SIMD4(Float(a[0]), Float(a[1]), Float(a[2]), a.count > 3 ? Float(a[3]) : 0) }

/** The same start gives the same seal. */
struct Dice: RandomNumberGenerator {
  var s: UInt64
  mutating func next() -> UInt64 {
    s = s &* 6364136223846793005 &+ 1442695040888963407
    var x = s
    x ^= x >> 33
    x = x &* 0xff51afd7ed558ccd
    return x ^ (x >> 33)
  }
}

func texture(_ format: MTLPixelFormat, _ w: Int, _ h: Int) -> MTLTexture {
  let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: w, height: h, mipmapped: false)
  d.usage = [.shaderRead, .shaderWrite]
  d.storageMode = .shared
  return gpu.makeTexture(descriptor: d)!
}

let FROM: Float = -10, WIDE: Float = 70, PER = 8 // the tape is worked out at 8 points per millimetre
let N = Int(WIDE) * PER
var seedBuffer = gpu.makeBuffer(length: 32 * 4096)!, cellBuffer = gpu.makeBuffer(length: 4 * 32 * 35 * 35)!, tapeTexture = texture(.rgba32Float, N, N), seedCount = 0

/** Soft random waves for the creases in the tape. */
func ripples(_ dice: inout Dice, _ per: Float) -> (Float, Float) -> Float {
  let n = 128, t = (0..<n * n).map { _ in Float.random(in: -1...1, using: &dice) }
  return { x, y in
    let (a, b) = (x * per + 31, y * per + 31), (i, j) = (floor(a), floor(b)), (p, q) = (a - i, b - j)
    let (u, v) = (p * p * (3 - 2 * p), q * q * (3 - 2 * q))
    let at = { (x: Int, y: Int) in t[((y % n + n) % n) * n + (x % n + n) % n] }
    let (c, d) = (Int(i), Int(j))
    return (at(c, d) * (1 - u) + at(c + 1, d) * u) * (1 - v) + (at(c, d + 1) * (1 - u) + at(c + 1, d + 1) * u) * v
  }
}

func lay(_ m: [String: Any]) {
  let grains = m["seeds"] as! [[Double]] // x, y, height of the middle, radius, how bright, how bumpy
  var dice = Dice(s: UInt64(m["seed"] as? Int ?? 1))
  seedCount = grains.count
  let seeds = seedBuffer.contents().assumingMemoryBound(to: Seed.self)
  for (i, g) in grains.enumerated() { seeds[i] = Seed(at: four(g), look: SIMD4(Float(g[4]), Float(g[5]), 0, 0)) }
  let cells = cellBuffer.contents().assumingMemoryBound(to: Int32.self)
  for y in 0..<35 { for x in 0..<35 {
    var n = 0
    for (i, g) in grains.enumerated() where n < 32 && hypot(g[0] - Double(FROM) - Double(x) * 2 - 1, g[1] - Double(FROM) - Double(y) * 2 - 1) < 2.6 + g[3] { cells[(y * 35 + x) * 32 + n] = Int32(i); n += 1 }
    if n < 32 { cells[(y * 35 + x) * 32 + n] = -1 }
  } }
  // The tape is a skin that the seeds hold up and the glue pulls down.
  let pull = Float(m["pull"] as? Double ?? 0.6), loose = Float(m["wrinkle"] as? Double ?? 0.02)
  var up = [Float](repeating: 0, count: N * N)
  for g in grains {
    let (cx, cy, cz, r) = (Float(g[0]) - FROM, Float(g[1]) - FROM, Float(g[2]), Float(g[3]) + 0.03)
    for y in Int((cy - r) * Float(PER))...Int((cy + r) * Float(PER)) + 1 { for x in Int((cx - r) * Float(PER))...Int((cx + r) * Float(PER)) + 1 {
      let (dx, dy) = (Float(x) / Float(PER) - cx, Float(y) / Float(PER) - cy), left = r * r - dx * dx - dy * dy
      if left > 0, x >= 0, y >= 0, x < N, y < N { up[y * N + x] = max(up[y * N + x], cz + left.squareRoot()) }
    } }
  }
  var skin = up
  let down = pull / Float(PER * PER) / 4
  for _ in 0..<90 { for y in 1..<N - 1 { for x in 1..<N - 1 {
    let i = y * N + x
    let flat = (skin[i - 1] + skin[i + 1] + skin[i - N] + skin[i + N]) * 0.25 - down
    skin[i] = max(up[i], skin[i] + 1.75 * (flat - skin[i]))
  } } }
  let (wide, fine) = (ripples(&dice, 0.7), ripples(&dice, 1.9))
  var soft = skin
  for y in 0..<N { for x in 0..<N {
    let (px, py) = (Float(x) / Float(PER), Float(y) / Float(PER)), free = min(1, skin[y * N + x] / 0.25)
    soft[y * N + x] += (loose * free + 0.002) * (wide(px, py) + 0.5 * fine(px, py))
  } }
  for _ in 0..<2 { // rounds off the creases a little, because tape is stiff
    let was = soft
    for y in 1..<N - 1 { for x in 1..<N - 1 { let i = y * N + x; soft[i] = was[i] * 0.4 + (was[i - 1] + was[i + 1] + was[i - N] + was[i + N]) * 0.15 } }
  }
  var out = [SIMD4<Float>](repeating: .zero, count: N * N)
  for y in 1..<N - 1 { for x in 1..<N - 1 {
    let i = y * N + x
    out[i] = SIMD4(soft[i], (soft[i + 1] - soft[i - 1]) * Float(PER) / 2, (soft[i + N] - soft[i - N]) * Float(PER) / 2, skin[i] > 0.03 && skin[i] > up[i] + 0.01 ? 1 : 0)
  } }
  tapeTexture.replace(region: MTLRegionMake2D(0, 0, N, N), mipmapLevel: 0, withBytes: out, bytesPerRow: N * 16)
}

var sharp: MTLTexture?, near: MTLTexture?, wide: MTLTexture?, blurred: MTLTexture?, bytes: MTLBuffer?
var print = texture(.r32Float, 4, 4)

func take(_ m: [String: Any], keep: Bool) {
  let n = { (k: String) in m[k] as! [Double] }
  let size = n("size"), (w, h) = (Int(size[0]), Int(size[1]))
  if sharp?.width != w || sharp?.height != h {
    (sharp, near, wide, blurred) = (texture(.r32Float, w, h), texture(.r32Float, w, h), texture(.r32Float, w, h), texture(.r32Float, w, h))
    bytes = gpu.makeBuffer(length: w * h)
  }
  let lights = (m["lights"] as! [[Double]]).map { Light(at: four(Array($0[0..<4])), u: four(Array($0[4..<8])), v: four(Array($0[8..<12])), glow: SIMD4(Float($0[12]), 0, 0, 0)) }
  let seed = UInt32(m["seed"] as? Int ?? 1)
  var view = View(eye: four(n("eye")), right: four(n("right")), down: four(n("down")), ahead: four(n("ahead")), size: four(size), shake: four(n("shake")),
                  phone: four(n("phone")), room: four(n("room")), count: SIMD4(UInt32(seedCount), UInt32(lights.count), seed, m["print"] == nil ? 0 : 1), head: four(n("head")), cut: four(n("cut")), printed: four(m["print"] as? [Double] ?? [0, 0, 0, 1]))
  let c = queue.makeCommandBuffer()!
  let e = c.makeComputeCommandEncoder()!
  e.setComputePipelineState(trace)
  e.setTexture(sharp, index: 0); e.setTexture(tapeTexture, index: 1); e.setTexture(print, index: 2)
  e.setBytes(&view, length: MemoryLayout<View>.stride, index: 0)
  e.setBytes(lights.isEmpty ? [Light(at: .zero, u: .zero, v: .zero, glow: .zero)] : lights, length: MemoryLayout<Light>.stride * max(1, lights.count), index: 1)
  e.setBuffer(seedBuffer, offset: 0, index: 2); e.setBuffer(cellBuffer, offset: 0, index: 3)
  e.dispatchThreads(MTLSize(width: w, height: h, depth: 1), threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1))
  e.endEncoding()
  let film = n("film") // exposure, noise, crisp, contrast, blur, near share, wide share
  for (to, sigma) in [(blurred!, film[4]), (near!, film[4] + 4), (wide!, film[4] + 16)] {
    let b = MPSImageGaussianBlur(device: gpu, sigma: Float(max(0.3, sigma)))
    b.edgeMode = .clamp
    b.encode(commandBuffer: c, sourceTexture: sharp!, destinationTexture: to)
  }
  let d = c.makeComputeCommandEncoder()!
  var f = Film(a: four(Array(film[0..<4])), b: SIMD4(Float(film[5]), Float(film[6]), 0, 0), c: SIMD4(seed, 0, 0, 0))
  d.setComputePipelineState(develop)
  d.setTexture(blurred, index: 0); d.setTexture(near, index: 1); d.setTexture(wide, index: 2)
  d.setBuffer(bytes, offset: 0, index: 0); d.setBytes(&f, length: MemoryLayout<Film>.stride, index: 1)
  d.dispatchThreads(MTLSize(width: w, height: h, depth: 1), threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1))
  d.endEncoding(); c.commit(); c.waitUntilCompleted()
  if keep { // the next pictures show a print of this one
    var a = [Float](repeating: 0, count: w * h)
    sharp!.getBytes(&a, bytesPerRow: w * 4, from: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0)
    a = a.map { min(0.82, max(0.03, $0 * Float(film[0]) * 0.85)) }
    print = texture(.r32Float, w, h)
    print.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: a, bytesPerRow: w * 4)
  }
  fwrite(bytes!.contents(), 1, w * h, stdout)
  fflush(stdout)
}

while let line = readLine() {
  let m = try! JSONSerialization.jsonObject(with: line.data(using: .utf8)!) as! [String: Any]
  if m["do"] as! String == "lay" { lay(m) } else { take(m, keep: m["keep"] != nil) }
}
