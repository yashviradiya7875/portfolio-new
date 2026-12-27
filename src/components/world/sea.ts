/**
 * THE SEA
 *
 * An evening at the water, drawn point by point. The surface is a sum of real
 * waves, short ones and long ones, each as fast as water lets it be. Waves too
 * small for a pixel do not flicker, they widen the glitter of the sun instead.
 * `uDay` runs from a low sun (0) to the first stars (1).
 */
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uTime, uDay;
out vec4 color;

/** Height of the horizon on the screen, length of the lens, height of the eye in metres. */
const float HORIZON = 0.37, LENS = 1.3, EYE = 1.7;
const int WAVES = 28;

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p, int octaves) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < octaves; i++) {
    sum += noise(p) * size;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    size *= 0.5;
  }
  return sum;
}
vec3 sunAt() { return normalize(vec3(0.0, mix(0.068, -0.075, uDay), 1.0)); }

vec3 sky(vec3 d, vec3 sun, int octaves) {
  float up = max(d.y, 0.0);
  float side = max(dot(normalize(d.xz), normalize(sun.xz)), 0.0);
  float near = pow(side, 5.0);
  float late = smoothstep(0.15, 1.0, uDay);
  vec3 low = mix(mix(vec3(0.30, 0.145, 0.115), vec3(0.86, 0.33, 0.085), near), mix(vec3(0.050, 0.032, 0.045), vec3(0.34, 0.11, 0.055), near), late);
  vec3 middle = mix(vec3(0.150, 0.092, 0.104), vec3(0.036, 0.029, 0.052), late);
  vec3 high = mix(vec3(0.034, 0.040, 0.066), vec3(0.0035, 0.005, 0.012), late);
  vec3 c = mix(low, middle, 1.0 - exp(-up * 8.5));
  c = mix(c, high, 1.0 - exp(-up * up * 11.0 - up * 0.9));
  // Light scattered around the sun, flattened by the air above the water
  float away = acos(clamp(dot(d, sun), -1.0, 1.0));
  vec3 warm = mix(vec3(1.0, 0.44, 0.12), vec3(0.9, 0.22, 0.07), uDay);
  c += warm * (0.40 * exp(-away * 7.0) + 0.8 * exp(-away * 30.0)) * (1.0 - late * 0.86);
  if (octaves > 0) {
    // High thin clouds, drawn out by the wind and lit from below
    vec2 p = d.xz / (up + 0.10);
    p = vec2(p.x * 0.42 + p.y * 0.10, p.y * 1.05) + vec2(uTime * 0.0035, 3.0);
    float veil = cloud(p * vec2(0.8, 1.0) + 0.6 * noise(p * 0.7), octaves);
    float much = smoothstep(0.47, 0.80, veil) * smoothstep(0.012, 0.11, up);
    vec3 lit = mix(vec3(0.72, 0.29, 0.14) * (0.55 + 0.9 * exp(-away * 3.0)), vec3(0.17, 0.065, 0.075), late);
    vec3 shade = mix(vec3(0.115, 0.075, 0.090), vec3(0.020, 0.018, 0.034), late);
    c = mix(c, mix(lit, shade, smoothstep(0.58, 0.92, veil)), much * 0.62);
  }
  return c;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float aspect = uSize.x / uSize.y;
  vec3 d = normalize(vec3((uv.x - 0.5) * aspect, uv.y - HORIZON, LENS));
  vec3 sun = sunAt();
  float shine = smoothstep(-0.03, 0.03, sun.y);
  vec3 c;
  if (d.y > 0.0) {
    c = sky(d, sun, 5);
    // The sun, a little flattened as it touches the water
    vec2 off = vec2(d.x / d.z - sun.x / sun.z, (d.y / d.z - sun.y / sun.z) * 1.08);
    float disc = smoothstep(0.0315, 0.0285, length(off));
    c = mix(c, vec3(3.4, 1.55, 0.46) * mix(0.72, 1.0, smoothstep(-0.03, 0.03, off.y)), disc * mix(0.4, 1.0, shine));
    // Stars
    float dark = smoothstep(0.62, 1.0, uDay);
    if (dark > 0.0) {
      vec2 q = d.xy / d.z * 95.0, cell = floor(q);
      float own = hash(cell + 11.0);
      vec2 at = 0.2 + 0.6 * vec2(hash(cell + 3.0), hash(cell + 5.0));
      float point = smoothstep(0.10, 0.0, length(fract(q) - at));
      c += vec3(0.8, 0.86, 1.0) * point * step(0.952, own) * (own - 0.94) * 11.0 * dark
        * smoothstep(0.08, 0.34, d.y) * (0.75 + 0.25 * sin(uTime * (0.6 + own) + own * 90.0));
    }
    // Land, far away in the haze
    float x = d.x / d.z;
    float land = max(0.030 * smoothstep(-0.16, -0.75, x), 0.017 * smoothstep(0.34, 1.0, x));
    land *= 0.55 + 0.75 * cloud(vec2(x * 9.0, 2.0), 4);
    float edge = smoothstep(1.4 / (uSize.y * LENS), 0.0, d.y / d.z - land);
    c = mix(c, c * vec3(0.30, 0.31, 0.40) + vec3(0.012, 0.010, 0.014) * (1.0 - uDay), edge * step(0.0005, land));
  } else {
    float far = min(EYE / max(-d.y, 1e-5), 9000.0);
    vec2 p = d.xz * far;
    float pixel = 1.0 / (uSize.y * LENS);
    // What one pixel covers, along the view and across it
    vec2 foot = vec2(far, far * far / EYE) * pixel;
    // Wind touches the water in patches.
    float wind = 0.62 + 0.76 * noise(p * vec2(0.030, 0.045) + vec2(uTime * 0.03, uTime * 0.05));
    wind *= 0.85 + 0.3 * noise(p * vec2(0.0035, 0.009) + 4.0);
    vec2 slope = vec2(0.0);
    float rest = 0.00035, length_ = 0.17;
    for (int i = 0; i < WAVES; i++) {
      float n = float(i);
      float turn = (fract(n * 0.61803 + 0.13) - 0.5) * mix(3.0, 1.0, n / float(WAVES));
      vec2 way = vec2(sin(turn), -cos(turn));
      float k = 6.28318 / length_;
      float steep = 0.029 * wind * mix(1.0, 0.8, smoothstep(12.0, 27.0, n));
      float seen = exp(-0.4 * pow(k * dot(abs(way), foot), 2.0));
      float phase = k * dot(way, p) - sqrt(9.81 * k) * uTime * 0.72 + n * n * 1.7;
      // Crests are a little sharper than troughs.
      slope += way * steep * seen * (cos(phase) - 0.22 * sin(2.0 * phase));
      rest += steep * steep * 0.5 * (1.0 - seen * seen);
      length_ *= 1.187;
    }
    float rough = sqrt(rest);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    float facing = max(dot(-d, n), 0.0);
    float mirror = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.69 * rough)) / (1.0 + 22.7 * pow(rough, 1.5));
    vec3 r = reflect(d, n);
    // Of the small waves we mostly see the sides that lean towards us.
    r.y = abs(r.y) + rough * 1.1;
    c = sky(normalize(r), sun, 2) * mirror;
    vec3 deep = mix(vec3(0.010, 0.017, 0.021), vec3(0.0016, 0.0032, 0.0058), smoothstep(0.1, 1.0, uDay));
    c += deep * (1.0 - mirror) * (1.0 + 5.0 * max(dot(slope, vec2(0.0, 1.0)), 0.0));
    // The path of the sun: how many waves lean just right to show it
    vec3 half_ = normalize(sun - d);
    vec2 miss = -half_.xz / half_.y - slope;
    float hit = exp(-dot(miss, miss) / (2.0 * rest)) / (6.28318 * rest);
    c += vec3(1.0, 0.47, 0.17) * min(hit * mirror * 0.085, 3.2) * shine;
    c = mix(c, sky(vec3(d.x, 0.004, d.z), sun, 0), 1.0 - exp(-far / 2600.0));
  }
  // Film
  vec2 q = uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.55;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  color = vec4(pow(c, vec3(0.4545)) + (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.014, 1.0);
}`;

export type Sea = {
  draw(time: number, day: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
};

/** Returns null where the sea cannot be drawn. The picture below it stays then. */
export async function createSea(canvas: HTMLCanvasElement): Promise<Sea | null> {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    // The same graphics unit as the large scene. Two of them would copy pictures back and forth.
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  // The driver works on its own; asking too early would hold up the page.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))
    await new Promise((resolve) => setTimeout(resolve, 30));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const [size, time, day] = ["uSize", "uTime", "uDay"].map((name) => gl.getUniformLocation(program, name));
  return {
    draw(t, d) {
      gl.uniform1f(time, t);
      gl.uniform1f(day, d);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    resize(w, h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, w, h);
    },
    dispose() {
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
