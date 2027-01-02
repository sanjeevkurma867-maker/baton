// Everything the studio can photograph, built from simple shapes. `things` says how far away the nearest
// surface is, and `stuff` says what it is made of. The box, the brick and the phone are in centimetres.
#include <metal_stdlib>
using namespace metal;

struct Stuff { float3 base; float rough, shine, metal; float3 glow; };
/** Where the moving parts are at this moment. What the numbers mean depends on the scene. */
struct Now { float4 pose[6]; float time; };
constexpr sampler soft(filter::linear, mip_filter::linear, address::clamp_to_edge, max_anisotropy(8));

static float hash(float3 p) { p = fract(p * float3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
static float cloud(float3 p) {
  float3 i = floor(p), f = fract(p); f = f * f * (3 - 2 * f);
  float4 a = float4(hash(i), hash(i + float3(1, 0, 0)), hash(i + float3(0, 1, 0)), hash(i + float3(1, 1, 0)));
  i.z += 1;
  float4 b = float4(hash(i), hash(i + float3(1, 0, 0)), hash(i + float3(0, 1, 0)), hash(i + float3(1, 1, 0)));
  a = mix(a, b, f.z);
  return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y);
}
static float3 rgb(float r, float g, float b) { return pow(float3(r, g, b) / 255, 2.2); }
constant float3 KRAFT = float3(0.470, 0.262, 0.120);
constant float3 YELLOW = float3(0.850, 0.360, 0.006);

static float box(float3 p, float3 b, float r) { float3 q = abs(p) - b + r; return length(max(q, 0.0f)) + min(max(q.x, max(q.y, q.z)), 0.0f) - r; }
static float card(float2 p, float2 b, float r) { float2 q = abs(p) - b + r; return length(max(q, 0.0f)) + min(max(q.x, q.y), 0.0f) - r; }
/** A flat shape made thick, with soft edges. */
static float thick(float flat, float z, float big, float r) { float2 w = float2(flat + r, abs(z) - big + r); return min(max(w.x, w.y), 0.0f) + length(max(w, 0.0f)) - r; }
static float rod(float3 p, float r, float big, float soft) { return thick(length(p.xy) - r, p.z, big, soft); }
static float ball(float3 p, float r) { return length(p) - r; }
static float pill(float3 p, float big, float r) { p.x -= clamp(p.x, -big, big); return length(p) - r; }
static float2 turn(float2 p, float a) { float c = cos(a), s = sin(a); return float2(c * p.x - s * p.y, s * p.x + c * p.y); }
static float2 both(float2 a, float2 b) { return a.x < b.x ? a : b; }
static float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0f) / k; return min(a, b) - h * h * k * 0.25; }

/** Brown board: long fibres, a few dark specks, and the waves inside it showing through a little. */
static Stuff kraft(float3 p, float3 n) {
  float3 q = abs(n.x) > 0.7 ? p.zyx : abs(n.y) > 0.7 ? p.xzy : p;
  float fibre = cloud(float3(q.x * 3.1, q.y * 17, q.z * 2)) * 0.5 + cloud(float3(q.x * 9, q.y * 41, 4)) * 0.3 + cloud(q * 0.35) * 0.35;
  float speck = smoothstep(0.80, 0.87, cloud(float3(q.x * 11, q.y * 26, q.z + 9)));
  float waves = 0.5 + 0.5 * sin(q.x * 8.4);
  float3 c = KRAFT * (0.80 + 0.36 * fibre) * (1 - 0.30 * speck) * (0.965 + 0.05 * waves);
  return { c, 0.62, 0.030, 0, 0 };
}
/** The cut edge of the board, where the waves are open. `y` goes across it, from -1 to 1. */
static Stuff edge(float along, float y) {
  float wave = abs(y - 0.72 * sin(along * 9.2));
  float open = smoothstep(0.16, 0.42, wave) * (1 - smoothstep(0.70, 0.84, abs(y)));
  return { KRAFT * mix(1.0, 0.16, open), 0.8, 0.02, 0, 0 };
}
static Stuff paint(float3 c, float rough) { return { c, rough, 0.04, 0, 0 }; }
static Stuff light(float3 c) { return { 0.02, 0.3, 0.04, 0, c }; }

// ───────────────────────────── The parcel, in centimetres ─────────────────────────────

constant float3 B = float3(13.5, 5.2, 9.2);        // half of the box
constant float T = 0.35;                           // how thick the board is
enum { CARD = 1, FRONT, BACK, LEFT, RIGHT, TISSUE, BRICK, LABEL, TELEPHONE, FOAM, FAKE, ROLL, BAR };

static float telephone(float3 p) { return thick(card(p.xy, float2(3.58, 7.35), 1.12), p.z, 0.39, 0.15); }
static float lenses(float3 p) {
  float d = thick(card(p.xy - float2(1.75, 5.3), float2(1.45, 1.5), 0.6), p.z + 0.42, 0.10, 0.06);
  for (int i = 0; i < 3; i++) { float2 at = i == 2 ? float2(1.15, 5.3) : float2(2.35, i ? 4.6 : 6.0); d = min(d, rod(p - float3(at, -0.56), 0.52, 0.10, 0.03)); }
  return d;
}
/** The film in light.metal changes colours a little. A screen has to shine a little differently to look right in the end. */
static float3 unfilm(float3 y) {
  y = min(y, 0.965f);
  float3 a = 2.43 * y - 2.51, b = 0.59 * y - 0.03;
  return (-b - sqrt(b * b - 0.56 * a * y)) / (2 * a);
}
static Stuff telephoneStuff(float3 q, texture2d<float> screen) {
  float in = -card(q.xy, float2(3.58, 7.35), 1.12);
  if (q.z > 0.30 && in > 0.10) {
    if (in < 0.24) return { 0.004, 0.05, 0.05, 0, 0 };
    float2 at = float2((q.x + 3.34) / 6.68, (7.11 - q.y) / 14.22);
    return { 0.003, 0.03, 0.045, 0, unfilm(screen.sample(soft, at).xyz) };
  }
  if (q.z < -0.40) { float2 c = q.xy - float2(q.x < 1.7 ? 1.15 : 2.35, q.x < 1.7 ? 5.3 : q.y > 5.3 ? 6.0 : 4.6); if (length(c) < 0.42 && q.z < -0.6) return { 0.004, 0.02, 0.09, 0, 0 }; return { float3(0.30, 0.31, 0.29), 0.22, 0.04, 0.9, 0 }; }
  if (q.z < -0.30 && in > 0.12) return { rgb(18, 74, 58), 0.30, 0.05, 0, 0 };
  return { float3(0.62, 0.60, 0.55), 0.24, 0.04, 1, 0 };
}

/**
 * One flap in its own directions: along the edge, out of the board, and away from the hinge. The first two rows of the
 * pose are the sine and cosine of how far each one is open, and the third says how high it lies and how much it bends.
 */
static float3 flap(float3 p, int which, thread const Now& now) {
  int k = which - FRONT;
  float s = now.pose[0][k], c = now.pose[1][k], y = p.y - 2 * B.y - now.pose[2][k];
  float3 q = which == FRONT ? float3(p.x, y, p.z - B.z) : which == BACK ? float3(p.x, y, -p.z - B.z) : which == LEFT ? float3(p.z, y, -p.x - B.x) : float3(p.z, y, p.x - B.x);
  float3 r = float3(q.x, c * q.y + s * q.z, s * q.y - c * q.z);
  r.y += now.pose[3][k] * r.z * r.z; // it bends a little on the way out
  return r;
}
static float brick(float3 q) {
  float d = box(q, float3(11.0, 3.5, 5.3), 0.45);
  if (d > 1) return d - 0.5; // too far away to see that it is rough, and this saves most of the time
  float dip = box(q - float3(0, 4.1, 0), float3(8.0, 1.75, 3.0), 1.1);
  d = max(d, -dip);
  d += 0.16 * (cloud(q * 0.9) - 0.5) + 0.10 * (cloud(q * 2.7 + 5) - 0.5) + 0.05 * (cloud(q * 8) - 0.5);
  return d + 0.16 * smoothstep(0.70, 0.86, cloud(q * 2.1 + 31));
}
#ifdef PLAIN
constant float DEEP = 5.75; // low enough for the lids to close over it
#else
constant float DEEP = 6.6;
#endif
static float3 brickAt(float3 p) { float3 q = p - float3(0.3, DEEP, 0.1); q.xz = turn(q.xz, 0.09); q.xy = turn(q.xy, -0.035); return q; }
static Stuff brickStuff(float3 q) {
  float a = cloud(q * 0.55), b = cloud(q * 5.5), c = cloud(q * 15);
  float3 t = mix(rgb(142, 54, 38), rgb(190, 92, 64), a * 0.6 + b * 0.4) * (0.78 + 0.4 * c);
  t = mix(t, rgb(214, 172, 150), 0.40 * smoothstep(0.60, 0.80, cloud(q * 1.3 + 11)) * b);
  t *= 1 - 0.55 * smoothstep(0.76, 0.86, cloud(q * 9 + 3));
  return { t, 0.95, 0.01, 0, 0 };
}

#if defined(OPENED)
constant float SIZE = 1, STRIDE = 0.72;
static float tissue(float3 p) {
  float a = abs(cloud(float3(p.xz * 0.52, 1)) - 0.5), b = abs(cloud(float3(p.xz * 1.25 + 7, 3)) - 0.5), c = abs(cloud(float3(p.xz * 2.9 + 3, 5)) - 0.5);
  float rim = smoothstep(5.0, 0.6, min(B.x - abs(p.x), B.z - abs(p.z)));
  return 4.5 + 2.6 * rim + 3.4 * a + 1.5 * b + 0.45 * c;
}
/** Half of the seal, cut off and dropped in front of the box. */
static float3 half_(float3 p) { float3 q = p - float3(5.2, 0, 19.4); q.xz = turn(q.xz, 0.42); return q; }
static float2 things(float3 p, thread const Now& now) {
  float d = max(box(p - float3(0, B.y, 0), B, 0.14), -box(p - float3(0, B.y + T + 4, 0), float3(B.x - T, B.y + 4, B.z - T), 0.1));
  float2 h = float2(d, CARD);
  for (int k = FRONT; k <= RIGHT; k++) {
    bool ends = k >= LEFT;
    float3 q = flap(p, k, now);
    float deep = ends ? 8.4 : B.z - 0.15;
#ifdef PLAIN
    float gap = ends ? 0.45 : 0.03; // a lid that closes has to reach the corners
#else
    float gap = 0.2;
#endif
    h = both(h, float2(box(q - float3(0, -T * 0.5, deep * 0.5 + 0.12), float3((ends ? B.z : B.x) - gap, T * 0.5, deep * 0.5), 0.07) * 0.92, k));
  }
  float inside = max(abs(p.x) - B.x + T + 0.05, abs(p.z) - B.z + T + 0.05);
  h = both(h, float2(inside > 0.5 ? inside : p.y > 10.4 ? (p.y - 9.85) * 0.42 : max(max((p.y - tissue(p)) * 0.42, inside), T - p.y), TISSUE));
  h = both(h, float2(brick(brickAt(p)) * 0.86, BRICK));
#ifndef PLAIN
  float3 q = half_(p);
  float curl = 0.05 + 0.030 * max(0.0f, q.x + 1.2) * max(0.0f, q.x + 1.2);
  h = both(h, float2(max(abs(q.y - curl) - 0.022, card(q.xz, float2(4.2, 2.3), 0.05)) * 0.7, LABEL));
#endif
  return h;
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  if (id == CARD) {
    if (p.y > 2 * B.y - 0.02) return edge(abs(p.x) > B.x - T ? p.z : p.x, 0);
    Stuff s = kraft(p, n);
    if (p.z > B.z - 0.03 && n.z > 0.7) { float4 ink = prints[1].sample(soft, float2(p.x / (2 * B.x) + 0.5, 1 - p.y / (2 * B.y))); s.base = mix(s.base, ink.xyz / max(ink.w, 0.01), ink.w * 0.93); }
#ifdef PLAIN
    if (abs(n.x) > 0.7 && p.y > 2 * B.y - 4.6 && abs(p.z) < 2.4) { s.base *= 0.86; s.rough = 0.13; s.shine = 0.05; }
#endif
    return s;
  }
  if (id >= FRONT && id <= RIGHT) {
    float3 q = flap(p, id, now);
    float e = 0.02;
    float3 up = normalize(float3(flap(p + float3(e, 0, 0), id, now).y - q.y, flap(p + float3(0, e, 0), id, now).y - q.y, flap(p + float3(0, 0, e), id, now).y - q.y));
    if (abs(dot(n, up)) < 0.5) return edge(q.x + q.z, (q.y + T * 0.5) / (T * 0.5));
    Stuff s = kraft(q.xzy, float3(0, 0, 1));
#ifdef PLAIN
    if (id <= BACK && q.y > -T * 0.5 && q.z > B.z - 2.55) { s.base *= 0.86; s.rough = 0.13; s.shine = 0.05; } // its half of the tape
#endif
    return s;
  }
  if (id == TISSUE) return { float3(0.80, 0.77, 0.71), 0.7, 0.02, 0, 0 };
  if (id == BRICK) return brickStuff(brickAt(p));
  float3 q = half_(p);
  if (n.y < 0.2) return { 0.75, 0.8, 0.02, 0, 0 };
  float3 c = prints[2].sample(soft, float2(q.x / 8.4 + 0.5, (q.z + 4.6 - 2.3) / 9.2 + 0.25)).xyz;
  return { 0.02 + 0.80 * c, 0.16, 0.05, 0, 0 };
}
#endif

#if defined(CLOSED)
constant float SIZE = 1, STRIDE = 0.9;
#ifdef WITH_PHONE
/** The fifth row of the pose says where the phone is, and the sixth how it is turned. */
static float3 held(float3 p, thread const Now& now) {
  float3 q = p - now.pose[4].xyz, a = now.pose[5].xyz;
  q.xz = turn(q.xz, a.x); q.yz = turn(q.yz, a.y); q.xy = turn(q.xy, a.z);
  return q;
}
#endif
static float2 things(float3 p, thread const Now& now) {
  float d = box(p - float3(0, B.y, 0), B, 0.20);
  d = max(d, -max(box(p - float3(0, 2 * B.y, 0), float3(B.x + 1, 0.22, 0.055), 0.0), -card(turn(p.xz, 0.05), float2(4.2, 4.6), 0.0))); // where the flaps meet, except under the seal
  float2 h = float2(d, CARD);
#ifdef WITH_PHONE
  float3 q = held(p, now);
  h = both(h, float2(min(telephone(q), lenses(q)), TELEPHONE));
#endif
  return h;
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
#ifdef WITH_PHONE
  if (id == TELEPHONE) return telephoneStuff(held(p, now), prints[0]);
#endif
  Stuff s = kraft(p, n);
  if (n.z > 0.7) { float4 ink = prints[1].sample(soft, float2(p.x / (2 * B.x) + 0.5, 1 - p.y / (2 * B.y))); s.base = mix(s.base, ink.xyz / max(ink.w, 0.01), ink.w * 0.93); }
  bool top = n.y > 0.7, end = abs(n.x) > 0.7 && p.y > 2 * B.y - 4.6;
  if ((top || end) && abs(p.z) < 2.4) { s.base *= 0.86; s.rough = 0.13; s.shine = 0.05; } // a strip of clear tape along the opening
  if (top) {
    float2 q = turn(p.xz, 0.05);
    if (abs(q.x) < 4.2 && abs(q.y) < 4.6) s = { 0.02 + 0.80 * prints[2].sample(soft, float2(q.x / 8.4 + 0.5, q.y / 9.2 + 0.5)).xyz * (0.95 + 0.08 * cloud(p * 19)), 0.75, 0.02, 0, 0 };
  }
  return s;
}
#endif

#if defined(PARCEL)
constant float SIZE = 1, STRIDE = 0.8;
constant float3 P = float3(8.6, 5.4, 6.2);
#if INSIDE == 5
/** The first row of the pose says how far away the phone is, and how much it leans. The second does it for the brick. */
static float3 other(float3 p, thread const Now& now) { float3 q = p - float3(0.5, 2.75, 1.6) - now.pose[1].xyz; q.xz = turn(q.xz, 0.16); q.xy = turn(q.xy, now.pose[1].w); return q; }
#endif
static float3 item(float3 p) {
  float3 q = p - float3(0.5, INSIDE == 2 ? 2.75 : 3.75, INSIDE == 2 ? 1.6 : 2.7);
#if INSIDE == 1 || INSIDE == 3 || INSIDE == 5
  q.xz = turn(q.xz, -0.10); q.yz = turn(q.yz, 0.62); q.xy = turn(q.xy, INSIDE == 3 ? 1.5707963 - 0.10 : 1.5707963); q /= 0.66;
#else
  q.xz = turn(q.xz, 0.16);
#endif
  return q;
}
#if INSIDE == 5
static float3 gone(float3 p, thread const Now& now) { float3 q = p - now.pose[0].xyz, m = float3(0.5, 3.75, 2.7); q -= m; q.xy = turn(q.xy, now.pose[0].w); return item(q + m); }
#endif
static float2 things(float3 p, thread const Now& now) {
  float d = box(p - float3(0, P.y, 0), P, 0.2);
  d = max(d, -box(p - float3(0, P.y, 0), P - T, 0.1));
#if INSIDE > 0
  d = max(d, -box(p - float3(0, P.y - 0.1, P.z), float3(P.x - 1.5, P.y - 1.55, 1.5), 0.5));
#endif
#if INSIDE == 5
  // The lid has two halves, and the third row of the pose says how far apart they are.
  float wide = now.pose[2].x;
  if (wide > 0.001) {
    float rag = wide * (0.40 + 0.30 * cloud(float3(p.x * 0.8, p.z > 0 ? 3 : 8, 1)) + 0.22 * cloud(float3(p.x * 3.1, p.z > 0 ? 13 : 28, 1)));
    d = max(d, -box(p - float3(0, 2 * P.y, 0), float3(P.x + 1, 1.6, rag), 0.0) * 0.6);
  } else d = max(d, -max(box(p - float3(0, 2 * P.y, 0), float3(P.x + 1, 0.2, 0.05), 0.0), -card(turn(p.xz, 0.05), float2(3.7, 4.0), 0.0)));
#elif TORN
  float rag = 0.40 + 0.30 * cloud(float3(p.x * 0.8, p.z > 0 ? 3 : 8, 1)) + 0.22 * cloud(float3(p.x * 3.1, p.z > 0 ? 13 : 28, 1));
  d = max(d, -box(p - float3(0, 2 * P.y, 0), float3(P.x + 1, 1.6, rag), 0.0) * 0.6);
#else
  d = max(d, -max(box(p - float3(0, 2 * P.y, 0), float3(P.x + 1, 0.2, 0.05), 0.0), -card(turn(p.xz, 0.05), float2(3.7, 4.0), 0.0)));
#endif
  float2 h = float2(d, CARD);
#if INSIDE == 1
  float3 q = item(p);
  h = both(h, float2(telephone(q) * 0.66, TELEPHONE));
#elif INSIDE == 2
  h = both(h, float2(brick(item(p) / 0.60) * 0.60 * 0.86, BRICK));
#elif INSIDE == 5
  h = both(h, float2(telephone(gone(p, now)) * 0.66, TELEPHONE));
  h = both(h, float2(brick(other(p, now) / 0.60) * 0.60 * 0.86, BRICK));
#elif INSIDE == 3
  float3 q = item(p);
  h = both(h, float2(thick(card(q.xy, float2(3.5, 6.9), 1.7), q.z, 0.8, 0.5) * 0.66, FAKE));
#endif
#if INSIDE == 1 || INSIDE == 3 || INSIDE == 5
  h = both(h, float2(box(p - float3(0.4, 0.95 - (INSIDE == 5 ? now.pose[2].y : 0), 0.6), float3(6.6, 0.62, 4.6), 0.3), FOAM));
#endif
  return h;
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
#if INSIDE == 5
  if (id == TELEPHONE) return telephoneStuff(gone(p, now), prints[0]);
  if (id == BRICK) return brickStuff(other(p, now) / 0.60);
#endif
  if (id == TELEPHONE) return telephoneStuff(item(p), prints[0]);
  if (id == BRICK) return brickStuff(item(p) / 0.60);
  if (id == FOAM) return { float3(0.78, 0.77, 0.73), 0.9, 0.02, 0, 0 };
  if (id == FAKE) {
    float3 q = item(p);
    if (q.z > 0.6 && card(q.xy - float2(0, 1.5), float2(2.5, 3.9), 0.4) < 0) return { rgb(120, 124, 118), 0.3, 0.04, 0, 0 };
    if (q.z > 0.6 && length(q.xy - float2(0, -4.6)) < 1.2) return { rgb(90, 92, 88), 0.4, 0.04, 0, 0 };
    return { rgb(196, 200, 192), 0.35, 0.05, 0, 0 };
  }
  bool rim = p.z > P.z - T - 0.02 && p.z < P.z - 0.03 && n.z < 0.5 && abs(p.x) < P.x - 1.2 && p.y < 2 * P.y - 1.2;
  if (rim) return edge(p.x + p.y, (P.z - T * 0.5 - p.z) / (T * 0.5));
  Stuff s = kraft(p, n);
  if (n.y > 0.7 && p.y > 2 * P.y - 0.5) {
    if (abs(p.z) < 2.2) { s.base *= 0.86; s.rough = 0.13; s.shine = 0.05; }
    float2 q = turn(p.xz, 0.05);
#if INSIDE == 5
    q.x += (p.z > 0 ? 0.45 : -0.35) * now.pose[2].x;
#elif TORN
    q.x += p.z > 0 ? 0.45 : -0.35;
#endif
    if (abs(q.x) < 3.7 && abs(q.y) < 4.0) s = { 0.02 + 0.80 * prints[3].sample(soft, float2(q.x / 7.4 + 0.5, q.y / 8.0 + 0.5)).xyz, 0.8, 0.02, 0, 0 };
  }
  return s;
}
#endif

#if defined(KIT)
// The label, a roll of clear tape, and room for a pile of seeds.
constant float SIZE = 1, STRIDE = 0.9;
static float3 rollAt(float3 p) { float3 q = p - float3(-6.6, 4.5, -3.2); q.xz = turn(q.xz, -0.55); return q; }
static float2 things(float3 p, thread const Now& now) {
  float3 q = p - float3(2.6, 0, 1.4); q.xz = turn(q.xz, -0.16);
  float2 h = float2(max(abs(q.y - 0.03) - 0.03, card(q.xz, float2(4.2, 4.6), 0.05)), LABEL);
  q = rollAt(p);
  float ring = thick(max(length(q.xy) - 4.5, 3.1 - length(q.xy)), q.z, 2.3, 0.06);
  return both(h, float2(ring, ROLL));
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  if (id == LABEL) {
    float3 q = p - float3(2.6, 0, 1.4); q.xz = turn(q.xz, -0.16);
    return { 0.02 + 0.80 * prints[2].sample(soft, float2(q.x / 8.4 + 0.5, q.z / 9.2 + 0.5)).xyz, 0.75, 0.02, 0, 0 };
  }
  float3 q = rollAt(p);
  float r = length(q.xy);
  if (r < 3.45) return kraft(q, float3(0, 0, 1));
  return { mix(rgb(196, 178, 132), rgb(226, 214, 180), 0.5 + 0.5 * sin(r * 60)), 0.12, 0.06, 0, 0 };
}
#endif

// ───────────────────────────── The loading dock: a belt, a camera over it, and parcels, in centimetres ─────────────────────────────

#if defined(DOCK)
constant float SIZE = 1, STRIDE = 0.86;
constant float WIDE = 9.4;                          // half of the belt's width, without the rails
constant float RIB = 2.6;                           // from one rib of the belt to the next
enum { RUBBER = 60, RAIL, STEEL, ROLLER, POST, HEAD, LENS, RING, CABLE, TABLE, EDGE };
static float3 along(float3 p, float every) { p.x -= every * round(p.x / every); return p; }

/** The belt itself, with its top at 0. It is as long as the picture, and the same after every rib. */
static float2 belt(float3 p, float moved) {
  float d = max(abs(p.y + 0.5) - 0.5, abs(p.z) - WIDE);
  float3 q = along(p - float3(moved, 0, 0), RIB);
  return float2(min(d, box(q - float3(0, 0.02, 0), float3(0.19, 0.22, WIDE - 0.3), 0.1)), RUBBER);
}
/** What holds the belt: two rails, the rollers between them and legs. */
static float2 bed(float3 p) {
  float3 q = float3(p.x, p.y + 1.7, abs(p.z) - WIDE - 0.75);
  float2 h = float2(card(q.yz, float2(1.75, 0.72), 0.28), RAIL);
  float3 bolt = along(p - float3(RIB * 1.5, -1.7, WIDE + 1.47), RIB * 3);
  h = both(h, float2(rod(float3(bolt.xy, abs(p.z) - WIDE - 1.47), 0.34, 0.14, 0.05), STEEL));
  return h;
}
#ifdef CAMERA
/** It hangs 30 cm above the belt, from a post behind it. */
static float2 eye(float3 p) {
  float3 q = p - float3(0, 30, 0);
  float2 h = float2(box(q - float3(0, 2.1, 0), float3(3.1, 2.3, 2.6), 0.5), HEAD);
  float ring = thick(max(length(q.xz) - 4.6, 2.35 - length(q.xz)), q.y + 0.35, 0.55, 0.14);
  h = both(h, float2(ring, RING));
  h = both(h, float2(rod((q - float3(0, -0.5, 0)).xzy, 1.5, 0.9, 0.12), LENS));
  h = both(h, float2(box(q - float3(0, 3.1, -8.1), float3(0.85, 0.85, 6.1), 0.16), POST));
  h = both(h, float2(box(q - float3(0, -13.2, -13.6), float3(1.15, 18.6, 1.15), 0.2), POST));
  float3 c = q - float3(1.15, 1.2, -7.4);
  float sag = 2.4 * (1 - (c.z * c.z) / 29.0);
  h = both(h, float2(max(length(float2(c.x, c.y - 1.0 + sag)) - 0.2, abs(c.z) - 5.4) * 0.7, CABLE));
  return h;
}
#endif
#ifdef TRAY
/** A table beside the belt, for the boxes that a person has to look at. */
static float2 tray(float3 p) {
  float3 q = p - float3(0, 0, 0);
  float top = box(q - float3(0, -0.45, 0), float3(13, 0.45, 9.2), 0.14);
  float rim = max(box(q - float3(0, 0.35, 0), float3(13, 0.95, 9.2), 0.22), -box(q - float3(0, 1.3, -1.4), float3(12.3, 1.5, 9.9), 0.1));
  float2 h = both(float2(top, TABLE), float2(rim, EDGE));
  float3 l = float3(abs(q.x) - 11.6, q.y + 5.4, q.z - 7.6);
  return both(h, float2(box(l, float3(0.6, 5.0, 0.6), 0.14), STEEL));
}
#endif
static float carton(float3 p, float3 k) {
  float d = box(p - float3(0, k.y, 0), k, 0.2);
  return max(d, -max(box(p - float3(0, 2 * k.y, 0), float3(k.x + 1, 0.2, 0.05), 0.0), -card(p.xz, float2(2.7, 2.7), 0.0)));
}
static Stuff cartonStuff(float3 p, float3 n, float3 k, array<texture2d<float>, 4> prints) {
  Stuff s = kraft(p + k * 31, n);
  bool top = n.y > 0.7, end = abs(n.x) > 0.7 && p.y > 2 * k.y - 3.4;
  if ((top || end) && abs(p.z) < 2.3) { s.base *= 0.86; s.rough = 0.13; s.shine = 0.05; }
  // The printed square of the seal is 5 cm wide, here too.
  if (top && max(abs(p.x), abs(p.z)) < 2.8) s = { 0.02 + 0.80 * prints[3].sample(soft, float2(p.x / 6.6 + 0.5, (p.z - 0.157) / 7.2 + 0.5)).xyz, 0.4, 0.04, 0, 0 };
  if (n.z > 0.7) {
    // A paper label with an address, and two arrows that point up.
    float2 big = float2(k.x * 0.46, k.y * 0.56), q = p.xy - float2(k.x * 0.36, k.y * 1.02), a = q / big;
    if (card(q, big, 0.12) < 0) {
      bool bars = a.y < -0.28 && a.y > -0.78 && abs(a.x) < 0.84 && hash(float3(floor(q.x * 7.5), 3, 1)) > 0.46;
      bool lines = abs(a.y - 0.60) < 0.085 ? a.x > -0.84 && a.x < 0.30 : abs(a.y - 0.30) < 0.06 ? a.x > -0.84 && a.x < 0.62 : abs(a.y - 0.08) < 0.06 && a.x > -0.84 && a.x < 0.44;
      return { bars || lines ? float3(0.035) : float3(0.80, 0.79, 0.75), 0.7, 0.02, 0, 0 };
    }
    float2 m = float2(abs(p.x + k.x * 0.58) - 0.75, p.y - k.y * 1.02);
    float up = min(card(m + float2(0, 0.3), float2(0.11, 1.0), 0.02), max((abs(m.x) * 1.5 + m.y - 1.45) * 0.55, 0.55 - m.y));
    if (up < 0) s.base *= 0.16;
  }
  return s;
}
/** The boxes that stand on the belt in the big picture. */
static float3 lined(int i, thread float3& at, float moved) {
  constexpr float X[6] = { 0, 27.5, 54, 82, -27, -53 };
  float x = X[i] + moved;
  at = float3(x - 163 * floor((x + 70) / 163), 0.2, i == 1 ? -0.5 : i == 4 ? 0.4 : 0); // the last one comes back as the first
  return i == 1 || i == 5 ? float3(10.3, 4.8, 6.6) : i == 2 || i == 4 ? float3(7.3, 6, 6) : float3(8.6, 5.4, 6.2);
}
#ifdef BOX
constant float3 K = float3(BOX_X, BOX_Y, BOX_Z) * 0.05; // half of each side. The sizes come in millimetres
#endif

static float2 things(float3 p, thread const Now& now) {
  float2 h = float2(1e3, 0);
#ifdef BELT
  h = both(h, belt(p, now.pose[0].x)); // the first number of the pose says how far the belt has moved
#endif
#ifdef BED
  h = both(h, bed(p));
#endif
#ifdef CAMERA
  h = both(h, eye(p));
#endif
#ifdef TRAY
  h = both(h, tray(p));
#endif
#ifdef BOX
  h = both(h, float2(carton(p, K), CARD));
#endif
#ifdef HERO
  for (int i = 0; i < 6; i++) { float3 at, k = lined(i, at, now.pose[0].x); h = both(h, float2(carton(p - at, k), CARD + 100 + i)); }
#endif
  return h;
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  if (id >= CARD + 100) {
    float3 at, k = lined(id - CARD - 100, at, now.pose[0].x), q = p - at;
    Stuff s = cartonStuff(q, n, k, prints);
    // Real seeds lie on the first one, so nothing is printed there.
    if (id == CARD + 100 && n.y > 0.7 && max(abs(q.x), abs(q.z)) < 2.8) s = { max(abs(q.x), abs(q.z)) > 2 && max(abs(q.x), abs(q.z)) < 2.5 ? float3(0.022) : float3(0.80, 0.79, 0.76), 0.6, 0.02, 0, 0 };
    return s;
  }
  switch (id) {
    case RUBBER: return { (p.y > 0.05 ? float3(0.075, 0.084, 0.080) : float3(0.018, 0.022, 0.021)) * (0.9 + 0.2 * cloud(p * 9)), 0.5, 0.035, 0, 0 };
    case RAIL: return { rgb(20, 92, 71), 0.30, 0.045, 0, 0 };
    case STEEL: return { float3(0.55, 0.55, 0.53), 0.30, 0.04, 1, 0 };
    case POST: return { YELLOW, 0.32, 0.05, 0, 0 };
    case HEAD: {
      float3 q = p - float3(0, 32.1, 0);
      if (n.z > 0.7 && length(q.xy - float2(2.2, 1.35)) < 0.24) return light(float3(0.10, 2.6, 0.70)); // it is on
      if (abs(q.y + 0.9) < 0.42) return paint(YELLOW, 0.35);
      return { float3(0.050, 0.058, 0.055), 0.26, 0.05, 0, 0 };
    }
    case LENS: { float3 q = p - float3(0, 30, 0); return n.y < -0.5 && length(q.xz) < 1.15 ? Stuff{ 0.004, 0.02, 0.09, 0, 0 } : Stuff{ float3(0.30, 0.31, 0.29), 0.25, 0.04, 1, 0 }; }
    case RING: return n.y > 0.3 ? paint(0.62, 0.35) : light((n.y < -0.3 ? float3(7.0, 6.6, 5.6) : float3(2.6, 2.4, 1.9)) * (1 + now.pose[1].x)); // it flashes when it takes a picture
    case CABLE: return paint(0.012, 0.5);
    case TABLE: return { float3(0.62, 0.61, 0.57), 0.35, 0.04, 0, 0 };
    case EDGE: return paint(rgb(194, 50, 44), 0.38);
#ifdef BOX
    case CARD: return cartonStuff(p, n, K, prints);
#endif
    default: return paint(0.5, 0.6);
  }
}
#endif

// ───────────────────────────── The four places, as models on a table ─────────────────────────────

#if defined(SHOP) || defined(WAREHOUSE) || defined(VAN) || defined(HOUSE)
constant float SIZE = 0.25, STRIDE = 0.86;
constant float BASE = 0.14;
enum { PAD = 40, WALL, GREEN, MUSTARD, WINDOW, DOOR, AWNING, SMALL, LEAF, POT, ROOF, RIB, DIM, RACK, CARGO, CAB, RUBBER, HUB, DARK, LAMP, TILE, STEP, WOOD, BOLLARD, KNOB };
constant float3 CREAM = float3(0.82, 0.79, 0.71);

static float2 pad(float3 p) { return float2(thick(card(p.xz, float2(2.15, 1.75), 0.34), p.y - BASE * 0.5, BASE * 0.5, 0.045), PAD); }
static float2 parcels(float3 q, float3 at, float3 big, float a) { q -= at; q.xz = turn(q.xz, a); return float2(box(q - float3(0, big.y, 0), big, 0.018), SMALL); }
static float2 bush(float3 q, float3 at, float r) {
  q -= at;
  float d = ball(q, r * 1.75);
  if (d > 0.25) return float2(d, LEAF);
  d = melt(melt(ball(q, r), ball(q - float3(r * 0.62, r * 0.30, 0.1), r * 0.70), 0.12), melt(ball(q - float3(-r * 0.62, r * 0.20, 0.06), r * 0.72), ball(q - float3(0, r * 0.75, -0.05), r * 0.74), 0.12), 0.12);
  return float2((d + 0.045 * (cloud(q * 8) - 0.5)) * 0.7, LEAF);
}
static Stuff common(int id, float3 p, float3 n) {
  switch (id) {
    case WALL: return paint(CREAM * (0.95 + 0.08 * cloud(p * 7)), 0.7);
    case GREEN: case STEP: return id == GREEN ? paint(rgb(20, 92, 71), 0.42) : paint(float3(0.60, 0.58, 0.52), 0.8);
    case MUSTARD: return paint(YELLOW, 0.38);
    case LEAF: return paint(mix(rgb(34, 98, 58), rgb(104, 160, 74), cloud(p * 8)), 0.75);
    case POT: return paint(rgb(196, 104, 70), 0.7);
    case WOOD: return paint(rgb(150, 104, 66) * (0.85 + 0.3 * cloud(p * float3(3, 30, 30))), 0.6);
    case RUBBER: return paint(0.012, 0.6);
    case HUB: return { float3(0.6, 0.6, 0.58), 0.28, 0.04, 1, 0 };
    case KNOB: return { rgb(240, 200, 90), 0.2, 0.04, 1, 0 };
    case DARK: return { rgb(12, 26, 26), 0.05, 0.06, 0, 0 };
    case LAMP: return light(float3(3.2, 2.7, 1.8));
    case SMALL: { Stuff s = { KRAFT * (0.92 + 0.2 * cloud(p * 12)), 0.65, 0.03, 0, 0 }; return s; }
    case BOLLARD: return fract(p.y * 5.2) < 0.5 ? paint(YELLOW, 0.4) : paint(0.02, 0.4);
    default: return paint(float3(0.68, 0.66, 0.59) * (0.96 + 0.07 * cloud(p * 23)), 0.85);
  }
}
#endif

#if defined(SHOP)
constant float ROW = 0.27;
static float2 things(float3 p, thread const Now& now) {
  float2 h = pad(p);
  float3 q = p - float3(0, BASE, 0);
  float w = box(q - float3(0, 1.0, -0.35), float3(1.55, 1.0, 0.95), 0.03);
  w = max(w, -box(q - float3(-0.40, 0.80, 0.62), float3(0.94, 0.52, 0.15), 0.02));
  w = max(w, -box(q - float3(1.02, 0.65, 0.62), float3(0.36, 0.67, 0.10), 0.02));
  h = both(h, float2(w, WALL));
  h = both(h, float2(box(q - float3(-0.40, 0.80, 0.48), float3(0.96, 0.54, 0.02), 0.0), WINDOW));
  h = both(h, float2(min(box(float3(q.x + 0.40, q.y - 0.28, q.z - 0.62), float3(1.00, 0.035, 0.06), 0.015), box(q - float3(-0.40, 0.80, 0.56), float3(0.022, 0.52, 0.03), 0.01)), GREEN));
  h = both(h, float2(box(q - float3(1.02, 0.65, 0.54), float3(0.34, 0.65, 0.025), 0.01), DOOR));
  h = both(h, float2(ball(q - float3(0.78, 0.62, 0.60), 0.035), KNOB));
  h = both(h, float2(box(q - float3(0, 2.05, -0.35), float3(1.63, 0.09, 1.03), 0.03), GREEN));
  h = both(h, float2(box(q - float3(0, 2.36, 0.46), float3(1.02, 0.27, 0.05), 0.05), GREEN));
  float3 bag = q - float3(0, 2.33, 0.54);
  float2 ear = float2(length(bag.xy - float2(0, 0.11)) - 0.075, bag.z);
  h = both(h, float2(min(box(bag, float3(0.15, 0.12, 0.035), 0.02), max(length(ear) - 0.018, 0.10 - bag.y)), MUSTARD));
  float3 a = q - float3(0, 1.74, 0.60);
  float2 s = float2(a.y * 0.90 + a.z * 0.436, a.z * 0.90 - a.y * 0.436);
  h = both(h, float2(box(float3(a.x, s.x, s.y - 0.43), float3(1.62, 0.028, 0.45), 0.012), AWNING));
  float3 c = q - float3(0, 1.74 - 0.88 * 0.436, 0.60 + 0.88 * 0.90);
  c.x -= ROW * (clamp(floor(c.x / ROW), -6.0f, 5.0f) + 0.5);
  h = both(h, float2(rod(c, 0.135, 0.016, 0.008), AWNING));
  h = both(h, parcels(q, float3(-1.62, 0, 1.12), float3(0.24, 0.17, 0.19), 0.25));
  h = both(h, parcels(q, float3(-1.60, 0.34, 1.10), float3(0.16, 0.11, 0.14), -0.2));
  float3 k = q - float3(1.78, 0.16, 0.92);
  h = both(h, float2(rod(k.xzy, 0.15 + 0.10 * k.y, 0.16, 0.02), POT));
  return both(h, bush(q, float3(1.78, 0.46, 0.92), 0.19));
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  float3 q = p - float3(0, BASE, 0);
  if (id == AWNING) return int(floor(q.x / ROW) + 20) % 2 ? paint(CREAM * 1.05, 0.7) : paint(YELLOW, 0.7);
  if (id == WINDOW) {
    // Shelves with phones in their boxes, in warm light.
    float2 a = float2(q.x + 0.40, q.y - 0.28); float shelf = fmod(a.y + 0.02, 0.34); int row = int((a.y + 0.02) / 0.34), k = int(floor(a.x / 0.21 + 20));
    float2 b = float2(fract(a.x / 0.21 + 20) - 0.5, shelf / 0.34);
    float tall = 0.45 + 0.35 * hash(float3(k, row, 3));
    float3 c = float3(1.00, 0.72, 0.38) * (0.42 + 0.35 * b.y);
    if (b.y < 0.10) c = float3(0.30, 0.19, 0.09);
    else if (abs(b.x) < 0.32 && b.y < 0.10 + tall) { float t = hash(float3(k, row, 9)); c = t < 0.35 ? float3(0.75, 0.45, 0.04) : t < 0.7 ? float3(0.80, 0.76, 0.66) : float3(0.04, 0.24, 0.17); }
    return { 0.01, 0.04, 0.05, 0, c * 0.95 };
  }
  if (id == DOOR) return abs(q.x - 1.02) < 0.24 && q.y > 0.42 && q.y < 1.18 ? Stuff{ 0.01, 0.04, 0.05, 0, float3(0.62, 0.42, 0.20) } : paint(rgb(20, 92, 71), 0.35);
  return common(id, p, n);
}
#endif

#if defined(WAREHOUSE)
static float2 things(float3 p, thread const Now& now) {
  float2 h = pad(p);
  float3 q = p - float3(0, BASE, 0);
  float roof = abs(q.x) * 0.292 + (q.y - 2.32) * 0.956;
  float w = max(max(abs(q.x) - 1.78, abs(q.z + 0.35) - 1.15), max(roof, -q.y));
  w = max(w, -box(q - float3(-0.05, 0.76, 0.72), float3(1.22, 0.78, 0.92), 0.02));
  h = both(h, float2(w * 0.95, WALL));
  float3 r = float3(abs(q.x) * 0.956 - (q.y - 2.32) * 0.292, roof - 0.045, q.z + 0.35);
  h = both(h, float2(box(r - float3(0.97, 0, 0), float3(1.03, 0.045, 1.28), 0.02), RIB));
  h = both(h, float2(box(q - float3(-0.05, 1.50, 0.82), float3(1.24, 0.085, 0.06), 0.03), MUSTARD));
  // Racks full of parcels.
  float3 k = q - float3(-0.05, 0, 0.18);
  float rack = 1e3;
  for (int i = 0; i < 3; i++) rack = min(rack, box(k - float3(0, 0.05 + 0.47 * i, 0), float3(1.18, 0.022, 0.26), 0.006));
  for (int i = -1; i <= 1; i++) rack = min(rack, box(k - float3(1.15 * i, 0.72, 0.22), float3(0.025, 0.74, 0.025), 0.006));
  h = both(h, float2(rack, RACK));
  float col = clamp(round(k.x / 0.36), -3.0f, 3.0f), row = clamp(floor((k.y - 0.06) / 0.47), 0.0f, 2.0f);
  float t = hash(float3(col, row, 5));
  float3 big = float3(0.11 + 0.055 * hash(float3(col, row, 1)), 0.09 + 0.09 * hash(float3(col, row, 2)), 0.17);
  if (t > 0.14) h = both(h, float2(box(k - float3(col * 0.36, 0.075 + 0.47 * row + big.y, 0.02), big, 0.012) * 0.8, SMALL));
  h = both(h, float2(min(pill((q - float3(-1.52, 0.17, 1.10)).yxz, 0.12, 0.065), pill((q - float3(1.42, 0.17, 1.10)).yxz, 0.12, 0.065)), BOLLARD));
  h = both(h, float2(rod(q - float3(0, 1.94, 0.80), 0.17, 0.03, 0.01), DIM));
  return h;
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  float3 q = p - float3(0, BASE, 0);
  if (id == WALL) {
    if (q.z < 0.78 && abs(q.x + 0.05) < 1.25 && q.y < 1.56 && q.z > -0.25) return { float3(0.55, 0.46, 0.33), 0.8, 0.02, 0, float3(0.20, 0.13, 0.06) };
    float along = abs(n.x) > 0.7 ? q.z : q.x, wave = 0.5 + 0.5 * sin(along * 46);
    float3 c = q.y < 0.46 ? rgb(20, 92, 71) : CREAM;
    return paint(c * (0.80 + 0.24 * wave), 0.55);
  }
  if (id == RIB) return paint(rgb(20, 92, 71) * (0.74 + 0.36 * smoothstep(0.55, 0.95, 0.5 + 0.5 * sin(q.z * 30))), 0.4);
  if (id == RACK) return paint(rgb(214, 96, 40), 0.45);
  if (id == DIM) return paint(rgb(12, 26, 26), 0.2);
  return common(id, p, n);
}
#endif

#if defined(VAN)
static float2 things(float3 p, thread const Now& now) {
  float2 h = pad(p);
  float3 q = p - float3(-0.02, BASE, 0.10);
  float arches = min(length(q.xy - float2(-0.98, 0.33)), length(q.xy - float2(1.02, 0.33))) - 0.42;
  float cargo = max(box(q - float3(-0.50, 1.05, 0), float3(1.16, 0.80, 0.76), 0.10), -arches);
  h = both(h, float2(cargo, CARGO));
  float cab = box(q - float3(0.98, 0.86, 0), float3(0.70, 0.60, 0.72), 0.13);
  cab = max(cab, dot(q.xy - float2(1.36, 1.02), float2(0.83, 0.558)) - 0.02);
  float hood = box(q - float3(1.36, 0.56, 0), float3(0.33, 0.29, 0.70), 0.12);
  h = both(h, float2(max(melt(cab, hood, 0.10), -arches), CAB));
  h = both(h, float2(max(box(q - float3(0.02, 0.33, 0), float3(1.66, 0.09, 0.71), 0.05), -arches), RUBBER));
  float3 z = float3(q.xy, abs(q.z) - 0.62);
  float wheels = min(rod(z - float3(-0.98, 0.33, 0), 0.33, 0.13, 0.05), rod(z - float3(1.02, 0.33, 0), 0.33, 0.13, 0.05));
  h = both(h, float2(wheels, RUBBER));
  float hubs = min(rod(z - float3(-0.98, 0.33, 0.02), 0.18, 0.13, 0.03), rod(z - float3(1.02, 0.33, 0.02), 0.18, 0.13, 0.03));
  h = both(h, float2(hubs, HUB));
  h = both(h, float2(box(float3(q.xy - float2(1.66, 0.60), abs(q.z) - 0.50), float3(0.035, 0.07, 0.12), 0.03), LAMP));
  h = both(h, float2(box(q - float3(1.69, 0.42, 0), float3(0.05, 0.06, 0.62), 0.03), DARK));
  h = both(h, float2(box(float3(q.xy - float2(1.28, 1.02), abs(q.z) - 0.82), float3(0.045, 0.085, 0.06), 0.03), DARK));
  return h;
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  float3 q = p - float3(-0.02, BASE, 0.10);
  if (id == PAD) {
    if (n.y > 0.7 && abs(q.z) < 1.18) return abs(q.z) < 1.18 && abs(q.z) > 1.12 ? paint(0.75, 0.7) : paint(float3(0.060, 0.072, 0.068) * (0.8 + 0.5 * cloud(p * 60)), 0.9);
  }
  if (id == CARGO) {
    if (abs(n.z) > 0.7) {
      float2 a = turn(q.xy - float2(-0.50, 1.10), -0.42); float2 b = a; b.x -= clamp(b.x, -0.42, 0.42);
      if (length(b) < 0.19) return abs(a.x) < 0.17 ? paint(0.9, 0.3) : paint(YELLOW, 0.3);
      if (length(b) < 0.225) return paint(rgb(12, 59, 46), 0.3);
    }
    if (n.x > 0.7) return paint(CREAM, 0.3);
    return { CREAM * 1.04, 0.28, 0.05, 0, 0 };
  }
  if (id == CAB) {
    bool screen = dot(n.xy, float2(0.83, 0.558)) > 0.97 && abs(q.z) < 0.60 && q.y > 0.90 && q.y < 1.36;
    bool side = abs(n.z) > 0.8 && q.x > 0.76 && q.x < 1.32 - (q.y - 1.0) * 0.6 && q.y > 0.94 && q.y < 1.30;
    if (screen || side) return { rgb(12, 26, 26), 0.05, 0.07, 0, 0 };
    if (abs(n.z) > 0.8 && abs(q.x - 0.66) < 0.008) return paint(rgb(120, 86, 8), 0.5);
    return { YELLOW, 0.25, 0.05, 0, 0 };
  }
  return common(id, p, n);
}
#endif

#if defined(HOUSE)
static float2 things(float3 p, thread const Now& now) {
  float2 h = pad(p);
  float3 q = p - float3(0.16, BASE, -0.05);
  float az = abs(q.z + 0.25);
  float roof = az * 0.60 + (q.y - 2.40) * 0.80;
  float w = max(max(abs(q.x) - 1.28, az - 0.98), max(roof, -q.y));
  w = max(w, -box(q - float3(0.48, 0.56, 0.72), float3(0.29, 0.54, 0.09), 0.02));
  w = max(w, -box(q - float3(-0.50, 0.88, 0.72), float3(0.40, 0.32, 0.09), 0.02));
  w = max(w, -box(q - float3(1.28, 0.95, -0.25), float3(0.09, 0.30, 0.36), 0.02));
  h = both(h, float2(w * 0.95, WALL));
  float3 r = float3(q.x, roof - 0.05, az * 0.80 - (q.y - 2.40) * 0.60);
  h = both(h, float2(box(r - float3(0, 0, 0.70), float3(1.44, 0.055, 0.76), 0.025), TILE));
  h = both(h, float2(box(q - float3(-0.74, 2.26, -0.62), float3(0.15, 0.40, 0.15), 0.02), POT));
  h = both(h, float2(box(q - float3(0.48, 0.55, 0.66), float3(0.27, 0.53, 0.025), 0.01), GREEN));
  h = both(h, float2(ball(q - float3(0.29, 0.52, 0.71), 0.035), KNOB));
  h = both(h, float2(min(box(q - float3(-0.50, 0.88, 0.65), float3(0.40, 0.32, 0.02), 0.0), box(q - float3(1.20, 0.95, -0.25), float3(0.02, 0.30, 0.36), 0.0)), WINDOW));
  float bars = min(box(q - float3(-0.50, 0.88, 0.70), float3(0.40, 0.018, 0.03), 0.005), box(q - float3(-0.50, 0.88, 0.70), float3(0.018, 0.32, 0.03), 0.005));
  bars = min(bars, min(box(q - float3(-0.50, 0.53, 0.76), float3(0.46, 0.035, 0.07), 0.01), box(q - float3(1.25, 0.95, -0.25), float3(0.03, 0.30, 0.018), 0.005)));
  h = both(h, float2(bars, WALL));
  h = both(h, float2(box(q - float3(0.48, 1.24, 0.88), float3(0.42, 0.035, 0.22), 0.015), MUSTARD));
  h = both(h, float2(min(box(q - float3(0.48, 0.05, 0.96), float3(0.42, 0.05, 0.26), 0.02), box(q - float3(0.48, 0.10, 0.88), float3(0.36, 0.05, 0.16), 0.02)), STEP));
  h = both(h, float2(rod((q - float3(-1.78, 0.34, 0.42)).xzy, 0.055, 0.36, 0.01), WOOD));
  h = both(h, bush(q, float3(-1.78, 1.00, 0.42), 0.36));
  return both(h, bush(q, float3(-0.62, 0.15, 0.98), 0.17));
}
static Stuff stuff(int id, float3 p, float3 n, array<texture2d<float>, 4> prints, thread const Now& now) {
  float3 q = p - float3(0.16, BASE, -0.05);
  if (id == PAD && n.y > 0.7) {
    if (abs(q.x - 0.48) < 0.36 && q.z > 0.6) return paint(float3(0.62, 0.60, 0.53), 0.8);
    if (card(p.xz, float2(2.02, 1.62), 0.26) < 0) return paint(mix(rgb(58, 116, 62), rgb(112, 164, 82), cloud(p * 14) * 0.6 + cloud(p * 55) * 0.4), 0.9);
  }
  if (id == WINDOW) return { 0.01, 0.05, 0.06, 0, float3(1.10, 0.74, 0.34) * (0.55 + 0.35 * (q.y - 0.5)) };
  if (id == TILE) {
    float az = abs(q.z + 0.25), down = az * 0.80 - (q.y - 2.40) * 0.60, row = fract(down * 6.5), k = fract(q.x * 5 + 0.5 * floor(down * 6.5));
    return paint(rgb(186, 88, 58) * (0.72 + 0.34 * row) * (k < 0.06 ? 0.75 : 1), 0.65);
  }
  return common(id, p, n);
}
#endif
