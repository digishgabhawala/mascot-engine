/**
 * How a picture is made. Every step runs at `supersample` times the final size.
 *
 *  1. surfaces  -> flat colour, plus a "row" number per pixel saying which surface it is.
 *                  Pen strokes are 1-pixel lines in the same pass that also store a width.
 *  2. edges     -> every pixel where a line must start, with the line's half-width.
 *  3. spread    -> jump flooding: every pixel learns which line start covers it best.
 *  4. finish    -> pixels inside a line's half-width become ink; average down to final size.
 *
 * Widths are therefore exact in screen pixels, ends and corners are always round,
 * and a line can only exist where step 2 found a visible edge.
 */

/** Largest half-width that fits in the 8-bit channel, in reference pixels. */
export const MAX_HALF_WIDTH = 24;

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`;

export const SURFACE_VERT = /* glsl */ `${HEAD}
in vec3 position;
in vec3 normal;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
uniform float uLift;
out vec3 vNormal;
out vec3 vView;
void main() {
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
uniform vec3 uColor, uShade, uLight;
uniform float uShadowAt, uReceives, uOpacity, uRow;
uniform float uShadowOn;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outId;

// Four taps blended by position, then cut at one half: a hard but not blocky edge.
bool inCastShadow(vec3 n) {
  vec3 s = (uShadowMatrix * vec4(vView + n * 0.006, 1.0)).xyz;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return false;
  vec2 size = vec2(textureSize(uShadowMap, 0));
  float sum = 0.0, total = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec2 base = floor(s.xy * size - 0.5);
    vec2 f = s.xy * size - 0.5 - base;
    float w = max(0.0, 2.0 - abs(float(x) - f.x)) * max(0.0, 2.0 - abs(float(y) - f.y));
    float d = texelFetch(uShadowMap, ivec2(base) + ivec2(x, y), 0).r;
    sum += w * step(d, s.z);
    total += w;
  }
  return sum > 0.5 * total;
}

void main() {
  vec3 n = normalize(vNormal);
  bool shade = !gl_FrontFacing;           // the inside of a sleeve is always in shadow
  if (uShadowAt <= -1.0) shade = false;
  else if (!shade) shade = dot(n, uLight) < uShadowAt;
  if (!shade && uShadowOn > 0.5 && uReceives > 0.5) shade = inCastShadow(n);
  vec3 c = shade ? uShade : uColor;
  if (uOpacity < 1.0) {
    outColor = vec4(c * uOpacity, uOpacity);
    outId = vec4(0.0);
    return;
  }
  outColor = vec4(c, 1.0);
  outId = vec4(mod(uRow, 256.0) / 255.0, floor(uRow / 256.0) / 255.0, 0.0, 0.0);
}`;

/** `width` attribute: above zero = screen pixels at reference size; below zero = metres on the model. */
export const INK_VERT = /* glsl */ `${HEAD}
in vec3 position;
in vec3 normal;
in float width;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
uniform float uLift, uPxPerRef, uViewportH;
out float vHalf;
out float vFacing;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFacing = dot(normalize(normalMatrix * normal), -normalize(mv.xyz));
  gl_Position = projectionMatrix * mv;
  vec4 near = projectionMatrix * vec4(mv.xyz * (1.0 - uLift / length(mv.xyz)), 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
  vHalf = width >= 0.0 ? width * 0.5
    : -width * 0.5 * projectionMatrix[1][1] * uViewportH * 0.5 / gl_Position.w / uPxPerRef;
}`;

export const INK_FRAG = /* glsl */ `${HEAD}
in float vHalf;
in float vFacing;
uniform vec3 uColor;
uniform float uRow;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outId;
void main() {
  if (vFacing < 0.0 || vHalf <= 0.01) discard;
  outColor = vec4(uColor, 1.0);
  outId = vec4(mod(uRow, 256.0) / 255.0, floor(uRow / 256.0) / 255.0, 0.0,
    max(1.0, floor(min(vHalf / ${MAX_HALF_WIDTH.toFixed(1)}, 1.0) * 255.0 + 0.5)) / 255.0);
}`;

export const SHADOW_VERT = /* glsl */ `${HEAD}
in vec3 position;
uniform mat4 modelViewMatrix, projectionMatrix;
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const SHADOW_FRAG = /* glsl */ `${HEAD}
out vec4 outColor;
void main() { outColor = vec4(1.0); }`;

export const SCREEN_VERT = /* glsl */ `${HEAD}
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Table layout, one row per surface: (object, region, priority, -), (outline, edge, fold, crease), (ink rgb, -). */
const TABLE = /* glsl */ `
uniform sampler2D uTable;
int rowOf(vec4 id) { return int(id.r * 255.0 + 0.5) + int(id.g * 255.0 + 0.5) * 256; }
`;

export const EDGE_FRAG = /* glsl */ `${HEAD}${TABLE}
uniform sampler2D uId, uDepth;
uniform float uNear, uFar, uFoldStart, uFoldFull, uCreaseStart, uCreaseFull, uPixelAngle;
layout(location = 0) out vec4 outEdge; // row low, row high, half-width, kind (1 outline, 2 inner)

ivec2 size;
vec4 idAt(ivec2 p) { return texelFetch(uId, clamp(p, ivec2(0), size - 1), 0); }
float rawAt(ivec2 p) { return texelFetch(uDepth, clamp(p, ivec2(0), size - 1), 0).r; }
float metres(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }

void main() {
  size = textureSize(uId, 0);
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 id = idAt(p);
  int row = rowOf(id);
  vec4 who = texelFetch(uTable, ivec2(0, row), 0);
  vec4 widths = texelFetch(uTable, ivec2(1, row), 0);
  float d = rawAt(p);
  float z = metres(d);

  float best = id.a * ${MAX_HALF_WIDTH.toFixed(1)} * 2.0;
  float kind = best > 0.0 ? 2.0 : 0.0;

  for (int i = 0; i < 4; i++) {
    ivec2 o = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1);
    ivec2 q = p + o;
    if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) continue;
    int rowQ = rowOf(idAt(q));
    vec4 whoQ = texelFetch(uTable, ivec2(0, rowQ), 0);
    float dq = rawAt(q);
    float jump = metres(dq) - z;

    if (whoQ.x != who.x) {
      // Two objects. The nearer one owns the outline; where they touch, priority decides,
      // so the owner does not flicker from pixel to pixel along a contact line.
      bool mine = abs(jump) > 0.04 ? jump > 0.0 : who.z > whoQ.z;
      if (mine && widths.x > 0.0) {
        best = max(best, widths.x);
        kind = 1.0;
      }
      continue;
    }
    if (widths.w > 0.0 && i % 2 == 0 && whoQ.y == who.y && abs(jump) < uFoldStart
        && rowOf(idAt(p - o)) == row && rowOf(idAt(q + o)) == rowQ) {
      // The surface runs away from us, then turns back: a valley. How sharp is it?
      float across = z * uPixelAngle;
      float down = atan(z - metres(rawAt(p - o)), across);
      float rise = atan(metres(dq) - metres(rawAt(q + o)), across);
      float w = widths.w * smoothstep(uCreaseStart, uCreaseFull, down + rise);
      if (w > best) { best = w; if (kind == 0.0) kind = 2.0; }
    }
    if (jump < 0.0) continue;

    // Same object. Depth values are straight lines across a flat surface, so continuing the
    // slope from both sides tells a real step from a surface that is merely steep.
    float slope = max(0.0, max(d - rawAt(p - o), rawAt(q + o) - dq));
    float step_ = metres(max(d, dq - slope)) - z;
    float w = step_ > uFoldStart ? widths.z * smoothstep(uFoldStart, uFoldFull, step_) : 0.0;
    if (whoQ.y != who.y) w = max(w, max(widths.y, texelFetch(uTable, ivec2(1, rowQ), 0).y));
    if (w > best) {
      best = w;
      if (kind == 0.0) kind = 2.0;
    }
  }
  if (best <= 0.0) { outEdge = vec4(0.0); return; }
  outEdge = vec4(id.rg, min(best * 0.5 / ${MAX_HALF_WIDTH.toFixed(1)}, 1.0), kind / 255.0);
}`;

/** Signed distance from pixel p to the edge of the line that starts at s. Below zero = inked. */
const COVER = /* glsl */ `${TABLE}
uniform sampler2D uId, uDepth, uEdge;
uniform float uNear, uFar, uPxPerRef, uInside;
const uint NONE = 65535u;
float metres(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
float cover(ivec2 p, ivec2 s, float object, float z) {
  vec4 e = texelFetch(uEdge, s, 0);
  float half_ = e.b * ${MAX_HALF_WIDTH.toFixed(1)} * uPxPerRef;
  if (e.a * 255.0 < 1.5) {
    float owner = texelFetch(uTable, ivec2(0, rowOf(e)), 0).x;
    if (owner == object) half_ = half_ * 2.0 * uInside - 0.5;
    else {
      // Never draw over something that stands in front of the line's owner.
      if (z < metres(texelFetch(uDepth, s, 0).r) - 0.04) return 1e6;
      half_ = half_ * 2.0 * (1.0 - uInside) + 0.5;
    }
  }
  return distance(vec2(p), vec2(s)) - half_;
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
  float object = texelFetch(uTable, ivec2(0, rowOf(texelFetch(uId, p, 0))), 0).x;
  float z = metres(texelFetch(uDepth, p, 0).r);
  uvec2 best = uvec2(NONE);
  float bestCover = 1e5;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = p + ivec2(x, y) * uStep;
    if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) continue;
    uvec2 s = texelFetch(uSeeds, q, 0).rg;
    if (s.x == NONE || s == best) continue;
    float c = cover(p, ivec2(s), object, z);
    if (c < bestCover) { bestCover = c; best = s; }
  }
  outSeed = best;
}`;

export const FINISH_FRAG = /* glsl */ `${HEAD}
precision highp usampler2D;
${COVER}
uniform usampler2D uSeeds;
uniform sampler2D uColorMap;
uniform vec3 uBackground;
uniform int uSS;
layout(location = 0) out vec4 outColor;
void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * uSS;
  vec3 sum = vec3(0.0);
  for (int y = 0; y < uSS; y++) for (int x = 0; x < uSS; x++) {
    ivec2 p = corner + ivec2(x, y);
    vec4 c = texelFetch(uColorMap, p, 0);
    vec3 rgb = c.rgb + uBackground * (1.0 - c.a);
    uvec2 s = texelFetch(uSeeds, p, 0).rg;
    if (s.x != NONE) {
      float object = texelFetch(uTable, ivec2(0, rowOf(texelFetch(uId, p, 0))), 0).x;
      float a = clamp(0.5 - cover(p, ivec2(s), object, metres(texelFetch(uDepth, p, 0).r)), 0.0, 1.0);
      int row = rowOf(texelFetch(uEdge, ivec2(s), 0));
      rgb = mix(rgb, texelFetch(uTable, ivec2(2, row), 0).rgb, a);
    }
    sum += rgb;
  }
  outColor = vec4(sum / float(uSS * uSS), 1.0);
}`;
