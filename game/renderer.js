// Golden-Hour v2 WebGL2 3D Renderer for Coral Keys Rally.
// Features violet-coral-gold sunset sky dome with low sun & volumetric god rays,
// blazing molten-gold ocean reflection over deep turquoise shoals, warm sunset
// rim-lit PBR-style meshes, dynamic contrail ribbons, and additive glow particles.

import { m4Identity, m4Mul } from './math.js';

const SKY_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.9999, 1.0);
}
`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uMood; // 0 = golden-hour sunset, 1 = tropical storm, 2 = deep twilight
out vec4 outColor;

void main() {
  vec4 clip = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 world = uInvVP * clip;
  vec3 dir = normalize(world.xyz / world.w - uCamPos);
  vec3 sun = normalize(uSunDir);

  float y = clamp(dir.y, -0.15, 1.0);
  float sunDot = max(dot(dir, sun), 0.0);

  // Golden-hour sunset palette: violet-indigo zenith -> dusty rose -> apricot-orange -> molten gold horizon
  vec3 zenithGold  = vec3(0.24, 0.31, 0.57);
  vec3 upperRose   = vec3(0.64, 0.39, 0.56);
  vec3 midCoral    = vec3(0.96, 0.53, 0.39);
  vec3 horizonGold = vec3(1.00, 0.78, 0.44);

  // Storm & twilight shifts for Storm Run / Night Lamps missions
  if (uMood > 0.5 && uMood < 1.5) {
    zenithGold  = vec3(0.16, 0.24, 0.36);
    upperRose   = vec3(0.32, 0.39, 0.48);
    midCoral    = vec3(0.56, 0.52, 0.49);
    horizonGold = vec3(0.76, 0.64, 0.48);
  } else if (uMood >= 1.5) {
    zenithGold  = vec3(0.06, 0.09, 0.24);
    upperRose   = vec3(0.22, 0.14, 0.36);
    midCoral    = vec3(0.58, 0.25, 0.34);
    horizonGold = vec3(0.86, 0.44, 0.28);
  }

  vec3 col = mix(horizonGold, midCoral, smoothstep(-0.02, 0.15, y));
  col = mix(col, upperRose, smoothstep(0.11, 0.36, y));
  col = mix(col, zenithGold, smoothstep(0.30, 0.76, y));

  // Directional solar atmospheric warmth around the low setting sun
  float sunAzGlow = pow(sunDot, 3.0) * smoothstep(0.52, -0.05, y);
  col += vec3(1.0, 0.62, 0.24) * sunAzGlow * 0.46;

  // Volumetric diagonal god rays fanning out from the low sun
  vec3 rightAxis = normalize(cross(vec3(0.0, 1.0, 0.0), sun));
  vec3 upAxis = cross(sun, rightAxis);
  vec2 sunRel = vec2(dot(dir, rightAxis), dot(dir, upAxis));
  float rayAngle = atan(sunRel.y, sunRel.x);
  float rayBand1 = sin(rayAngle * 11.0 + 0.6) * 0.5 + 0.5;
  float rayBand2 = sin(rayAngle * 23.0 - 1.4 + uTime * 0.04) * 0.5 + 0.5;
  float rays = pow(rayBand1 * 0.65 + rayBand2 * 0.35, 2.2);
  float rayMask = pow(sunDot, 4.5) * smoothstep(-0.04, 0.08, y) * smoothstep(0.65, 0.05, y);
  col += vec3(1.0, 0.84, 0.52) * rays * rayMask * 0.58;

  // Intense solar halo + crisp incandescent sun disc
  col += vec3(1.0, 0.86, 0.54) * pow(sunDot, 22.0) * 0.52;
  col += vec3(1.0, 0.96, 0.80) * pow(sunDot, 220.0) * 1.15;
  col += vec3(1.0, 0.99, 0.92) * smoothstep(0.9983, 0.9994, sunDot) * 1.85;

  // Subtle horizon mist band
  float hzHaze = exp(-abs(y) * 16.0);
  col = mix(col, mix(horizonGold, vec3(1.0, 0.90, 0.68), sunDot), hzHaze * 0.38);

  // Gentle ACES-inspired filmic curve
  col = (col * (2.35 * col + 0.04)) / (col * (2.25 * col + 0.58) + 0.14);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const LIT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in vec2 aMat;

uniform mat4 uModel;
uniform mat4 uVP;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out vec2 vMat;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNorm);
  vColor = aCol;
  vMat = aMat;
  gl_Position = uVP * wp;
}
`;

const LIT_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in vec2 vMat;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform vec3 uFogSunColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uShadowPlane;
uniform vec3 uPlanePos;
uniform float uGhostMode;

out vec4 outColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  float rough = clamp(vMat.x, 0.05, 1.0);
  float metal = clamp(vMat.y, 0.0, 1.0);

  // Translucent holographic cyan ghost rival plane shading
  if (uGhostMode > 0.5) {
    float fres = pow(1.0 - abs(dot(N, V)), 2.2);
    vec3 core = vec3(0.32, 0.86, 1.0);
    vec3 edge = vec3(0.82, 0.98, 1.0);
    float scan = 0.85 + 0.15 * sin(vWorldPos.y * 5.0 + vWorldPos.x * 2.0);
    vec3 gCol = mix(core, edge, fres) * scan + uEmissive;
    float gAlpha = clamp(uAlpha * (0.48 + fres * 0.95), 0.16, 0.92);
    outColor = vec4(gCol, gAlpha);
    return;
  }

  // Warm golden-hour sunlight + cool violet-blue sky fill + warm amber under-bounce
  float ndl = dot(N, L);
  float wrapDiff = clamp((ndl + 0.30) / 1.30, 0.0, 1.0);
  float crispDiff = max(ndl, 0.0);
  float diff = mix(wrapDiff, crispDiff, 0.62);

  float hemi = N.y * 0.5 + 0.5;
  vec3 skyFill = vec3(0.46, 0.44, 0.68);
  vec3 seaBounce = vec3(0.48, 0.36, 0.30);
  vec3 ambient = mix(seaBounce, skyFill, hemi) * 0.60;

  // Blinn-Phong specular for clearcoat aircraft lacquer, glass canopy, and 24k gold rings
  float shininess = mix(170.0, 12.0, rough * rough);
  float specPow = pow(max(dot(N, H), 0.0), shininess);
  vec3 specTint = mix(vec3(1.0, 0.88, 0.64), vColor * 1.2 + vec3(0.28, 0.22, 0.10), metal);
  float specStrength = mix(0.75, 0.05, rough) + metal * 0.82;
  vec3 spec = specTint * specPow * specStrength;

  // Golden-hour rim backlight catching aircraft wing edges, canopy, and clouds
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
  float backSun = pow(max(dot(-V, L), 0.0), 2.0) * 0.65 + 0.35;
  vec3 rimCol = mix(vec3(0.95, 0.62, 0.54), vec3(1.0, 0.84, 0.42), backSun);
  vec3 rim = rimCol * fresnel * (1.0 - rough * 0.68) * (0.42 + metal * 0.48);

  float groundAo = smoothstep(-2.0, 5.0, vWorldPos.y) * 0.14 + 0.86;

  // Soft projected contact shadow of the aircraft onto terrain/runway
  float shadowMask = 1.0;
  if (uShadowPlane > 0.5) {
    float dy = uPlanePos.y - vWorldPos.y;
    if (dy > 0.0 && dy < 75.0) {
      vec2 d = vWorldPos.xz - uPlanePos.xz;
      float r = length(d);
      float rad = 6.5 + dy * 0.14;
      float s = smoothstep(rad, rad * 0.2, r) * smoothstep(75.0, 2.0, dy);
      shadowMask = 1.0 - s * 0.42;
    }
  }

  vec3 sunColor = vec3(1.26, 0.86, 0.54);
  vec3 lit = vColor * (ambient + sunColor * diff * 0.96 * shadowMask) * groundAo + spec * shadowMask + rim + uEmissive;

  // Golden aerial perspective warming toward the low sun
  float dist = length(uCamPos - vWorldPos);
  float fogT = smoothstep(uFogStart, uFogEnd, dist);
  float sunAlign = pow(max(dot(-V, L), 0.0), 2.5);
  vec3 dynamicFog = mix(uFogColor, uFogSunColor, sunAlign * 0.78);
  vec3 col = mix(lit, dynamicFog, fogT * 0.86);

  // Filmic tone curve preserving fiery lacquer reds, 24k gold, and warm sunset contrast
  col = (col * (2.48 * col + 0.03)) / (col * (2.38 * col + 0.58) + 0.14);
  col = clamp(col, 0.0, 1.0);
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.15);

  outColor = vec4(col, uAlpha);
}
`;

const OCEAN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aDepth;

uniform mat4 uVP;
uniform float uTime;

out vec3 vWorldPos;
out float vDepth;

void main() {
  vec3 p = aPos;
  float w1 = sin(p.x * 0.048 + uTime * 1.45) * cos(p.z * 0.041 + uTime * 1.15);
  float w2 = sin((p.x + p.z) * 0.095 - uTime * 1.9);
  p.y += (w1 * 0.24 + w2 * 0.11) * smoothstep(0.02, 0.35, aDepth);
  vWorldPos = p;
  vDepth = aDepth;
  gl_Position = uVP * vec4(p, 1.0);
}
`;

const OCEAN_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in float vDepth;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform vec3 uFogSunColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uTime;
uniform vec3 uPlanePos;

out vec4 outColor;

float waveHeight(vec2 p, float t) {
  float h = 0.0;
  h += sin(p.x * 0.19 + t * 1.65 + sin(p.y * 0.12)) * 0.34;
  h += sin(p.y * 0.25 - t * 1.35 + p.x * 0.10) * 0.28;
  h += sin((p.x * 0.46 - p.y * 0.41) + t * 2.5) * 0.16;
  h += sin((p.x * 0.92 + p.y * 0.78) - t * 3.2) * 0.08;
  return h;
}

void main() {
  vec2 p = vWorldPos.xz;
  float eps = 0.62;
  float h0 = waveHeight(p, uTime);
  float hx = waveHeight(p + vec2(eps, 0.0), uTime);
  float hz = waveHeight(p + vec2(0.0, eps), uTime);
  vec3 N = normalize(vec3((h0 - hx) * 0.46, 1.0, (h0 - hz) * 0.46));

  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  // Rich teal-turquoise tropical water shaded by golden hour
  vec3 sandGlow     = vec3(0.32, 0.76, 0.74);
  vec3 turquoise    = vec3(0.05, 0.46, 0.56);
  vec3 deepTeal     = vec3(0.03, 0.28, 0.42);
  vec3 oceanShadow  = vec3(0.03, 0.16, 0.31);

  float shoalNoise = sin(p.x * 0.025) * cos(p.y * 0.022) * 0.5 + 0.5;
  float d = clamp(vDepth + (shoalNoise - 0.5) * 0.11, 0.0, 1.0);

  vec3 waterCol = mix(sandGlow, turquoise, smoothstep(0.0, 0.26, d));
  waterCol = mix(waterCol, deepTeal, smoothstep(0.24, 0.64, d));
  waterCol = mix(waterCol, oceanShadow, smoothstep(0.60, 0.98, d));

  // Sunset sky fresnel reflection (warm rose-apricot away from sun, gold near sun)
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
  float sunAlign = max(dot(-V, L), 0.0);
  vec3 skyRefl = mix(vec3(0.68, 0.44, 0.54), vec3(1.0, 0.76, 0.40), pow(sunAlign, 1.6));
  waterCol = mix(waterCol, skyRefl, fresnel * 0.58);

  // Blazing golden sun-path reflection shimmering across waves!
  vec3 R = reflect(-V, N);
  float rDotL = max(dot(R, L), 0.0);
  float sunPathBroad = pow(rDotL, 14.0) * 0.72;
  float sunPathGlitter = pow(rDotL, 95.0) * 2.15;
  float specCrisp = pow(max(dot(N, H), 0.0), 220.0) * 2.4;
  vec3 goldRefl = vec3(1.0, 0.76, 0.32) * sunPathBroad + vec3(1.0, 0.94, 0.70) * (sunPathGlitter + specCrisp);

  // Warm-lit frothy surf foam hugging shallow coastlines & headland rocks
  float surfWave = sin(vDepth * 52.0 - uTime * 2.8 + h0 * 2.0);
  float shoreFoam = smoothstep(0.11, 0.015, vDepth) * (0.62 + 0.38 * smoothstep(-0.2, 0.7, surfWave));
  float outerRipple = smoothstep(0.18, 0.08, vDepth) * smoothstep(0.42, 0.88, surfWave) * 0.45;
  float foam = clamp(shoreFoam + outerRipple, 0.0, 0.94);

  // Soft aircraft shadow over turquoise bay
  float dy = uPlanePos.y;
  float shadow = 1.0;
  if (dy > 0.0 && dy < 90.0) {
    float r = length(p - uPlanePos.xz);
    float rad = 6.0 + dy * 0.14;
    shadow = 1.0 - smoothstep(rad, rad * 0.2, r) * smoothstep(90.0, 4.0, dy) * 0.32;
  }

  vec3 lit = waterCol * shadow + goldRefl;
  vec3 foamCol = mix(vec3(0.96, 0.92, 0.88), vec3(1.0, 0.92, 0.76), sunAlign * 0.6);
  lit = mix(lit, foamCol, foam);

  float dist = length(uCamPos - vWorldPos);
  float fogT = smoothstep(uFogStart, uFogEnd, dist);
  vec3 dynamicFog = mix(uFogColor, uFogSunColor, pow(sunAlign, 2.2) * 0.85);
  vec3 col = mix(lit, dynamicFog, fogT * 0.90);

  col = (col * (2.42 * col + 0.03)) / (col * (2.32 * col + 0.58) + 0.14);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const RIBBON_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;

uniform mat4 uVP;
out vec4 vCol;

void main() {
  vCol = aCol;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const RIBBON_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 outColor;

void main() {
  outColor = vCol;
}
`;

const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
layout(location = 2) in float aSize;

uniform mat4 uVP;
uniform float uViewportH;

out vec4 vCol;

void main() {
  vCol = aCol;
  vec4 clip = uVP * vec4(aPos, 1.0);
  gl_Position = clip;
  float dist = max(clip.w, 1.0);
  gl_PointSize = clamp((aSize * uViewportH) / dist, 2.0, 84.0);
}
`;

const PARTICLE_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 4.5);
  float halo = pow(1.0 - r2, 2.0);
  float a = (core * 0.85 + halo * 0.45) * vCol.a;
  outColor = vec4(vCol.rgb * (1.0 + core * 0.65), a);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile error');
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || 'Program link error');
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

function invertMat4(m) {
  const inv = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return m4Identity();
  det = 1 / det;

  inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return inv;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;

    this.skyProg = linkProgram(gl, SKY_VS, SKY_FS);
    this.litProg = linkProgram(gl, LIT_VS, LIT_FS);
    this.oceanProg = linkProgram(gl, OCEAN_VS, OCEAN_FS);
    this.ribbonProg = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    this.partProg = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);

    this.skyVao = gl.createVertexArray();

    // Dynamic triangle ribbon buffer for sweeping white contrails & cyan ghost slipstreams
    this.ribbonVao = gl.createVertexArray();
    this.ribbonVbo = gl.createBuffer();
    this.ribbonMaxVerts = 3600;
    this.ribbonData = new Float32Array(this.ribbonMaxVerts * 7);
    this.ribbonVertCount = 0;

    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);

    // Additive glow particle buffer
    this.partVao = gl.createVertexArray();
    this.partVbo = gl.createBuffer();
    this.partData = new Float32Array(2600 * 8);
    this.partCount = 0;

    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.partData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);

    // Low golden-hour sun positioned ahead-right above the distant island ridge!
    this.sunDir = [0.68, 0.145, -0.718];
    this.fogColor = [0.82, 0.56, 0.52];
    this.fogSunColor = [1.0, 0.80, 0.46];
    this.fogStart = 440;
    this.fogEnd = 2050;
    this.moodValue = 0;

    this.uSky = {
      invVP: gl.getUniformLocation(this.skyProg, 'uInvVP'),
      camPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
      time: gl.getUniformLocation(this.skyProg, 'uTime'),
      mood: gl.getUniformLocation(this.skyProg, 'uMood'),
    };
    this.uLit = {
      model: gl.getUniformLocation(this.litProg, 'uModel'),
      vp: gl.getUniformLocation(this.litProg, 'uVP'),
      camPos: gl.getUniformLocation(this.litProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.litProg, 'uSunDir'),
      fogColor: gl.getUniformLocation(this.litProg, 'uFogColor'),
      fogSunColor: gl.getUniformLocation(this.litProg, 'uFogSunColor'),
      fogStart: gl.getUniformLocation(this.litProg, 'uFogStart'),
      fogEnd: gl.getUniformLocation(this.litProg, 'uFogEnd'),
      emissive: gl.getUniformLocation(this.litProg, 'uEmissive'),
      alpha: gl.getUniformLocation(this.litProg, 'uAlpha'),
      shadowPlane: gl.getUniformLocation(this.litProg, 'uShadowPlane'),
      planePos: gl.getUniformLocation(this.litProg, 'uPlanePos'),
      ghostMode: gl.getUniformLocation(this.litProg, 'uGhostMode'),
    };
    this.uOcean = {
      vp: gl.getUniformLocation(this.oceanProg, 'uVP'),
      camPos: gl.getUniformLocation(this.oceanProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.oceanProg, 'uSunDir'),
      fogColor: gl.getUniformLocation(this.oceanProg, 'uFogColor'),
      fogSunColor: gl.getUniformLocation(this.oceanProg, 'uFogSunColor'),
      fogStart: gl.getUniformLocation(this.oceanProg, 'uFogStart'),
      fogEnd: gl.getUniformLocation(this.oceanProg, 'uFogEnd'),
      time: gl.getUniformLocation(this.oceanProg, 'uTime'),
      planePos: gl.getUniformLocation(this.oceanProg, 'uPlanePos'),
    };
    this.uRibbon = {
      vp: gl.getUniformLocation(this.ribbonProg, 'uVP'),
    };
    this.uPart = {
      vp: gl.getUniformLocation(this.partProg, 'uVP'),
      viewportH: gl.getUniformLocation(this.partProg, 'uViewportH'),
    };

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    this.resize();
  }

  setSkyMood(mood) {
    if (mood === 'storm') {
      this.moodValue = 1;
      this.sunDir = [0.62, 0.16, -0.76];
      this.fogColor = [0.48, 0.52, 0.60];
      this.fogSunColor = [0.80, 0.66, 0.50];
      this.fogStart = 280;
      this.fogEnd = 1400;
    } else if (mood === 'twilight') {
      this.moodValue = 2;
      this.sunDir = [0.70, 0.08, -0.71];
      this.fogColor = [0.28, 0.22, 0.42];
      this.fogSunColor = [0.86, 0.44, 0.30];
      this.fogStart = 360;
      this.fogEnd = 1650;
    } else {
      // Golden-Hour v2 signature sunset!
      this.moodValue = 0;
      this.sunDir = [0.68, 0.145, -0.718];
      this.fogColor = [0.82, 0.56, 0.52];
      this.fogSunColor = [1.0, 0.80, 0.46];
      this.fogStart = 440;
      this.fogEnd = 2050;
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.width = this.canvas.width;
    this.height = this.canvas.height;
    this.dpr = dpr;
  }

  uploadMesh(meshData) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, meshData.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, meshData.indices, gl.STATIC_DRAW);
    const stride = 11 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 36);
    gl.bindVertexArray(null);
    return { vao, count: meshData.indices.length };
  }

  uploadOceanMesh(vertices, indices) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  }

  beginFrame(view, proj, camPos, time, planePos) {
    const gl = this.gl;
    this.vp = m4Mul(proj, view);
    this.invVP = invertMat4(this.vp);
    this.camPos = camPos;
    this.time = time;
    this.planePos = planePos;
    this.partCount = 0;
    this.ribbonVertCount = 0;

    gl.clearColor(0.55, 0.36, 0.44, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Draw golden-hour sky dome with volumetric god rays
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.uSky.invVP, false, this.invVP);
    gl.uniform3fv(this.uSky.camPos, camPos);
    gl.uniform3fv(this.uSky.sunDir, this.sunDir);
    gl.uniform1f(this.uSky.time, time);
    gl.uniform1f(this.uSky.mood, this.moodValue);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.uLit.vp, false, this.vp);
    gl.uniform3fv(this.uLit.camPos, camPos);
    gl.uniform3fv(this.uLit.sunDir, this.sunDir);
    gl.uniform3fv(this.uLit.fogColor, this.fogColor);
    gl.uniform3fv(this.uLit.fogSunColor, this.fogSunColor);
    gl.uniform1f(this.uLit.fogStart, this.fogStart);
    gl.uniform1f(this.uLit.fogEnd, this.fogEnd);
    gl.uniform3fv(this.uLit.planePos, planePos);
  }

  drawOcean(oceanMesh) {
    const gl = this.gl;
    gl.useProgram(this.oceanProg);
    gl.uniformMatrix4fv(this.uOcean.vp, false, this.vp);
    gl.uniform3fv(this.uOcean.camPos, this.camPos);
    gl.uniform3fv(this.uOcean.sunDir, this.sunDir);
    gl.uniform3fv(this.uOcean.fogColor, this.fogColor);
    gl.uniform3fv(this.uOcean.fogSunColor, this.fogSunColor);
    gl.uniform1f(this.uOcean.fogStart, this.fogStart);
    gl.uniform1f(this.uOcean.fogEnd, this.fogEnd);
    gl.uniform1f(this.uOcean.time, this.time);
    gl.uniform3fv(this.uOcean.planePos, this.planePos);
    gl.bindVertexArray(oceanMesh.vao);
    gl.drawElements(gl.TRIANGLES, oceanMesh.count, gl.UNSIGNED_INT, 0);
    gl.useProgram(this.litProg);
  }

  drawMesh(mesh, model = m4Identity(), opts = {}) {
    const gl = this.gl;
    const emissive = opts.emissive || [0, 0, 0];
    const alpha = opts.alpha !== undefined ? opts.alpha : 1;
    const shadow = opts.receiveShadow ? 1 : 0;
    const ghost = opts.ghost ? 1 : 0;
    const doubleSided = !!opts.doubleSided;

    if (alpha < 0.999 || ghost) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, ghost ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      if (opts.noDepthWrite || ghost) gl.depthMask(false);
    }
    if (doubleSided) gl.disable(gl.CULL_FACE);

    gl.uniformMatrix4fv(this.uLit.model, false, model);
    gl.uniform3fv(this.uLit.emissive, emissive);
    gl.uniform1f(this.uLit.alpha, alpha);
    gl.uniform1f(this.uLit.shadowPlane, shadow);
    gl.uniform1f(this.uLit.ghostMode, ghost);

    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);

    if (doubleSided) gl.enable(gl.CULL_FACE);
    if (alpha < 0.999 || ghost) {
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  pushRibbonQuad(p0, p1, p2, p3, c0, c1) {
    if (this.ribbonVertCount + 6 > this.ribbonMaxVerts) return;
    const put = (p, c) => {
      const o = this.ribbonVertCount * 7;
      this.ribbonData[o] = p[0];
      this.ribbonData[o + 1] = p[1];
      this.ribbonData[o + 2] = p[2];
      this.ribbonData[o + 3] = c[0];
      this.ribbonData[o + 4] = c[1];
      this.ribbonData[o + 5] = c[2];
      this.ribbonData[o + 6] = c[3];
      this.ribbonVertCount++;
    };
    put(p0, c0); put(p1, c0); put(p2, c1);
    put(p0, c0); put(p2, c1); put(p3, c1);
  }

  flushRibbons() {
    if (this.ribbonVertCount === 0) return;
    const gl = this.gl;
    gl.useProgram(this.ribbonProg);
    gl.uniformMatrix4fv(this.uRibbon.vp, false, this.vp);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, this.ribbonVertCount * 7));
    gl.drawArrays(gl.TRIANGLES, 0, this.ribbonVertCount);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(this.litProg);
  }

  pushParticle(pos, r, g, b, a, size) {
    if (this.partCount >= 2600) return;
    const o = this.partCount * 8;
    this.partData[o] = pos[0];
    this.partData[o + 1] = pos[1];
    this.partData[o + 2] = pos[2];
    this.partData[o + 3] = r;
    this.partData[o + 4] = g;
    this.partData[o + 5] = b;
    this.partData[o + 6] = a;
    this.partData[o + 7] = size;
    this.partCount++;
  }

  flushParticles() {
    if (this.partCount === 0) return;
    const gl = this.gl;
    gl.useProgram(this.partProg);
    gl.uniformMatrix4fv(this.uPart.vp, false, this.vp);
    gl.uniform1f(this.uPart.viewportH, this.height * 0.65);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.partData.subarray(0, this.partCount * 8));
    gl.drawArrays(gl.POINTS, 0, this.partCount);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
