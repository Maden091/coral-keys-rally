// Pure WebGL2 stylized Blender-like 3D renderer for Coral Keys Rally.
// Features sky dome, animated tropical ocean with shoals/foam/sparkles,
// smooth hemisphere + specular + rim-lit meshes, and additive glow particles.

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
out vec4 outColor;

void main() {
  vec4 clip = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 world = uInvVP * clip;
  vec3 dir = normalize(world.xyz / world.w - uCamPos);
  float y = clamp(dir.y, -0.2, 1.0);

  // Midday saturated Caribbean sky gradient
  vec3 horizon = vec3(0.60, 0.89, 0.99);
  vec3 midSky  = vec3(0.16, 0.60, 0.92);
  vec3 zenith  = vec3(0.05, 0.34, 0.74);

  vec3 col = mix(horizon, midSky, smoothstep(-0.02, 0.24, y));
  col = mix(col, zenith, smoothstep(0.18, 0.78, y));

  // Warm atmospheric horizon band
  float hzGlow = exp(-abs(y) * 14.0);
  col = mix(col, vec3(0.84, 0.96, 1.0), hzGlow * 0.36);

  // Sun disc + sunlit halo
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.95, 0.82) * pow(sunDot, 16.0) * 0.26;
  col += vec3(1.0, 0.98, 0.90) * pow(sunDot, 180.0) * 0.85;
  col += vec3(1.0, 1.0, 0.95) * smoothstep(0.9991, 0.9997, sunDot) * 1.4;

  outColor = vec4(col, 1.0);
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
uniform float uFogStart;
uniform float uFogEnd;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uShadowPlane;
uniform vec3 uPlanePos;

out vec4 outColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  float rough = clamp(vMat.x, 0.05, 1.0);
  float metal = clamp(vMat.y, 0.0, 1.0);

  // Soft stylized key + hemisphere sky/sea bounce + subtle warm rim
  float ndl = dot(N, L);
  float wrapDiff = clamp((ndl + 0.28) / 1.28, 0.0, 1.0);
  float crispDiff = max(ndl, 0.0);
  float diff = mix(wrapDiff, crispDiff, 0.55);

  float hemi = N.y * 0.5 + 0.5;
  vec3 skyBounce = vec3(0.42, 0.72, 0.96);
  vec3 seaBounce = vec3(0.18, 0.44, 0.48);
  vec3 ambient = mix(seaBounce, skyBounce, hemi) * 0.58;

  // Blinn-Phong specular tuned for glossy aircraft paint & metallic golden rings
  float shininess = mix(140.0, 10.0, rough * rough);
  float specPow = pow(max(dot(N, H), 0.0), shininess);
  vec3 specTint = mix(vec3(1.0, 0.98, 0.92), vColor * 1.25 + vec3(0.25), metal);
  float specStrength = mix(0.55, 0.05, rough) + metal * 0.65;
  vec3 spec = specTint * specPow * specStrength;

  // Crisp fresnel sky reflection on glossy painted / metallic surfaces
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  vec3 rimCol = mix(vec3(0.75, 0.92, 1.0), vec3(1.0, 0.93, 0.72), max(dot(-V, L), 0.0) * 0.5 + 0.5);
  vec3 rim = rimCol * fresnel * (1.0 - rough * 0.78) * (0.28 + metal * 0.45);

  // Subtle ambient occlusion near ground/sea level for island grounding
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

  // Warm vibrant sunlight + slightly higher saturation for sunlit Caribbean finish
  vec3 sunColor = vec3(1.10, 1.03, 0.90);
  vec3 lit = vColor * (ambient + sunColor * diff * 0.96 * shadowMask) * groundAo + spec * shadowMask + rim + uEmissive;

  // Atmospheric aerial perspective for deep tropical islands
  float dist = length(uCamPos - vWorldPos);
  float fogT = smoothstep(uFogStart, uFogEnd, dist);
  vec3 col = mix(lit, uFogColor, fogT * 0.85);

  // Filmic tone curve preserving vivid reds, gold, and lush emerald greens
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = clamp(col, 0.0, 1.0);
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.14);

  outColor = vec4(col, uAlpha);
}
`;

const OCEAN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aDepth; // 0 = shoreline/shallow, 1 = deep sea

uniform mat4 uVP;
uniform float uTime;

out vec3 vWorldPos;
out float vDepth;

void main() {
  vec3 p = aPos;
  float w1 = sin(p.x * 0.045 + uTime * 1.45) * cos(p.z * 0.038 + uTime * 1.15);
  float w2 = sin((p.x + p.z) * 0.09 - uTime * 1.9);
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
uniform float uFogStart;
uniform float uFogEnd;
uniform float uTime;
uniform vec3 uPlanePos;

out vec4 outColor;

float waveHeight(vec2 p, float t) {
  float h = 0.0;
  h += sin(p.x * 0.18 + t * 1.6 + sin(p.y * 0.11)) * 0.35;
  h += sin(p.y * 0.23 - t * 1.35 + p.x * 0.09) * 0.28;
  h += sin((p.x * 0.42 - p.y * 0.37) + t * 2.4) * 0.16;
  h += sin((p.x * 0.85 + p.y * 0.72) - t * 3.1) * 0.07;
  return h;
}

void main() {
  vec2 p = vWorldPos.xz;
  float eps = 0.65;
  float h0 = waveHeight(p, uTime);
  float hx = waveHeight(p + vec2(eps, 0.0), uTime);
  float hz = waveHeight(p + vec2(0.0, eps), uTime);
  vec3 N = normalize(vec3((h0 - hx) * 0.42, 1.0, (h0 - hz) * 0.42));

  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  // Multi-tone Caribbean ocean palette: bright sandy turquoise shoals -> aqua -> sapphire
  vec3 sandGlow = vec3(0.56, 0.96, 0.88);
  vec3 turquoise = vec3(0.06, 0.78, 0.84);
  vec3 tropicalBlue = vec3(0.03, 0.50, 0.78);
  vec3 deepOcean = vec3(0.02, 0.27, 0.56);

  // Organic sandy reef shoal pattern in shallow-mid zones
  float shoalNoise = sin(p.x * 0.025) * cos(p.y * 0.022) * 0.5 + 0.5;
  float d = clamp(vDepth + (shoalNoise - 0.5) * 0.12, 0.0, 1.0);

  vec3 waterCol = mix(sandGlow, turquoise, smoothstep(0.0, 0.28, d));
  waterCol = mix(waterCol, tropicalBlue, smoothstep(0.26, 0.68, d));
  waterCol = mix(waterCol, deepOcean, smoothstep(0.64, 0.98, d));

  // Sky fresnel reflection
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  vec3 skyRefl = vec3(0.56, 0.88, 1.0);
  waterCol = mix(waterCol, skyRefl, fresnel * 0.44);

  // Sunlit wave sparkle + crisp shimmer
  float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.48;
  float specTight = pow(max(dot(N, H), 0.0), 220.0) * 1.75;
  vec3 spec = vec3(1.0, 0.98, 0.90) * (specBroad + specTight);

  // Animated frothy surf foam hugging shallow coastlines & sandbars
  float surfWave = sin(vDepth * 52.0 - uTime * 2.8 + h0 * 2.0);
  float shoreFoam = smoothstep(0.11, 0.015, vDepth) * (0.62 + 0.38 * smoothstep(-0.2, 0.7, surfWave));
  float outerRipple = smoothstep(0.18, 0.08, vDepth) * smoothstep(0.42, 0.88, surfWave) * 0.48;
  float foam = clamp(shoreFoam + outerRipple, 0.0, 0.95);

  // Soft aircraft shadow over the turquoise water
  float dy = uPlanePos.y;
  float shadow = 1.0;
  if (dy > 0.0 && dy < 90.0) {
    float r = length(p - uPlanePos.xz);
    float rad = 6.0 + dy * 0.14;
    shadow = 1.0 - smoothstep(rad, rad * 0.2, r) * smoothstep(90.0, 4.0, dy) * 0.34;
  }

  vec3 lit = waterCol * shadow + spec;
  lit = mix(lit, vec3(0.95, 0.99, 1.0), foam);

  float dist = length(uCamPos - vWorldPos);
  float fogT = smoothstep(uFogStart, uFogEnd, dist);
  vec3 col = mix(lit, uFogColor, fogT * 0.92);

  col = col / (col + vec3(0.75)) * 1.45;
  outColor = vec4(col, 1.0);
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
    this.partProg = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);

    this.skyVao = gl.createVertexArray();
    this.partVao = gl.createVertexArray();
    this.partVbo = gl.createBuffer();
    this.partData = new Float32Array(2400 * 8);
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

    this.sunDir = [0.46, 0.72, 0.52];
    this.fogColor = [0.58, 0.87, 0.98];
    this.fogStart = 540;
    this.fogEnd = 2250;
    this.skyMood = 'midday';

    this.uSky = {
      invVP: gl.getUniformLocation(this.skyProg, 'uInvVP'),
      camPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
    };
    this.uLit = {
      model: gl.getUniformLocation(this.litProg, 'uModel'),
      vp: gl.getUniformLocation(this.litProg, 'uVP'),
      camPos: gl.getUniformLocation(this.litProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.litProg, 'uSunDir'),
      fogColor: gl.getUniformLocation(this.litProg, 'uFogColor'),
      fogStart: gl.getUniformLocation(this.litProg, 'uFogStart'),
      fogEnd: gl.getUniformLocation(this.litProg, 'uFogEnd'),
      emissive: gl.getUniformLocation(this.litProg, 'uEmissive'),
      alpha: gl.getUniformLocation(this.litProg, 'uAlpha'),
      shadowPlane: gl.getUniformLocation(this.litProg, 'uShadowPlane'),
      planePos: gl.getUniformLocation(this.litProg, 'uPlanePos'),
    };
    this.uOcean = {
      vp: gl.getUniformLocation(this.oceanProg, 'uVP'),
      camPos: gl.getUniformLocation(this.oceanProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.oceanProg, 'uSunDir'),
      fogColor: gl.getUniformLocation(this.oceanProg, 'uFogColor'),
      fogStart: gl.getUniformLocation(this.oceanProg, 'uFogStart'),
      fogEnd: gl.getUniformLocation(this.oceanProg, 'uFogEnd'),
      time: gl.getUniformLocation(this.oceanProg, 'uTime'),
      planePos: gl.getUniformLocation(this.oceanProg, 'uPlanePos'),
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
    this.skyMood = mood || 'midday';
    if (mood === 'storm') {
      this.sunDir = [0.30, 0.42, 0.58];
      this.fogColor = [0.46, 0.62, 0.74];
      this.fogStart = 320;
      this.fogEnd = 1480;
    } else if (mood === 'twilight') {
      this.sunDir = [0.68, 0.22, 0.48];
      this.fogColor = [0.34, 0.44, 0.68];
      this.fogStart = 420;
      this.fogEnd = 1780;
    } else {
      this.sunDir = [0.46, 0.72, 0.52];
      this.fogColor = [0.58, 0.87, 0.98];
      this.fogStart = 540;
      this.fogEnd = 2250;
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

    gl.clearColor(0.32, 0.72, 0.96, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Draw sunlit tropical sky dome
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.uSky.invVP, false, this.invVP);
    gl.uniform3fv(this.uSky.camPos, camPos);
    gl.uniform3fv(this.uSky.sunDir, this.sunDir);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    // Setup lit mesh shader state once per frame
    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.uLit.vp, false, this.vp);
    gl.uniform3fv(this.uLit.camPos, camPos);
    gl.uniform3fv(this.uLit.sunDir, this.sunDir);
    gl.uniform3fv(this.uLit.fogColor, this.fogColor);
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
    const doubleSided = !!opts.doubleSided;

    if (alpha < 0.999) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (opts.noDepthWrite) gl.depthMask(false);
    }
    if (doubleSided) gl.disable(gl.CULL_FACE);

    gl.uniformMatrix4fv(this.uLit.model, false, model);
    gl.uniform3fv(this.uLit.emissive, emissive);
    gl.uniform1f(this.uLit.alpha, alpha);
    gl.uniform1f(this.uLit.shadowPlane, shadow);

    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);

    if (doubleSided) gl.enable(gl.CULL_FACE);
    if (alpha < 0.999) {
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  pushParticle(pos, r, g, b, a, size) {
    if (this.partCount >= 2400) return;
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
