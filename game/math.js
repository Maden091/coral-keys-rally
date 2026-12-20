// Deterministic PRNG and 3D vector/matrix math utilities for Coral Keys Rally.

export function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function v3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

export function v3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function v3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function v3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function v3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function v3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function v3Len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function v3Norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function v3Dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function v3Lerp(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function m4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function m4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4];
    const b1 = b[c * 4 + 1];
    const b2 = b[c * 4 + 2];
    const b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function m4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY * 0.5);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function m4LookAt(eye, target, up) {
  const z = v3Norm(v3Sub(eye, target));
  const x = v3Norm(v3Cross(up, z));
  const y = v3Cross(z, x);
  const out = new Float32Array(16);
  out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
  out[12] = -v3Dot(x, eye);
  out[13] = -v3Dot(y, eye);
  out[14] = -v3Dot(z, eye);
  out[15] = 1;
  return out;
}

export function m4Translate(x, y, z) {
  const m = m4Identity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}

export function m4Scale(x, y, z) {
  const m = m4Identity();
  m[0] = x; m[5] = y; m[10] = z;
  return m;
}

export function m4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = m4Identity();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}

export function m4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = m4Identity();
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}

export function m4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = m4Identity();
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
  return m;
}

export function m4FromBasis(pos, right, up, forward) {
  // OpenGL local -Z is forward, +X is right, +Y is up.
  const m = new Float32Array(16);
  m[0] = right[0]; m[1] = right[1]; m[2] = right[2]; m[3] = 0;
  m[4] = up[0];    m[5] = up[1];    m[6] = up[2];    m[7] = 0;
  m[8] = -forward[0]; m[9] = -forward[1]; m[10] = -forward[2]; m[11] = 0;
  m[12] = pos[0];  m[13] = pos[1];  m[14] = pos[2];  m[15] = 1;
  return m;
}

export function m4TransformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

export function projectToScreen(pos, vp, width, height) {
  const x = vp[0] * pos[0] + vp[4] * pos[1] + vp[8] * pos[2] + vp[12];
  const y = vp[1] * pos[0] + vp[5] * pos[1] + vp[9] * pos[2] + vp[13];
  const z = vp[2] * pos[0] + vp[6] * pos[1] + vp[10] * pos[2] + vp[14];
  const w = vp[3] * pos[0] + vp[7] * pos[1] + vp[11] * pos[2] + vp[15];
  if (w <= 0.001) return { x: 0, y: 0, z: -1, visible: false, behind: true };
  const nx = x / w;
  const ny = y / w;
  const nz = z / w;
  return {
    x: (nx * 0.5 + 0.5) * width,
    y: (0.5 - ny * 0.5) * height,
    z: nz,
    visible: nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1 && nz >= -1 && nz <= 1,
    behind: false,
  };
}

// Smooth 2D value noise for tropical terrain and water shoals.
export function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

export function fbm2(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

// Geometry builder collecting interleaved [pos3, norm3, col3, mat2(rough, metal)] vertices.
export class MeshBuilder {
  constructor() {
    this.verts = [];
    this.indices = [];
  }

  addVertex(p, n, col, rough = 0.65, metal = 0.0) {
    const idx = this.verts.length / 11;
    this.verts.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], rough, metal);
    return idx;
  }

  addTri(a, b, c, col, rough = 0.65, metal = 0.0) {
    const n = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
    const i0 = this.addVertex(a, n, col, rough, metal);
    const i1 = this.addVertex(b, n, col, rough, metal);
    const i2 = this.addVertex(c, n, col, rough, metal);
    this.indices.push(i0, i1, i2);
  }

  addQuad(a, b, c, d, col, rough = 0.65, metal = 0.0) {
    const n = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
    const i0 = this.addVertex(a, n, col, rough, metal);
    const i1 = this.addVertex(b, n, col, rough, metal);
    const i2 = this.addVertex(c, n, col, rough, metal);
    const i3 = this.addVertex(d, n, col, rough, metal);
    this.indices.push(i0, i1, i2, i0, i2, i3);
  }

  addBox(cx, cy, cz, sx, sy, sz, col, rough = 0.65, metal = 0.0, rotY = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const xform = (x, y, z) => [cx + x * cs - z * sn, cy + y, cz + x * sn + z * cs];
    const p = [
      xform(-hx, -hy,  hz), xform( hx, -hy,  hz), xform( hx,  hy,  hz), xform(-hx,  hy,  hz),
      xform( hx, -hy, -hz), xform(-hx, -hy, -hz), xform(-hx,  hy, -hz), xform( hx,  hy, -hz),
    ];
    this.addQuad(p[0], p[1], p[2], p[3], col, rough, metal);
    this.addQuad(p[4], p[5], p[6], p[7], col, rough, metal);
    this.addQuad(p[5], p[0], p[3], p[6], col, rough, metal);
    this.addQuad(p[1], p[4], p[7], p[2], col, rough, metal);
    this.addQuad(p[3], p[2], p[7], p[6], col, rough, metal);
    this.addQuad(p[5], p[4], p[1], p[0], col, rough, metal);
  }

  addCylinder(x0, y0, z0, x1, y1, z1, r0, r1, segs, col, rough = 0.6, metal = 0.0, capEnds = true) {
    const axis = v3Sub([x1, y1, z1], [x0, y0, z0]);
    const dir = v3Norm(axis);
    const ref = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = v3Norm(v3Cross(ref, dir));
    const v = v3Cross(dir, u);
    const ring0 = [];
    const ring1 = [];
    const norms = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rn = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
      norms.push(rn);
      ring0.push([x0 + rn[0] * r0, y0 + rn[1] * r0, z0 + rn[2] * r0]);
      ring1.push([x1 + rn[0] * r1, y1 + rn[1] * r1, z1 + rn[2] * r1]);
    }
    const base = this.verts.length / 11;
    for (let i = 0; i <= segs; i++) {
      this.addVertex(ring0[i], norms[i], col, rough, metal);
      this.addVertex(ring1[i], norms[i], col, rough, metal);
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      this.indices.push(a, c, b, b, c, d);
    }
    if (capEnds) {
      if (r0 > 0.001) {
        const dn = v3Scale(dir, -1);
        const c0 = this.addVertex([x0, y0, z0], dn, col, rough, metal);
        const rim = [];
        for (let i = 0; i <= segs; i++) rim.push(this.addVertex(ring0[i], dn, col, rough, metal));
        for (let i = 0; i < segs; i++) this.indices.push(c0, rim[i + 1], rim[i]);
      }
      if (r1 > 0.001) {
        const c1 = this.addVertex([x1, y1, z1], dir, col, rough, metal);
        const rim = [];
        for (let i = 0; i <= segs; i++) rim.push(this.addVertex(ring1[i], dir, col, rough, metal));
        for (let i = 0; i < segs; i++) this.indices.push(c1, rim[i], rim[i + 1]);
      }
    }
  }

  addSphere(cx, cy, cz, rx, ry, rz, latSegs, lonSegs, col, rough = 0.55, metal = 0.0, shadeFn = null) {
    const base = this.verts.length / 11;
    for (let j = 0; j <= latSegs; j++) {
      const v = j / latSegs;
      const phi = v * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let i = 0; i <= lonSegs; i++) {
        const u = i / lonSegs;
        const th = u * Math.PI * 2;
        const nx = sp * Math.cos(th);
        const ny = cp;
        const nz = sp * Math.sin(th);
        const p = [cx + nx * rx, cy + ny * ry, cz + nz * rz];
        const n = v3Norm([nx / rx, ny / ry, nz / rz]);
        const c = shadeFn ? shadeFn(p, n, col) : col;
        this.addVertex(p, n, c, rough, metal);
      }
    }
    const stride = lonSegs + 1;
    for (let j = 0; j < latSegs; j++) {
      for (let i = 0; i < lonSegs; i++) {
        const a = base + j * stride + i;
        const b = a + stride;
        this.indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }

  addTorus(majorR, minorR, majorSegs, minorSegs, colFn, rough = 0.22, metal = 0.85) {
    const base = this.verts.length / 11;
    for (let j = 0; j <= majorSegs; j++) {
      const u = (j / majorSegs) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let i = 0; i <= minorSegs; i++) {
        const v = (i / minorSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const r = majorR + minorR * cv;
        const p = [r * cu, r * su, minorR * sv];
        const n = v3Norm([cu * cv, su * cv, sv]);
        const c = typeof colFn === 'function' ? colFn(u, v) : colFn;
        this.addVertex(p, n, c, rough, metal);
      }
    }
    const stride = minorSegs + 1;
    for (let j = 0; j < majorSegs; j++) {
      for (let i = 0; i < minorSegs; i++) {
        const a = base + j * stride + i;
        const b = a + stride;
        this.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }

  build() {
    return {
      vertices: new Float32Array(this.verts),
      indices: new Uint32Array(this.indices),
    };
  }
}
