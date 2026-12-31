// The camera, the lamps and the light. It follows light backwards from every dot of the picture: to the
// things in things.metal, from one to the next, and at last to a lamp. That gives real shadows and shine.
struct Light { float4 at, u, v, glow; };  // a square lamp: its middle, half of each side, and its colour
struct View {
  float4 eye, right, up, ahead;           // ahead.w is the lens in dots, or 0 for a picture without perspective
  float4 size;                            // width, height, how many tries for each dot, which round this is
  float4 lens;                            // how open it is, how far away it is sharp, dots per unit without perspective, brightness
  float4 ground, sky;                     // the colour of the floor and its height, and the dim light of the room
  float4 low, high;                       // everything built from shapes lies between these two corners
  float4 pinchLow, pinchHigh;             // and all the seeds between these
  float4 film;                            // clear tape over the seal: half its size, its height, how creased it is
  uint4 count;                            // lamps, seeds, start of the dice, 1 when there is a floor
};


static uint next(thread uint& s) { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28) + 4)) ^ s) * 277803737u; return (w >> 22) ^ w; }
static float roll(thread uint& s) { return float(next(s)) * 2.3283064e-10f; }

static bool slab(float3 o, float3 d, float3 low, float3 high, thread float& from, thread float& to) {
  float3 a = (low - o) / d, b = (high - o) / d, n = min(a, b), f = max(a, b);
  from = max(max(n.x, n.y), n.z); to = min(min(f.x, f.y), f.z);
  return to > max(from, 0.0f);
}
/** Walks along the ray until it touches something. */
static bool walk(float3 o, float3 d, float most, constant View& v, thread float& t, thread int& id) {
  float from, to;
  if (!slab(o, d, v.low.xyz, v.high.xyz, from, to)) return false;
  to = min(to, most);
  t = max(from, 0.0f) + 1e-4;
  for (int i = 0; i < 180 && t < to; i++) {
    float2 h = things(o + d * t);
    if (h.x < 0.0004 * (1 + 0.02 * t)) { id = int(h.y); return true; }
    t += h.x * STRIDE;
  }
  return false;
}
static bool pinch(float3 o, float3 d, constant View& v, device const float4* seeds, thread float& t, thread int& which) {
  float from, to;
  if (!v.count.y || !slab(o, d, v.pinchLow.xyz, v.pinchHigh.xyz, from, to) || from > t) return false;
  bool hit = false;
  for (uint i = 0; i < v.count.y; i++) {
    float3 c = o - seeds[i].xyz;
    float b = dot(c, d), k = b * b - dot(c, c) + seeds[i].w * seeds[i].w;
    if (k <= 0) continue;
    float at = -b - sqrt(k);
    if (at > 1e-4 && at < t) { t = at; which = i; hit = true; }
  }
  return hit;
}
static float3 room(float3 d, constant View& v) { return v.sky.xyz * (0.35 + 0.65 * smoothstep(-0.3f, 0.9f, d.y)); }

struct Hit { float t; int kind; int id; float3 p, n; Stuff s; }; // kind: 0 nothing, 1 a shape, 2 a seed, 3 the floor, 4 clear tape
static float3 facing(float3 p) {
  float2 e = float2(1, -1) * 0.0007 * SIZE;
  return normalize(e.xyy * things(p + e.xyy).x + e.yyx * things(p + e.yyx).x + e.yxy * things(p + e.yxy).x + e.xxx * things(p + e.xxx).x);
}
static Hit look(float3 o, float3 d, constant View& v, device const float4* seeds, array<texture2d<float>, 4> prints, bool tape) {
  Hit h; h.kind = 0; h.t = 1e9;
  int id = 0, which = 0; float t = 1e9;
  if (walk(o, d, 1e9, v, t, id)) { h.t = t; h.kind = 1; h.id = id; }
  float s = h.t;
  if (pinch(o, d, v, seeds, s, which)) { h.t = s; h.kind = 2; h.id = which; }
  if (v.count.w && d.y < -1e-5) { float g = (v.ground.w - o.y) / d.y; if (g > 1e-4 && g < h.t) { h.t = g; h.kind = 3; } }
  if (tape && v.film.x > 0 && abs(d.y) > 1e-5) {
    float g = (v.film.z - o.y) / d.y;
    float3 p = o + d * g;
    if (g > 1e-3 && g < h.t && abs(p.x) < v.film.x && abs(p.z) < v.film.y) { h.t = g; h.kind = 4; }
  }
  if (!h.kind) return h;
  h.p = o + d * h.t;
  if (h.kind == 1) { h.n = facing(h.p); h.s = stuff(h.id, h.p, h.n, prints); }
  if (h.kind == 2) {
    h.n = normalize(h.p - seeds[h.id].xyz);
    float3 w = (h.p - seeds[h.id].xyz) / seeds[h.id].w * 2.2 + float(h.id) * 3.7;
    h.n = normalize(h.n + 0.16 * (float3(cloud(w * 2), cloud(w * 2 + 19), cloud(w * 2 + 41)) - 0.5));
    float k = fract(float(h.id) * 0.618);
    h.s = { mix(float3(0.030, 0.017, 0.012), float3(0.085, 0.040, 0.022), k) * (0.7 + 0.6 * cloud(w)), 0.42, 0.045, 0, 0 };
  }
  if (h.kind == 3) { h.n = float3(0, 1, 0); h.s = { v.ground.xyz, 1, 0, 0, 0 }; }
  if (h.kind == 4) {
    // Seeds hold the tape up, the glue pulls it down, and it creases a little in between.
    float2 slope = v.film.w * (float2(cloud(h.p * 2.3), cloud(h.p * 2.3 + 17)) - 0.5);
    for (uint i = 0; i < v.count.y; i++) {
      float2 a = h.p.xz - seeds[i].xz; float r = seeds[i].w * 2.1, k = dot(a, a) / (r * r);
      if (k < 1 && abs(seeds[i].y - v.film.z) < 1) slope += a / r * (1 - k) * 0.9;
    }
    h.n = normalize(float3(slope.x, 1, slope.y));
    if (d.y > 0) h.n = -h.n;
  }
  return h;
}
static bool hidden(float3 p, float3 d, float far, constant View& v, device const float4* seeds) {
  float t = far; int id;
  if (walk(p, d, far - 0.01, v, t, id)) return true;
  t = far;
  return pinch(p, d, v, seeds, t, id);
}
static float3x3 around(float3 n) {
  float3 x = normalize(cross(n, abs(n.x) > 0.5 ? float3(0, 1, 0) : float3(1, 0, 0)));
  return float3x3(x, cross(n, x), n);
}
static float3 spread(float3 n, thread uint& s) {
  float a = 6.2831853 * roll(s), r2 = roll(s), r = sqrt(r2);
  return normalize(around(n) * float3(cos(a) * r, sin(a) * r, sqrt(1 - r2)));
}
/** What comes straight from the lamps to a dull point. `open` leaves everything out that stands in the way. */
static float3 lamps(float3 p, float3 n, constant View& v, device const Light* lights, device const float4* seeds, thread uint& s, thread float3& open) {
  float3 sum = 0; open = 0;
  for (uint i = 0; i < v.count.x; i++) {
    Light l = lights[i];
    float3 q = l.at.xyz + l.u.xyz * (2 * roll(s) - 1) + l.v.xyz * (2 * roll(s) - 1), to = q - p;
    float far = length(to); to /= far;
    float c = dot(n, to), k = -dot(to, normalize(cross(l.u.xyz, l.v.xyz)));
    if (c <= 0 || k <= 0) continue;
    float3 got = l.glow.xyz * c * k * 4 * length(cross(l.u.xyz, l.v.xyz)) / (far * far * 3.14159265);
    open += got;
    if (!hidden(p + n * 0.002 * SIZE, to, far, v, seeds)) sum += got;
  }
  return sum;
}
/** A lamp seen in something shiny. */
static float3 shining(float3 o, float3 d, float most, constant View& v, device const Light* lights) {
  float3 best = 0;
  for (uint i = 0; i < v.count.x; i++) {
    Light l = lights[i];
    float3 n = cross(l.u.xyz, l.v.xyz);
    float k = dot(d, n);
    if (k > -1e-6) continue;
    float t = dot(l.at.xyz - o, n) / k;
    if (t <= 0 || t > most) continue;
    float3 q = o + d * t - l.at.xyz;
    float2 a = float2(dot(q, l.u.xyz) / dot(l.u.xyz, l.u.xyz), dot(q, l.v.xyz) / dot(l.v.xyz, l.v.xyz));
    if (all(abs(a) < 1)) { most = t; best = l.glow.xyz * (1 - 0.35 * dot(a, a)); } // brighter in the middle, like a real softbox
  }
  return best;
}

kernel void photograph(device float4* sum [[buffer(0)]], constant View& v [[buffer(1)]], device const Light* lights [[buffer(2)]],
                       device const float4* seeds [[buffer(3)]], device float4* floors [[buffer(4)]], array<texture2d<float>, 4> prints [[texture(0)]],
                       uint2 id [[thread_position_in_grid]]) {
  uint w = uint(v.size.x), at = id.y * w + id.x;
  uint s = (id.x * 1973u + id.y * 9277u + uint(v.size.w) * 26699u + v.count.z * 7919u) | 1u; next(s); next(s); next(s);
  float4 all = 0; float2 floorSeen = 0;
  for (int k = 0; k < int(v.size.z); k++) {
    // A soft filter, so edges are smooth.
    float2 jitter = float2(roll(s) + roll(s), roll(s) + roll(s)) - 1;
    float2 q = float2(id) + 0.5 + jitter * 0.75 - v.size.xy * 0.5;
    float3 o, d;
    if (v.ahead.w > 0) {
      d = normalize(v.right.xyz * q.x - v.up.xyz * q.y + v.ahead.xyz * v.ahead.w);
      o = v.eye.xyz;
      if (v.lens.x > 0) {
        float a = 6.2831853 * roll(s), r = sqrt(roll(s)) * v.lens.x;
        float3 sharp = o + d * (v.lens.y / dot(d, v.ahead.xyz));
        o += v.right.xyz * cos(a) * r + v.up.xyz * sin(a) * r;
        d = normalize(sharp - o);
      }
    } else {
      o = v.eye.xyz + (v.right.xyz * q.x - v.up.xyz * q.y) / v.lens.z;
      d = v.ahead.xyz;
    }
    float3 pass = 1, seen = 0;
    bool mirror = true, solid = false;
    for (int bounce = 0; bounce < 7; bounce++) {
      Hit h = look(o, d, v, seeds, prints, true);
      if (mirror && bounce) seen += pass * shining(o, d, h.kind ? h.t : 1e9, v, lights);
      if (!h.kind) { if (bounce) seen += pass * room(d, v); break; }
      if (h.kind == 3 && !bounce) {
        // The floor itself is left out of the picture. Only the shadow on it stays.
        float3 open, lit = lamps(h.p, h.n, v, lights, seeds, s, open);
        float3 to = spread(h.n, s), sky = room(to, v);
        float t = 1e9; int which;
        bool shut = walk(h.p + h.n * 0.002 * SIZE, to, 1e9, v, t, which);
        floorSeen += float2(dot(lit + (shut ? 0.12 * sky : sky), 1), dot(open + sky, 1));
        break;
      }
      solid = true;
      if (h.kind == 4) {
        float c = max(0.03f, -dot(d, h.n)), e = 1 - c, r = 0.045 + 0.955 * e * e * e * e * e;
        r = 2 * r / (1 + r);
        if (roll(s) < r) { d = normalize(reflect(d, h.n) + 0.02 * (float3(roll(s), roll(s), roll(s)) - 0.5)); o = h.p + d * 0.002; mirror = true; }
        else { pass *= 0.985; o = h.p + d * 0.001; }
        continue;
      }
      seen += pass * h.s.glow;
      float3 n = h.n;
      if (dot(n, d) > 0) n = -n;
      float c = max(0.02f, -dot(d, n)), e = 1 - c;
      float3 f0 = mix(float3(h.s.shine), h.s.base, h.s.metal), f = f0 + (max(float3(1 - h.s.rough), f0) - f0) * e * e * e * e * e;
      if (h.s.shine == 0 && h.s.metal == 0) f = 0;
      float p = h.s.metal > 0.5 ? 1 : clamp(max(f.x, max(f.y, f.z)) * 1.5, 0.0, 0.9);
      if (p > 0 && roll(s) < p) {
        // A rough thing shines in many directions at once.
        float a = h.s.rough * h.s.rough, r1 = roll(s), r2 = roll(s);
        float cs = sqrt((1 - r1) / (1 + (a * a - 1) * r1)), sn = sqrt(max(0.0f, 1 - cs * cs));
        float3 m = around(n) * float3(sn * cos(6.2831853 * r2), sn * sin(6.2831853 * r2), cs);
        d = reflect(d, m);
        if (dot(d, n) <= 0) break;
        pass *= f / p;
        mirror = true;
      } else {
        pass *= h.s.base * (1 - f) / (1 - p);
        float3 open;
        float3 got = pass * lamps(h.p, n, v, lights, seeds, s, open);
        seen += bounce ? min(got, 6.0f) : got;
        d = spread(n, s);
        mirror = false;
      }
      o = h.p + n * 0.0015 * SIZE;
      if (bounce > 2) { float keep = clamp(max(pass.x, max(pass.y, pass.z)), 0.05, 0.95); if (roll(s) > keep) break; pass /= keep; }
    }
    if (solid) all += float4(min(seen, 24.0f), 1);
  }
  sum[at] += all;
  floors[at].xy += floorSeen;
}

/** Turns the light into a picture. Bright parts roll off softly, the way film does it. */
static float3 film(float3 x) {
  x = max(0.0f, x);
  float3 y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  y = saturate(y);
  return select(1.055 * pow(y, 1 / 2.4) - 0.055, 12.92 * y, y < 0.0031308);
}
kernel void develop(device const float4* sum [[buffer(0)]], constant View& v [[buffer(1)]], device const float4* floors [[buffer(4)]], device uchar4* out [[buffer(5)]],
                    uint2 id [[thread_position_in_grid]]) {
  uint at = id.y * uint(v.size.x) + id.x;
  float4 c = sum[at];
  float n = v.size.z * v.size.w, there = c.w / n;
  float3 rgb = c.w > 0 ? film(c.xyz / c.w * v.lens.w) : 0;
  float2 f = floors[at].xy;
  float shade = f.y > 0 ? saturate(1 - f.x / f.y) : 0;
  shade = smoothstep(0.0f, 1.0f, shade) * 0.55 + shade * 0.4;
  // A shadow has to end before the picture does, or people see where the picture ends.
  float2 part = (float2(id) + 0.5) / v.size.xy, rim = smoothstep(0.0f, 0.17f, min(part, 1 - part));
  shade *= rim.x * rim.y;
  float a = there + (1 - there) * shade * (v.count.w ? 1 : 0);
  uint s = (id.x * 7919u + id.y * 104729u) | 1u; next(s);
  float grain = roll(s) - 0.5; // hides the steps between two neighbouring shades
  out[at] = uchar4(uchar3(clamp(rgb * there * 255 + 0.5 + grain * there, 0.0, 255.0 * a)), uchar(clamp(a * 255 + 0.5 + grain * (a > 0.004 && a < 0.996 ? 1 : 0), 0.0, 255.0)));
}
