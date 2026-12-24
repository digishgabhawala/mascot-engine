/**
 * How a picture is made. Steps 1 to 4 run a few times with sub-pixel shifts, larger than the
 * final size (see QUALITY in style.ts), and the results are averaged.
 *
 *  1. surfaces  -> flat colour, plus a "row" number per pixel saying which surface it is.
 *                  Pen strokes are 1-pixel lines in the same pass that also store a width.
 *  2. edges     -> every pixel where a line must start, with the line's half-width.
 *  3. spread    -> jump flooding: every pixel learns which line start covers it best.
 *  4. finish    -> pixels inside a line's half-width become ink; average down to final size.
 *
 * Widths are therefore the same all over the picture, ends and corners are always round,
 * and a line can only exist where step 2 found a visible edge.
 */

/** Largest half-width that fits in the 8-bit channel, in metres on the mascot. */
export const MAX_HALF_WIDTH = 0.03;
/** Over what distance along a line its width is evened out, in metres on the mascot. */
const EVEN_REACH = 0.012;

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`;

export const SURFACE_VERT = /* glsl */ `${HEAD}
in vec3 position;
in vec3 normal;
in float lineScale;
in float shadowMask;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
uniform float uLift;
out vec3 vNormal;
out vec3 vView;
out float vLineScale;
out float vShadowMask;
void main() {
  vLineScale = lineScale;
  vShadowMask = shadowMask;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal;
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
  if (uLift > 0.0) {
    // Only the depth moves: the shape stays exactly where it was drawn.
    vec4 near = projectionMatrix * vec4(mv.xyz * (1.0 - uLift / length(mv.xyz)), 1.0);
    gl_Position.z = near.z / near.w * gl_Position.w;
  }
}`;

export const SURFACE_FRAG = /* glsl */ `${HEAD}
in vec3 vNormal;
in vec3 vView;
in float vLineScale;
in float vShadowMask;
uniform vec3 uColor, uShade, uLight;
uniform float uShadowAt, uReceives, uOpacity, uRow, uRegion;
uniform float uShadowReach; // share of the shadow map's depth; 0 = shadows off
uniform sampler2D uShadowMap, uShadowRegions;
uniform mat4 uShadowMatrix;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outId;

// Four taps blended by position, then cut at one half: a hard but not blocky edge.
bool inCastShadow(vec3 n) {
  // A tiny lift for parts that touch. No more is needed: a region never shades itself.
  vec3 s = (uShadowMatrix * vec4(vView + (n + uLight) * 0.001, 1.0)).xyz;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return false;
  vec2 size = vec2(textureSize(uShadowMap, 0));
  float sum = 0.0, total = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec2 base = floor(s.xy * size - 0.5);
    vec2 f = s.xy * size - 0.5 - base;
    float w = max(0.0, 2.0 - abs(float(x) - f.x)) * max(0.0, 2.0 - abs(float(y) - f.y));
    ivec2 tap = ivec2(base) + ivec2(x, y);
    float d = texelFetch(uShadowMap, tap, 0).r;
    vec4 from = texelFetch(uShadowRegions, tap, 0);
    bool other = abs(from.r * 255.0 + from.g * 65280.0 - uRegion) > 0.5; // a region never shades itself
    sum += other && d < s.z && s.z - d < uShadowReach ? w : 0.0;
    total += w;
  }
  return sum > 0.5 * total;
}

void main() {
  vec3 n = normalize(vNormal);
  bool shade = !gl_FrontFacing;           // the inside of a sleeve is always in shadow
  if (uShadowAt <= -1.0) shade = false;
  else if (!shade) shade = vShadowMask > 0.5 || dot(n, uLight) < uShadowAt;
  if (!shade && uShadowReach > 0.0 && uReceives > 0.5) shade = inCastShadow(n);
  vec3 c = shade ? uShade : uColor;
  if (uOpacity < 1.0) {
    outColor = vec4(c * uOpacity, uOpacity);
    outId = vec4(0.0);
    return;
  }
  outColor = vec4(c, 1.0);
  outId = vec4(mod(uRow, 256.0) / 255.0, floor(uRow / 256.0) / 255.0, clamp(vLineScale * 0.5, 0.0, 1.0), 0.0);
}`;

/** `width` attribute: full width of the pen line in metres on the mascot. */
export const INK_VERT = /* glsl */ `${HEAD}
in vec3 position;
in vec3 normal;
in float width;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
uniform float uLift;
out float vHalf;
out float vFacing;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // A zero normal means "no side": the line shows wherever nothing stands in front of it.
  vFacing = dot(normal, normal) < 1e-6 ? 1.0 : dot(normalize(normalMatrix * normal), -normalize(mv.xyz));
  gl_Position = projectionMatrix * mv;
  vec4 near = projectionMatrix * vec4(mv.xyz * (1.0 - uLift / length(mv.xyz)), 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
  vHalf = width * 0.5;
}`;

export const INK_FRAG = /* glsl */ `${HEAD}
in float vHalf;
in float vFacing;
uniform vec3 uColor;
uniform float uRow;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outId;
void main() {
  if (vFacing < 0.0 || vHalf <= 0.00002) discard;
  outColor = vec4(uColor, 1.0);
  outId = vec4(mod(uRow, 256.0) / 255.0, floor(uRow / 256.0) / 255.0, 0.5,
    max(1.0, floor(min(vHalf / ${MAX_HALF_WIDTH}, 1.0) * 255.0 + 0.5)) / 255.0);
}`;

export const SHADOW_VERT = /* glsl */ `${HEAD}
in vec3 position;
uniform mat4 modelViewMatrix, projectionMatrix;
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const SHADOW_FRAG = /* glsl */ `${HEAD}
uniform float uRegion;
out vec4 outColor;
void main() { outColor = vec4(mod(uRegion, 256.0) / 255.0, floor(uRegion / 256.0) / 255.0, 0.0, 1.0); }`;

export const SCREEN_VERT = /* glsl */ `${HEAD}
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Table layout, one row per surface: (object, region, inside, part), (outline, edge, fold, crease), (ink rgb, seam), (lit rgb, trim width), (trim rgb, drop width), (shade rgb, takes drops). */
const TABLE = /* glsl */ `
uniform sampler2D uTable;
int rowOf(vec4 id) { return int(id.r * 255.0 + 0.5) + int(id.g * 255.0 + 0.5) * 256; }
`;

export const EDGE_FRAG = /* glsl */ `${HEAD}${TABLE}
uniform sampler2D uId, uDepth;
uniform float uNear, uFar, uFoldStart, uFoldFull, uCreaseStart, uCreaseFull, uPixelAngle, uTouch, uSwell;
uniform vec2 uAwayFromLight;
layout(location = 0) out vec4 outEdge; // row on the other side (low, high), half-width, kind: 0 = no line, 1 = centred, else see outlineKind

ivec2 size;
vec4 idAt(ivec2 p) { return texelFetch(uId, clamp(p, ivec2(0), size - 1), 0); }
float rawAt(ivec2 p) { return texelFetch(uDepth, clamp(p, ivec2(0), size - 1), 0).r; }
float metres(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }

// Share of the line that lies inside the shape it belongs to, kept clear of 0 and 1.
float outlineKind(float inside) { return 0.1 + 0.8 * inside; }

void main() {
  size = textureSize(uId, 0);
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 id = idAt(p);
  int row = rowOf(id);
  vec4 who = texelFetch(uTable, ivec2(0, row), 0);
  float seam = texelFetch(uTable, ivec2(2, row), 0).w;
  vec4 widths = texelFetch(uTable, ivec2(1, row), 0) * (seam > 0.0 ? 1.0 : id.b * 2.0);
  seam *= id.b * 2.0;
  float d = rawAt(p);
  float z = metres(d);

  float best = id.a * ${MAX_HALF_WIDTH} * 2.0;
  float kind = best > 0.0 ? 1.0 : 0.0;
  vec2 beyond = id.rg;

  for (int i = 0; i < 4; i++) {
    ivec2 o = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1);
    ivec2 q = p + o;
    if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) continue;
    vec4 idQ = idAt(q);
    int rowQ = rowOf(idQ);
    vec4 whoQ = texelFetch(uTable, ivec2(0, rowQ), 0);
    float seamQ = texelFetch(uTable, ivec2(2, rowQ), 0).w;
    vec4 widthsQ = texelFetch(uTable, ivec2(1, rowQ), 0) * (seamQ > 0.0 ? 1.0 : idQ.b * 2.0);
    seamQ *= idQ.b * 2.0;
    float dq = rawAt(q);
    float jump = metres(dq) - z;
    float swell = 1.0 + uSwell * dot(vec2(o), uAwayFromLight);

    if (whoQ.x != who.x) {
      // Two objects. The nearer one owns the outline. Where they touch, ownership may change from
      // pixel to pixel, so there the line is centred and both sides give the same result.
      if (jump < 0.0) continue;
      float apart = smoothstep(0.0, uTouch, jump);
      float w = (apart < 1.0 ? max(widths.x, widthsQ.x) : widths.x) * mix(1.0, swell, apart);
      if (w > 0.0 && (w >= best || kind == 1.0)) {
        best = max(best, w);
        kind = outlineKind(mix(0.5, who.z, apart));
        beyond = idQ.rg;
      }
      continue;
    }
    float crease = max(widths.w, widthsQ.w);
    bool plain = id.a == 0.0 && idQ.a == 0.0;
    if (crease > 0.0 && plain && i % 2 == 0 && whoQ.y == who.y && abs(jump) < uFoldStart
        && idAt(p - o) == id && idAt(q + o) == idQ) {
      // The surface runs away from us, then turns back: a valley. How sharp is it?
      float across = z * uPixelAngle;
      float down = atan(z - metres(rawAt(p - o)), across);
      float rise = atan(metres(dq) - metres(rawAt(q + o)), across);
      float w = crease * smoothstep(uCreaseStart, uCreaseFull, down + rise);
      if (w > max(best, 0.001)) { best = w; kind = 1.0; }
    }
    if (jump < 0.0) continue;

    // Same object. Depth values are straight lines across a flat surface, so continuing the
    // slope from both sides tells a real step from a surface that is merely steep.
    float slope = max(0.0, max(d - rawAt(p - o), rawAt(q + o) - dq));
    float step_ = metres(max(d, dq - slope)) - z;
    float w = step_ > uFoldStart ? widths.z * swell * smoothstep(uFoldStart, uFoldFull, step_) : 0.0;
    // A small step is still a crease, so the line does not break while a gap opens up.
    // Flat shapes and strokes are lifted by a millimetre or two; that is not a step.
    if (whoQ.y == who.y && whoQ.w != who.w) w = max(w, max(seam, seamQ));
    else if (whoQ.y == who.y) w = max(w, plain ? crease * smoothstep(0.003, 0.007, step_) : 0.0);
    else w = max(w, max(widths.y, widthsQ.y));
    if (w > best) {
      best = w;
      beyond = idQ.rg;
      // A part standing clear of what is behind it keeps its own size, like a whole object.
      kind = outlineKind(mix(0.5, who.z, smoothstep(0.0, uTouch, step_)));
    }
  }
  if (best <= 0.0) { outEdge = vec4(0.0); return; }
  outEdge = vec4(beyond, min(best * 0.5 / ${MAX_HALF_WIDTH}, 1.0), kind);
}`;

/**
 * Evens out the width along each line. Widths come from depths, pixel by pixel, and can jump where
 * a gap opens quickly; a pen swells and thins gradually. Ink strokes keep the width they were given.
 */
export const EVEN_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uId, uEdge;
uniform float uPxPerMetre;
layout(location = 0) out vec4 outEdge;
void main() {
  ivec2 size = textureSize(uEdge, 0);
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 e = texelFetch(uEdge, p, 0);
  outEdge = e;
  if (e.a == 0.0 || e.a > 0.99) return;
  vec2 owner = texelFetch(uId, p, 0).rg;
  int r = clamp(int(${EVEN_REACH} * uPxPerMetre + 0.5), 1, 24);
  vec2 sum = vec2(0.0);
  float total = 0.0;
  for (int y = -r; y <= r; y++) for (int x = -r; x <= r; x++) {
    float w = 1.0 - length(vec2(x, y)) / float(r + 1);
    ivec2 q = p + ivec2(x, y);
    if (w <= 0.0 || q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) continue;
    vec4 o = texelFetch(uEdge, q, 0);
    if (o.a == 0.0 || o.a > 0.99 || texelFetch(uId, q, 0).rg != owner) continue;
    sum += o.ba * w;
    total += w;
  }
  outEdge.ba = sum / total;
}`;

/** Signed distance from pixel p to the edge of the line that starts at s. Below zero = inked. */
const COVER = /* glsl */ `${TABLE}
uniform sampler2D uId, uDepth, uEdge;
uniform float uNear, uFar, uPxPerMetre;
const uint NONE = 65535u;
struct Pixel { ivec2 at; int row; vec3 who; float z; }; // who: object, region, part
float metres(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
vec3 whoIs(int row) { return texelFetch(uTable, ivec2(0, row), 0).xyw; }
Pixel pixelAt(ivec2 p) {
  int row = rowOf(texelFetch(uId, p, 0));
  return Pixel(p, row, whoIs(row), metres(texelFetch(uDepth, p, 0).r));
}
float cover(Pixel p, ivec2 s) {
  vec4 e = texelFetch(uEdge, s, 0);
  float half_ = e.b * ${MAX_HALF_WIDTH} * uPxPerMetre;
  vec4 from = texelFetch(uId, s, 0);
  int owner = rowOf(from);
  float z = metres(texelFetch(uDepth, s, 0).r);
  // A line may spill onto the surface it borders, and onto anything further away, but never
  // onto a third surface that stands in front of it. A flat shape and what it lies on are one surface.
  if (p.row != owner && p.row != rowOf(e) && p.z < z - (from.a > 0.0 ? 0.0 : 0.003) && (from.a > 0.0 || whoIs(owner) != p.who)) return 1e6;
  if (e.a < 0.99) {
    float inside = (e.a - 0.1) / 0.8;
    // Which side of the line are we on? Between objects that is plain; within one, the owner's
    // surface comes towards us from its edge and the other side lies further back.
    float object = whoIs(owner).x;
    bool outline = whoIs(rowOf(e)).x != object;
    bool own = object == p.who.x && (outline || p.z < z + 0.01);
    half_ = own ? half_ * 2.0 * inside - 0.5 : half_ * 2.0 * (1.0 - inside) + 0.5;
  }
  return distance(vec2(p.at), vec2(s)) - half_;
}
`;

export const SEED_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uEdge;
layout(location = 0) out uvec2 outSeed;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  outSeed = texelFetch(uEdge, p, 0).a > 0.0 ? uvec2(p) : uvec2(65535u);
}`;

export const SPREAD_FRAG = /* glsl */ `${HEAD}
precision highp usampler2D;
${COVER}
uniform usampler2D uSeeds;
uniform int uStep;
layout(location = 0) out uvec2 outSeed;
void main() {
  ivec2 size = textureSize(uSeeds, 0);
  ivec2 p = ivec2(gl_FragCoord.xy);
  Pixel here = pixelAt(p);
  uvec2 best = uvec2(NONE);
  float bestCover = 1e5;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = p + ivec2(x, y) * uStep;
    if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) continue;
    uvec2 s = texelFetch(uSeeds, q, 0).rg;
    if (s.x == NONE || s == best) continue;
    float c = cover(here, ivec2(s));
    if (c < bestCover) { bestCover = c; best = s; }
  }
  outSeed = best;
}`;

export const FINISH_FRAG = /* glsl */ `${HEAD}
precision highp usampler2D;
${COVER}
uniform usampler2D uSeeds;
uniform sampler2D uColorMap, uSum;
uniform vec3 uBackground;
uniform int uSS, uCount;
uniform vec2 uTrimFrom, uAwayFromLight;
uniform float uTrimClear, uLongestDrop;
layout(location = 0) out vec4 outColor;

// Light trim: this pixel shows its lit colour, and a short walk towards the light leaves the shape
// for something well behind it. So the strip has one width, and runs out to points at its ends.
bool inTrim(ivec2 p, int row, float width) {
  ivec2 size = textureSize(uId, 0);
  vec2 who = texelFetch(uTable, ivec2(0, row), 0).xy;
  float far = width * uPxPerMetre, z = metres(texelFetch(uDepth, p, 0).r), fall = 0.0;
  int steps = clamp(int(far / 1.5) + 1, 1, 32);
  for (int i = 1; i <= steps; i++) {
    ivec2 q = p + ivec2(floor(uTrimFrom * far * float(i) / float(steps) + 0.5));
    if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) return false;
    int rowQ = rowOf(texelFetch(uId, q, 0));
    float zq = metres(texelFetch(uDepth, q, 0).r), jump = zq - z;
    if (rowQ != row && texelFetch(uTable, ivec2(0, rowQ), 0).xy != who) return jump > uTrimClear;
    if (jump < -0.012) return false;                                      // something in front keeps the light off
    if (jump > 2.0 * uTrimClear && jump > 3.0 * max(fall, 0.004)) return true; // a real step, whose line has its full width; not merely a steep surface
    fall = jump;
    z = zq;
  }
  return false;
}

// Dropped shadow: on the way towards the light there is a part of another region just in front.
bool inDrop(ivec2 p, int row) {
  ivec2 size = textureSize(uId, 0);
  vec2 who = texelFetch(uTable, ivec2(0, row), 0).xy;
  float far = uLongestDrop * uPxPerMetre, z = metres(texelFetch(uDepth, p, 0).r);
  int steps = clamp(int(far / 1.5) + 1, 1, 40);
  for (int i = 1; i <= steps; i++) {
    float on = far * float(i) / float(steps);
    ivec2 q = p + ivec2(floor(-uAwayFromLight * on + 0.5));
    if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) return false;
    int rowQ = rowOf(texelFetch(uId, q, 0));
    if (rowQ == row) continue;
    vec2 whoQ = texelFetch(uTable, ivec2(0, rowQ), 0).xy;
    if (whoQ.x != who.x || whoQ.y == who.y) continue;
    float apart = z - metres(texelFetch(uDepth, q, 0).r);
    if (apart > -0.004 && apart < 0.12 && on <= texelFetch(uTable, ivec2(4, rowQ), 0).w * uPxPerMetre) return true;
  }
  return false;
}

void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * uSS;
  vec3 sum = vec3(0.0);
  for (int y = 0; y < uSS; y++) for (int x = 0; x < uSS; x++) {
    ivec2 p = corner + ivec2(x, y);
    vec4 c = texelFetch(uColorMap, p, 0);
    int own = rowOf(texelFetch(uId, p, 0));
    vec4 lit = texelFetch(uTable, ivec2(3, own), 0);
    if (own > 0 && all(lessThan(abs(c.rgb - lit.rgb), vec3(0.006)))) {
      vec4 shade = texelFetch(uTable, ivec2(5, own), 0);
      if (shade.a > 0.5 && uLongestDrop > 0.0 && inDrop(p, own)) c.rgb = shade.rgb;
      else if (lit.w > 0.0 && inTrim(p, own, lit.w)) c.rgb = texelFetch(uTable, ivec2(4, own), 0).rgb;
    }
    vec3 rgb = c.rgb + uBackground * (1.0 - c.a);
    uvec2 s = texelFetch(uSeeds, p, 0).rg;
    if (s.x != NONE) {
      float a = clamp(0.5 - cover(pixelAt(p), ivec2(s)), 0.0, 1.0);
      int row = rowOf(texelFetch(uId, ivec2(s), 0));
      rgb = mix(rgb, texelFetch(uTable, ivec2(2, row), 0).rgb, a);
    }
    sum += rgb;
  }
  vec3 before = uCount == 0 ? vec3(0.0) : texelFetch(uSum, ivec2(gl_FragCoord.xy), 0).rgb;
  outColor = vec4(before + sum / float(uSS * uSS), 1.0);
}`;

export const AVERAGE_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uSum;
uniform int uCount;
layout(location = 0) out vec4 outColor;
void main() { outColor = vec4(texelFetch(uSum, ivec2(gl_FragCoord.xy), 0).rgb / float(uCount), 1.0); }`;
