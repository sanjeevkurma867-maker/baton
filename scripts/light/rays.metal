// Follows light backwards: from every dot of the picture through the lens to the tape, the seeds and the
// paper, and from there to the lamps. All lengths are millimetres on the label.
#include <metal_stdlib>
using namespace metal;

struct Light { float4 at, u, v, glow; }; // a rectangle, or the sun when u.w is 1: then `at` is its direction and v.w its size
struct Seed { float4 at, look; };        // x, y, height of the middle, radius. Then how bright it is, and how bumpy
struct View {
  float4 eye, right, down, ahead;  // where the camera is and how it is turned; ahead.w is the lens in pixels
  float4 size;                     // width, height, barrel, samples
  float4 shake;                    // how far the picture moves while the shutter is open, in pixels
  float4 phone;                    // the phone around the lens: half its width, half its length, and where its middle is
  float4 room;                     // how bright the room is, paper brightness for reflections off the paper, how grainy the tape is, is there tape
  uint4 count;                     // seeds, lights, where the dice start, is it a print
  float4 head;                     // somebody leaning over it: x, y, height, radius
  float4 cut;                      // the right half slid by y and x millimetres, and lies this much higher
  float4 printed;                  // how the printed picture lies: middle x, middle y, dots per millimetre, its size
};
constant float FROM = -10, WIDE = 70, CELL = 2, GRID = 35; // the part of the table that is drawn, in cells with a list of seeds each
constant int MOST = 32;
constant float TOP = 2.7;                                  // no seed is higher than this

static uint next(thread uint& s) { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28) + 4)) ^ s) * 277803737u; return (w >> 22) ^ w; }
static float roll(thread uint& s) { return float(next(s)) * 2.3283064e-10f; }
static float hash(float3 p) { p = fract(p * float3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
static float cloud(float3 p) {
  float3 i = floor(p), f = fract(p); f = f * f * (3 - 2 * f);
  float4 a = float4(hash(i), hash(i + float3(1, 0, 0)), hash(i + float3(0, 1, 0)), hash(i + float3(1, 1, 0)));
  i.z += 1;
  float4 b = float4(hash(i), hash(i + float3(1, 0, 0)), hash(i + float3(0, 1, 0)), hash(i + float3(1, 1, 0)));
  a = mix(a, b, f.z);
  return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y);
}
constexpr sampler between(filter::linear, address::clamp_to_edge);

struct Hit { float far; int seed; };
/** The nearest seed on a way that stays low. */
static Hit hitSeed(float3 o, float3 d, float most, device const Seed* seeds, device const int* cells, int skip) {
  Hit h = { most, -1 };
  int n = 1 + int(length(d.xy) * most / CELL);
  for (int k = 0; k < n; k++) {
    float2 at = (o.xy + d.xy * most * (k + 0.5) / n - FROM) / CELL;
    if (any(at < 0) || any(at >= GRID)) continue;
    device const int* list = cells + (int(at.y) * int(GRID) + int(at.x)) * MOST;
    for (int i = 0; i < MOST && list[i] >= 0; i++) {
      int s = list[i];
      if (s == skip) continue;
      float4 q = seeds[s].at;
      float3 c = o - q.xyz;
      float b = dot(c, d), e = dot(c, c) - q.w * q.w, disc = b * b - e;
      if (disc <= 0) continue;
      float t = -b - sqrt(disc);
      if (t > 1e-3 && t < h.far) h = { t, s };
    }
  }
  return h;
}
/** Does the phone, or the person's head, stand in the way? */
static bool blocked(float3 p, float3 d, constant View& v) {
  float down = dot(v.eye.xyz - p, v.ahead.xyz), along = dot(d, v.ahead.xyz);
  if (along < -1e-4) {
    float3 at = p + d * (down / along) - v.eye.xyz;
    float2 q = float2(dot(at, v.right.xyz), dot(at, v.down.xyz)) - v.phone.zw;
    if (abs(q.x) < v.phone.x && abs(q.y) < v.phone.y) return true;
  }
  float3 c = p - v.head.xyz;
  float b = dot(c, d), disc = b * b - dot(c, c) + v.head.w * v.head.w;
  return v.head.w > 0 && disc > 0 && -b > 0;
}
static float roomLight(float3 d, constant View& v) {
  float n = cloud(d * 3.1 + 7) * 0.65 + cloud(d * 9.7 + 3) * 0.35;
  return v.room.x * (0.35 + 1.3 * n) * (0.65 + 0.35 * d.z);
}
/** What a mirror in this place shows. */
static float mirror(float3 p, float3 d, constant View& v, device const Light* lights) {
  if (d.z < 0.02) return 0;
  float best = 1e9, light = -1;
  for (uint i = 0; i < v.count.y; i++) {
    Light l = lights[i];
    if (l.u.w > 0) { if (dot(d, l.at.xyz) > l.v.w && !blocked(p, d, v)) return l.glow.x; continue; }
    float3 n = cross(l.u.xyz, l.v.xyz);
    float t = dot(l.at.xyz - p, n) / dot(d, n);
    if (t <= 0 || t > best) continue;
    float3 q = p + d * t - l.at.xyz;
    if (abs(dot(q, l.u.xyz)) < dot(l.u.xyz, l.u.xyz) && abs(dot(q, l.v.xyz)) < dot(l.v.xyz, l.v.xyz)) { best = t; light = l.glow.x; }
  }
  bool torch = light > 0 && best < length(v.eye.xyz - p) * 1.2;
  if (!torch && blocked(p, d, v)) return 0.03;
  return light > 0 ? light : roomLight(d, v);
}

/** How bright a point looks: every lamp it can see, and the rest of the room. */
static float lit(float3 p, float3 n, float shade, int self, constant View& v, device const Light* lights, device const Seed* seeds, device const int* cells, thread uint& s) {
  float sum = 0;
  for (uint i = 0; i < v.count.y; i++) {
    Light l = lights[i];
    float3 to; float power; float far = 1e6;
    if (l.u.w > 0) {
      float c = mix(1.0f, l.v.w, roll(s)), a = 6.2831853 * roll(s), r = sqrt(max(0.0f, 1 - c * c));
      float3 w = l.at.xyz, x = normalize(cross(w, abs(w.x) > 0.5 ? float3(0, 1, 0) : float3(1, 0, 0))), y = cross(w, x);
      to = normalize(w * c + (x * cos(a) + y * sin(a)) * r);
      power = l.glow.x * 6.2831853 * (1 - l.v.w);
    } else {
      float3 q = l.at.xyz + l.u.xyz * (2 * roll(s) - 1) + l.v.xyz * (2 * roll(s) - 1);
      to = q - p; far = length(to); to /= far;
      float3 face = 4 * cross(l.u.xyz, l.v.xyz); // as long as the lamp is large
      power = l.glow.x * abs(dot(face, to)) / (far * far);
    }
    float c = dot(n, to);
    if (c <= 0 || to.z < 0.02) continue;
    float low = min(far, max(0.0f, (TOP - p.z) / to.z));
    if (hitSeed(p, to, low, seeds, cells, self).seed >= 0) continue;
    bool torch = far < length(v.eye.xyz - p) * 1.2 && l.u.w == 0;
    if (!torch && blocked(p, to, v)) continue;
    sum += power * c;
  }
  // The rest of the room, from one direction at a time.
  float a = 6.2831853 * roll(s), r2 = roll(s), r = sqrt(r2);
  float3 x = normalize(cross(n, abs(n.x) > 0.5 ? float3(0, 1, 0) : float3(1, 0, 0))), y = cross(n, x);
  float3 d = normalize(x * cos(a) * r + y * sin(a) * r + n * sqrt(1 - r2));
  float around;
  float low = d.z > 0.02 ? max(0.0f, (TOP - p.z) / d.z) : d.z < -0.02 ? p.z / -d.z : 20;
  Hit h = hitSeed(p, d, min(low, 20.0f), seeds, cells, self);
  if (h.seed >= 0) around = seeds[h.seed].look.x * v.room.y;
  else if (d.z < 0.02) around = v.room.y * 0.6;
  else around = blocked(p, d, v) ? 0.03 : roomLight(d, v);
  return shade * (sum / 3.14159265 + around);
}

/** How much of the light a printed or bare label throws back. */
static float paper(float2 p, constant View& v, texture2d<float> print) {
  float grain = 0.97 + 0.05 * cloud(float3(p * 9, 1));
  float edge = min(min(p.x, p.y), min(50 - p.x, 50 - p.y));
  if (edge < -6.5) return 0.26 * (0.85 + 0.3 * cloud(float3(p.x * 0.4, p.y * 3, 5)));
  if (v.count.w && edge > 0) {
    float2 q = ((p - v.printed.xy) * v.printed.z + v.printed.w * 0.5) / v.printed.w;
    return print.sample(between, q).x;
  }
  float ink = smoothstep(-0.03, 0.03, edge) * (1 - smoothstep(4.97, 5.03, edge));
  return mix(0.8, 0.035, ink) * grain;
}

kernel void trace(texture2d<float, access::write> out [[texture(0)]], texture2d<float> tape [[texture(1)]], texture2d<float> print [[texture(2)]],
                  constant View& v [[buffer(0)]], device const Light* lights [[buffer(1)]], device const Seed* seeds [[buffer(2)]], device const int* cells [[buffer(3)]],
                  uint2 id [[thread_position_in_grid]]) {
  uint s = (id.x * 1973u + id.y * 9277u + v.count.z * 26699u) | 1u; next(s); next(s);
  float sum = 0;
  int n = int(v.size.w);
  for (int k = 0; k < n; k++) {
    float t = roll(s) - 0.5;
    float2 q = float2(id) + float2(roll(s), roll(s)) + v.shake.xy * t;
    float2 l = (q - v.size.xy * 0.5) / v.size.x;
    l *= 1 + v.size.z * 4 * dot(l, l);
    l *= v.size.x / v.ahead.w;
    float3 d = normalize(v.right.xyz * l.x + v.down.xyz * l.y + v.ahead.xyz), o = v.eye.xyz;
    float2 slope = d.xy / -d.z;
    float2 ground = o.xy + slope * o.z;
    float seen = 0, pass = 1;
    bool covered = v.room.w > 0 && ground.x > -1.5 && ground.x < 51.5 && ground.y > 1 && ground.y < 49;
    if (covered) {
      float h = 0; float4 f = 0;
      for (int i = 0; i < 7; i++) { f = tape.sample(between, (ground - slope * h - FROM) / WIDE); h = 0.5 * h + 0.5 * f.x; }
      float3 p = float3(ground - slope * h, h), m = normalize(float3(-f.yz, 1));
      float c = max(0.02f, -dot(d, m));
      float edge = 1 - c, r = 0.04 + 0.96 * edge * edge * edge * edge * edge;
      if (f.w > 0.5) r = 2 * r / (1 + r); // air below it, so it has two shiny sides
      // A little dust and grease spreads the reflection.
      float3 away = reflect(d, m) + v.room.z * (float3(roll(s), roll(s), roll(s)) - 0.5);
      seen = r * min(60.0f, mirror(p, normalize(away), v, lights));
      pass = 1 - r;
    }
    float top = (o.z - TOP) / -d.z;
    float3 from = o + d * top;
    float low = TOP / -d.z;
    Hit h = hitSeed(from, d, low, seeds, cells, -1);
    if (h.seed >= 0) {
      float3 p = from + d * h.far, c = seeds[h.seed].at.xyz, m = normalize(p - c);
      float b = seeds[h.seed].look.y;
      float3 w = (p - c) * 5 + float(h.seed) * 3.7;
      m = normalize(m + b * (float3(cloud(w), cloud(w + 19), cloud(w + 41)) - 0.5));
      float shade = seeds[h.seed].look.x * (0.75 + 0.5 * cloud(w * 1.7));
      seen += pass * lit(p, m, shade, h.seed, v, lights, seeds, cells, s);
    } else {
      // Behind a cut lies the other half, and in the gap a bit of cardboard shows.
      float2 up = ground - slope * v.cut.z, q = ground;
      float3 p = float3(ground, 0);
      float ink = -1;
      if (up.x > 25) { p = float3(up, v.cut.z); q = up - float2(v.cut.y, v.cut.x); if (q.x < 25) ink = 0.12; } else if (ground.x > 25) q.x = 25;
      seen += pass * lit(p, float3(0, 0, 1), ink > 0 ? ink : paper(q, v, print), -1, v, lights, seeds, cells, s);
    }
    sum += seen;
  }
  out.write(float4(sum / n), id);
}

/** The lens spreads some of the light, and the phone sharpens the picture and leaves some noise in it. */
struct Film { float4 a, b; uint4 c; }; // exposure, noise, sharpening, contrast. How much light spreads near and far. Where the dice start
kernel void develop(texture2d<float> sharp [[texture(0)]], texture2d<float> near [[texture(1)]], texture2d<float> wide [[texture(2)]],
                    device uchar* out [[buffer(0)]], constant Film& f [[buffer(1)]], uint2 id [[thread_position_in_grid]]) {
  uint w = sharp.get_width(), h = sharp.get_height();
  uint s = (id.x * 7919u + id.y * 104729u + f.c.x * 1299709u) | 1u; next(s); next(s);
  auto at = [&](int2 p) {
    uint2 q = uint2(clamp(p, int2(0), int2(w - 1, h - 1)));
    float x = (sharp.read(q).x * (1 - f.b.x - f.b.y) + near.read(q).x * f.b.x + wide.read(q).x * f.b.y) * f.a.x;
    x = clamp(x, 0.0f, 1.0f);
    x = x < 0.0031308 ? 12.92 * x : 1.055 * pow(x, 1 / 2.4) - 0.055;
    return mix(x, x * x * (3 - 2 * x), f.a.w);
  };
  int2 p = int2(id);
  float x = at(p);
  x += f.a.z * (4 * x - at(p + int2(1, 0)) - at(p - int2(1, 0)) - at(p + int2(0, 1)) - at(p - int2(0, 1)));
  float bell = sqrt(-2 * log(max(1e-6f, roll(s)))) * cos(6.2831853 * roll(s));
  out[id.y * w + id.x] = uchar(clamp((x + bell * f.a.y * (0.6 + 0.4 * x)) * 255 + 0.5, 0.0, 255.0));
}
