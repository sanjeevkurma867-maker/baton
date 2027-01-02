// Everything in the film that is a picture is painted here, by the graphics chip: the green behind it all, the
// 3D shots, and the screens of the site, which can lean, come closer, and light up in one place.
export const [WIDE, HIGH] = [1920, 1080];
export type Rect = { x: number; y: number; width: number; height: number };
export type Ring = { box: Rect; strength: number; drawn: number };
/** A screen that stands in the room. `x` and `y` say where its middle is, and `turn` and `tilt` how it leans, in degrees. */
export type Pane = {
  file: string; before?: string; fade?: number; bar?: string; phone?: boolean; width: number; height: number;
  x: number; y: number; z?: number; scale: number; turn?: number; tilt?: number; roll?: number; alpha?: number; dark?: number; rings?: Ring[]; dim?: number;
};
/** A 3D picture that fills the screen. */
export type Shot = { file: string; zoom?: number; x?: number; y?: number; dark?: number; blur?: number; alpha?: number };
export type Picture = { t: number; shots: Shot[]; panes: Pane[]; top: number; bottom: number };

/** The bar above a page, and the edge around a phone, in dots of the page. */
export const BAR = 40, EDGE = 11;
export const sizeOf = (p: Pick<Pane, "phone" | "width" | "height" | "bar">) =>
  p.phone ? [p.width + 2 * EDGE, p.height + 2 * EDGE] : [p.width, p.height + (p.bar === undefined ? 0 : BAR)];
const FAR = 2600; // how far away the eye is

/** Where a place on a screen is in the picture. */
export function place(p: Pane, u: number, v: number): { x: number; y: number; w: number } {
  const [w, h] = sizeOf(p), rad = Math.PI / 180;
  const [x0, y0] = [(u - w / 2) * p.scale, (v - h / 2) * p.scale];
  const [cr, sr] = [Math.cos((p.roll ?? 0) * rad), Math.sin((p.roll ?? 0) * rad)], [x1, y1] = [x0 * cr - y0 * sr, x0 * sr + y0 * cr];
  const [ct, st] = [Math.cos((p.tilt ?? 0) * rad), Math.sin((p.tilt ?? 0) * rad)], [y2, z2] = [y1 * ct, y1 * st];
  const [cy, sy] = [Math.cos((p.turn ?? 0) * rad), Math.sin((p.turn ?? 0) * rad)], [x3, z3] = [x1 * cy + z2 * sy, -x1 * sy + z2 * cy];
  const away = (FAR - (z3 + (p.z ?? 0))) / FAR;
  return { x: p.x + x3 / away, y: p.y + y2 / away, w: away };
}

const VERTEX = `#version 300 es
uniform vec4 corners[4];
uniform vec2 wide;
out vec2 at;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  at = mix(-wide, 1. + wide, k);
  gl_Position = corners[gl_VertexID];
}`;
const HEAD = `#version 300 es
precision highp float;
in vec2 at;
out vec4 color;
float edge(vec2 p, vec2 middle, vec2 half_, float round_) { vec2 q = abs(p - middle) - half_ + round_; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_; }
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;
/** Letters stay sharp, whether they get bigger or smaller. */
const SHARP = `
float near(float x) { x = abs(x); return x < 1. ? (1.5 * x - 2.5) * x * x + 1. : x < 2. ? ((-.5 * x + 2.5) * x - 4.) * x + 2. : 0.; }
vec3 look(sampler2D s, vec2 uv, vec2 step_) {
  vec2 size = vec2(textureSize(s, 0)), p = uv * size - .5, f = clamp(step_ * size, 1., 3.);
  ivec2 a = ivec2(ceil(p - 2. * f)), b = ivec2(floor(p + 2. * f)), last = ivec2(size) - 1;
  vec3 sum = vec3(0); float all = 0.;
  for (int y = a.y; y <= b.y; y++) {
    float h = near((float(y) - p.y) / f.y);
    for (int x = a.x; x <= b.x; x++) { float w = h * near((float(x) - p.x) / f.x); sum += w * texelFetch(s, clamp(ivec2(x, y), ivec2(0), last), 0).rgb; all += w; }
  }
  return clamp(sum / all, 0., 1.);
}
vec2 stepOf(vec2 uv) { return vec2(length(vec2(dFdx(uv.x), dFdy(uv.x))), length(vec2(dFdx(uv.y), dFdy(uv.y)))); }
`;
const GROUND = `${HEAD}
uniform float t;
// Big batons lie in the background. They are hardly there, and they move very slowly.
float baton(vec2 p, vec2 middle, float long_, float thick, float turn) {
  p -= middle; p = vec2(p.x * cos(turn) + p.y * sin(turn), -p.x * sin(turn) + p.y * cos(turn));
  float d = edge(p, vec2(0), vec2(long_, thick), thick), line = 1. - smoothstep(.8, 2.4, abs(d));
  float band = d < 0. ? 1. - smoothstep(.8, 2.4, abs(abs(p.x) - long_ * .27)) : 0.;
  return max(line, band) + .22 * (1. - smoothstep(-1., 1., d));
}
void main() {
  vec2 p = at * vec2(1920, 1080);
  float a = length((p - vec2(520. + 60. * sin(t * .11), 250.)) / vec2(1250, 820)), b = length((p - vec2(1650., 980. + 40. * cos(t * .09))) / vec2(1000, 700));
  vec3 c = mix(vec3(4, 33, 25), vec3(9, 52, 40), smoothstep(1.25, .2, a)) + vec3(13, 42, 33) * pow(max(0., 1. - a), 1.6) + vec3(5, 22, 17) * pow(max(0., 1. - b), 1.5);
  float art = baton(p, vec2(1610. + t * 2.2, 190.), 520., 128., -.5) + baton(p, vec2(170. + t * 1.4, 930.), 420., 104., -.5) + baton(p, vec2(1180. - t * 1.2, 1130.), 300., 74., -.5);
  c += vec3(120, 190, 160) * .034 * art;
  color = vec4(c / 255. + (noise(gl_FragCoord.xy) - .5) / 255., 1);
}`;
const SHOT = `${HEAD}${SHARP}
uniform sampler2D page;
uniform vec4 how; // zoom, x, y, blur
uniform vec2 shade; // dark, alpha
void main() {
  vec2 uv = .5 + (at - .5 - how.yz) / how.x;
  vec3 c;
  if (how.w < .5) c = look(page, uv, stepOf(uv)); else {
    c = vec3(0);
    float turn = noise(gl_FragCoord.xy) * 6.283, level = log2(max(1., how.w / 3.5));
    for (int k = 0; k < 24; k++) { float r = sqrt((float(k) + .5) / 24.) * how.w, a = turn + float(k) * 2.39996; c += textureLod(page, uv + r * vec2(cos(a), sin(a)) / vec2(1920, 1080), level).rgb; }
    c /= 24.;
  }
  c = mix(c, vec3(3, 27, 20) / 255., shade.x);
  color = vec4(c + (noise(gl_FragCoord.xy + 7.) - .5) / 255., 1) * shade.y;
}`;
const SHADOW = `${HEAD}
uniform vec2 size;
uniform vec3 how; // round, how soft, how dark
void main() {
  float d = max(0., edge(at * size, size * .5, size * .5, how.x) + how.y * .2);
  color = vec4(0, .03, .02, 1) * how.z * exp(-d * d / (2. * how.y * how.y) * 4.);
}`;
const PANE = `${HEAD}${SHARP}
uniform sampler2D page, old, bar;
uniform vec2 size;
uniform vec4 how; // bar, edge, round, fade
uniform vec4 box[4];
uniform vec3 ring[4]; // strength, drawn, how much it dims the rest
uniform vec2 shade; // dark, alpha
void main() {
  vec2 p = at * size, low = vec2(how.y, how.y + how.x), inner = size - low - how.y, uv = (p - low) / inner;
  float one = max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-4);
  vec2 s = stepOf(uv);
  vec3 c = look(page, uv, s);
  if (how.w > 0.) c = mix(c, look(old, uv, s), how.w);
  // What is in none of the boxes gets darker. Several boxes can be lit at the same time.
  float all = 0., here = 0., dim = 0.;
  for (int k = 0; k < 4; k++) if (ring[k].x > 0.) {
    all += ring[k].x; dim = ring[k].z;
    here += ring[k].x * (1. - smoothstep(0., 5., edge(p - low, box[k].xy + box[k].zw * .5, box[k].zw * .5 + 3., 16.)));
  }
  float light = 1. - dim * clamp(min(all, 1.) - here, 0., 1.);
  c = mix(vec3(3, 27, 20) / 255., c, light);
  if (how.x > 0. && p.y < how.x) { vec2 b = vec2(at.x, p.y / how.x); c = look(bar, b, stepOf(b)); c = mix(vec3(3, 27, 20) / 255., c, mix(1., light, .75)); }
  for (int k = 0; k < 4; k++) if (ring[k].x > 0.) {
    vec2 middle = box[k].xy + box[k].zw * .5, q = (p - low - middle) / (box[k].zw * .5);
    float d = edge(p - low, middle, box[k].zw * .5 + 5., 16.), turn = fract(atan(q.y, q.x) / 6.28319 + .625);
    float on = ring[k].x * smoothstep(ring[k].y + .004, ring[k].y - .004, turn * .992);
    c = mix(c, vec3(246, 194, 23) / 255., on * (1. - smoothstep(1.5 - one * .5, 1.5 + one * .5, abs(d))));
    c = mix(c, vec3(246, 194, 23) / 255., on * .3 * exp(-abs(d) / 6.) * step(1.5, abs(d)));
  }
  if (how.y > 0.) { // a phone: a dark body with a thin bright rim
    float screen = edge(p, size * .5, size * .5 - how.y, how.z - how.y), body = edge(p, size * .5, size * .5, how.z);
    vec3 metal = mix(vec3(9, 15, 13), vec3(150, 172, 163), smoothstep(-2.6, -1.2, body) * (.55 + .45 * at.x)) / 255.;
    c = mix(c, metal, smoothstep(-one * .5, one * .5, screen));
  }
  c = mix(c, vec3(3, 27, 20) / 255., shade.x);
  color = vec4(c, 1) * shade.y * (1. - smoothstep(-one * .5, one * .5, edge(p, size * .5, size * .5, how.z)));
}`;
/** The words at the top and at the bottom need something dark behind them. */
const SHADE = `${HEAD}
uniform vec2 how;
void main() {
  float y = at.y * 1080., down = smoothstep(868., 1010., y) * how.y, up = (1. - smoothstep(44., 128., y)) * how.x, a = 1. - (1. - down * .96) * (1. - up * .94);
  color = vec4(vec3(3, 26, 20) / 255. * a, a);
}`;

type Uniforms = Record<string, number | number[] | Float32Array>;

export class Painter {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs = new Map<string, { program: WebGLProgram; at: Map<string, WebGLUniformLocation | null> }>();
  /** Pictures that are on the chip, the one used last at the end. */
  private readonly textures = new Map<string, WebGLTexture>();
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" })!;
    this.gl.pixelStorei(this.gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, this.gl.NONE);
    this.gl.bindVertexArray(this.gl.createVertexArray());
    this.gl.enable(this.gl.BLEND);
    this.gl.blendFunc(this.gl.ONE, this.gl.ONE_MINUS_SRC_ALPHA);
  }

  private program(code: string) {
    const known = this.programs.get(code);
    if (known) return known;
    const { gl } = this, program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, code]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)!);
    const made = { program, at: new Map<string, WebGLUniformLocation | null>() };
    this.programs.set(code, made);
    return made;
  }

  private draw(code: string, corners: number[], values: Uniforms, pictures: Record<string, string> = {}, wide = [0, 0]) {
    const { gl } = this, { program, at } = this.program(code);
    gl.useProgram(program);
    const where = (name: string) => { if (!at.has(name)) at.set(name, gl.getUniformLocation(program, name)); return at.get(name)!; };
    gl.uniform4fv(where("corners"), corners);
    gl.uniform2fv(where("wide"), wide);
    for (const [name, v] of Object.entries(values)) {
      if (typeof v === "number") gl.uniform1f(where(name), v);
      else if (name === "box") gl.uniform4fv(where(name), v);
      else if (name === "ring") gl.uniform3fv(where(name), v);
      else [gl.uniform2fv, gl.uniform3fv, gl.uniform4fv][v.length - 2].call(gl, where(name), v);
    }
    for (const [k, [name, file]] of Object.entries(pictures).entries()) {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.get(file)!);
      gl.uniform1i(where(name), k);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private keep(name: string, source: TexImageSource) {
    const { gl } = this, texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    this.textures.set(name, texture);
    // A few are enough, because the film goes forward.
    for (const [old, t] of this.textures) { if (this.textures.size <= 10) break; gl.deleteTexture(t); this.textures.delete(old); }
  }
  /** The bar above a page, with its address. */
  private bar(address: string, width: number) {
    const board = new OffscreenCanvas(width * 2, BAR * 2), g = board.getContext("2d")!;
    g.scale(2, 2);
    g.fillStyle = "#eef2ee"; g.fillRect(0, 0, width, BAR);
    g.fillStyle = "#cfd8d2"; g.fillRect(0, BAR - 1, width, 1);
    for (const [k, c] of ["#e0685f", "#e9b73f", "#58b26b"].entries()) { g.fillStyle = c; g.beginPath(); g.arc(22 + k * 19, BAR / 2, 5.5, 0, 7); g.fill(); }
    const long = Math.min(560, width - 220);
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect((width - long) / 2, 7, long, BAR - 14, 13); g.fill();
    g.font = '560 15px "Anek Latin Variable"'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#33463d";
    g.fillText(address, width / 2, BAR / 2 + 1);
    return board;
  }

  /** Gets everything that a picture needs. */
  async load({ shots, panes }: Picture) {
    const files = [...shots.map((s) => s.file), ...panes.flatMap((p) => [p.file, ...(p.before && p.fade ? [p.before] : [])])];
    for (const file of new Set(files)) await this.fetch(file);
    for (const p of panes) if (p.bar !== undefined) {
      const name = `bar ${p.bar}`, known = this.textures.get(name);
      if (known) { this.textures.delete(name); this.textures.set(name, known); } else this.keep(name, this.bar(p.bar, p.width));
    }
  }
  private async fetch(file: string) {
    const known = this.textures.get(file);
    if (known) { this.textures.delete(file); this.textures.set(file, known); return; }
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(`There is no ${file}`);
    const picture = await createImageBitmap(await answer.blob(), { colorSpaceConversion: "none" });
    this.keep(file, picture);
    picture.close();
  }

  paint({ t, shots, panes, top, bottom }: Picture) {
    const { gl, canvas } = this, whole = [-1, 1, 0, 1, 1, 1, 0, 1, -1, -1, 0, 1, 1, -1, 0, 1];
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.draw(GROUND, whole, { t });
    for (const { file, zoom = 1, x = 0, y = 0, dark = 0, blur = 0, alpha = 1 } of shots) if (alpha > 0) this.draw(SHOT, whole, { how: [zoom, x, y, blur], shade: [dark, alpha] }, { page: file });
    for (const p of panes) {
      const { alpha = 1, dark = 0, rings = [] } = p, size = sizeOf(p), round = p.phone ? 46 : 16;
      if (alpha <= 0) continue;
      const corners = (room: number, down = 0) => [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([a, b]) => {
        const q = place(p, (a * (1 + 2 * room) - room) * size[0], (b * (1 + 2 * room) - room) * size[1] + down);
        return [(q.x / (WIDE / 2) - 1) * q.w, (1 - q.y / (HIGH / 2)) * q.w, 0, q.w];
      });
      this.draw(SHADOW, corners(0.22, 22), { size, how: [round, 64, 0.5 * alpha] }, {}, [0.22, 0.22]);
      const four = [0, 1, 2, 3].map((k) => rings[k] ?? { box: { x: 0, y: 0, width: 1, height: 1 }, strength: 0, drawn: 0 });
      this.draw(PANE, corners(0), {
        size, how: [p.bar === undefined || p.phone ? 0 : BAR, p.phone ? EDGE : 0, round, p.before ? p.fade ?? 0 : 0], shade: [dark, alpha],
        box: four.flatMap(({ box }) => [box.x, box.y, box.width, box.height]), ring: four.flatMap(({ strength, drawn }) => [strength, drawn, p.dim ?? 0.5]),
      }, { page: p.file, old: p.before && p.fade ? p.before : p.file, bar: p.bar === undefined ? p.file : `bar ${p.bar}` });
    }
    this.draw(SHADE, whole, { how: [top, bottom] });
    gl.finish();
  }
}
