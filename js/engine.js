(function () {
  window.MotoWorld = window.MotoWorld || {};
  const { Mat4 } = window.MotoWorld.Math;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error('Link error:', gl.getProgramInfoLog(p));
    }
    return p;
  }

  // Main lit world + vehicle shader
  const WORLD_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec3 aCol;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;

    varying vec3 vNorm;
    varying vec3 vCol;
    varying vec3 vWorldPos;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNorm = normalize(mat3(uModel) * aNorm);
      vCol = aCol;
      gl_Position = uProj * uView * wp;
    }
  `;

  const WORLD_FS = `
    precision mediump float;

    varying vec3 vNorm;
    varying vec3 vCol;
    varying vec3 vWorldPos;

    uniform vec3 uCamPos;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform vec3 uSkyAmbient;
    uniform vec3 uGroundAmbient;
    uniform vec3 uFogCol;
    uniform float uFogStart;
    uniform float uFogEnd;
    uniform vec3 uTint;
    uniform float uEmissive;
    uniform float uSpec;
    uniform float uAlpha;
    uniform float uNightGlow;

    void main() {
      vec3 base = vCol * uTint;
      vec3 N = normalize(vNorm);
      vec3 V = normalize(uCamPos - vWorldPos);
      vec3 L = normalize(uSunDir);

      float ndl = max(dot(N, L), 0.0);
      float hemi = N.y * 0.5 + 0.5;
      vec3 ambient = mix(uGroundAmbient, uSkyAmbient, hemi);

      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 34.0) * uSpec * step(0.01, ndl);
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * uSpec * 0.35;

      vec3 lit = base * (ambient + uSunCol * ndl) + uSunCol * spec + uSkyAmbient * rim;
      vec3 col = mix(lit, base * (1.0 + uNightGlow * 0.45), uEmissive);

      float dist = length(uCamPos - vWorldPos);
      float fog = clamp((dist - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
      fog = fog * fog;
      col = mix(col, uFogCol, fog * (1.0 - uEmissive * 0.35));

      gl_FragColor = vec4(col, uAlpha);
    }
  `;

  // Sky gradient dome shader
  const SKY_VS = `
    attribute vec3 aPos;
    uniform mat4 uProj;
    uniform mat4 uView;
    varying vec3 vDir;
    void main() {
      vDir = aPos;
      vec4 p = uView * vec4(aPos, 0.0);
      gl_Position = uProj * vec4(p.xyz, 1.0);
    }
  `;

  const SKY_FS = `
    precision mediump float;
    varying vec3 vDir;
    uniform vec3 uZenith;
    uniform vec3 uHorizon;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform float uStarAmt;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);
      vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

      float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
      float glow = pow(sunDot, 10.0) * 0.42;
      float disc = smoothstep(0.9965, 0.9985, sunDot);
      col += uSunCol * glow + uSunCol * disc * 1.4;

      if (uStarAmt > 0.01 && d.y > 0.05) {
        vec2 suv = floor(vec2(atan(d.z, d.x), d.y) * 95.0);
        float st = hash(suv);
        if (st > 0.994) {
          col += vec3(0.95, 0.97, 1.0) * uStarAmt * smoothstep(0.05, 0.35, d.y);
        }
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // Animated shimmering ocean water shader
  const WATER_VS = `
    attribute vec3 aPos;
    uniform mat4 uProj;
    uniform mat4 uView;
    uniform float uTime;
    varying vec3 vWorldPos;
    varying float vWave;
    void main() {
      float w = sin(aPos.x * 0.032 + uTime * 1.35) * 0.45 + cos(aPos.z * 0.028 - uTime * 1.1) * 0.45;
      vec3 p = vec3(aPos.x, aPos.y + w, aPos.z);
      vWorldPos = p;
      vWave = w;
      gl_Position = uProj * uView * vec4(p, 1.0);
    }
  `;

  const WATER_FS = `
    precision mediump float;
    varying vec3 vWorldPos;
    varying float vWave;
    uniform vec3 uCamPos;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform vec3 uFogCol;
    uniform vec3 uWaterDeep;
    uniform vec3 uWaterShallow;
    uniform float uFogStart;
    uniform float uFogEnd;

    void main() {
      float distFromCenter = length(vWorldPos.xz);
      float shore = clamp((690.0 - distFromCenter) / 140.0, 0.0, 1.0);
      vec3 base = mix(uWaterDeep, uWaterShallow, shore * 0.65 + (vWave * 0.14 + 0.1));

      vec3 N = normalize(vec3(sin(vWorldPos.x * 0.08 + vWave * 2.0) * 0.09, 1.0, cos(vWorldPos.z * 0.08 - vWave * 2.0) * 0.09));
      vec3 V = normalize(uCamPos - vWorldPos);
      vec3 H = normalize(normalize(uSunDir) + V);
      float glint = pow(max(dot(N, H), 0.0), 64.0) * 0.9;
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.45;

      vec3 col = mix(base, uFogCol, fres) + uSunCol * glint;
      float dist = length(uCamPos - vWorldPos);
      float fog = clamp((dist - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
      col = mix(col, uFogCol, fog * fog);
      gl_FragColor = vec4(col, 0.94);
    }
  `;

  // Geometry builder supporting batched colored low-poly + smooth curved meshes
  class MeshBuilder {
    constructor() {
      this.pos = [];
      this.norm = [];
      this.col = [];
    }

    pushTri(p0, p1, p2, n0, n1, n2, c) {
      this.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      this.norm.push(n0[0], n0[1], n0[2], n1[0], n1[1], n1[2], n2[0], n2[1], n2[2]);
      this.col.push(c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2]);
    }

    pushQuad(p0, p1, p2, p3, n, c) {
      this.pushTri(p0, p1, p2, n, n, n, c);
      this.pushTri(p0, p2, p3, n, n, n, c);
    }

    pushQuadAuto(p0, p1, p2, p3, c) {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      const n = [nx / len, ny / len, nz / len];
      this.pushQuad(p0, p1, p2, p3, n, c);
    }

    // Apply Euler XYZ rotation then translation to local point/normal
    static xform(p, rx, ry, rz, tx, ty, tz) {
      let x = p[0], y = p[1], z = p[2];
      if (rx) {
        const c = Math.cos(rx), s = Math.sin(rx);
        const y2 = y * c - z * s, z2 = y * s + z * c;
        y = y2; z = z2;
      }
      if (ry) {
        const c = Math.cos(ry), s = Math.sin(ry);
        const x2 = x * c + z * s, z2 = -x * s + z * c;
        x = x2; z = z2;
      }
      if (rz) {
        const c = Math.cos(rz), s = Math.sin(rz);
        const x2 = x * c - y * s, y2 = x * s + y * c;
        x = x2; y = y2;
      }
      return [x + tx, y + ty, z + tz];
    }

    addBox(cx, cy, cz, sx, sy, sz, color, rx, ry, rz) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const rX = rx || 0, rY = ry || 0, rZ = rz || 0;
      const xf = (x, y, z) => MeshBuilder.xform([x, y, z], rX, rY, rZ, cx, cy, cz);
      const nf = (x, y, z) => MeshBuilder.xform([x, y, z], rX, rY, rZ, 0, 0, 0);

      const p000 = xf(-hx, -hy, -hz), p100 = xf(hx, -hy, -hz);
      const p010 = xf(-hx, hy, -hz), p110 = xf(hx, hy, -hz);
      const p001 = xf(-hx, -hy, hz), p101 = xf(hx, -hy, hz);
      const p011 = xf(-hx, hy, hz), p111 = xf(hx, hy, hz);

      this.pushQuad(p001, p101, p111, p011, nf(0, 0, 1), color);
      this.pushQuad(p100, p000, p010, p110, nf(0, 0, -1), color);
      this.pushQuad(p101, p100, p110, p111, nf(1, 0, 0), color);
      this.pushQuad(p000, p001, p011, p010, nf(-1, 0, 0), color);
      this.pushQuad(p011, p111, p110, p010, nf(0, 1, 0), color);
      this.pushQuad(p000, p100, p101, p001, nf(0, -1, 0), color);
    }

    // Cylinder along Y axis by default; pass rx/ry/rz to orient (e.g. rz = PI/2 for wheel axle along X)
    addCylinder(cx, cy, cz, rTop, rBot, height, segs, color, rx, ry, rz) {
      const rX = rx || 0, rY = ry || 0, rZ = rz || 0;
      const h2 = height * 0.5;
      const xf = (x, y, z) => MeshBuilder.xform([x, y, z], rX, rY, rZ, cx, cy, cz);
      const nf = (x, y, z) => MeshBuilder.xform([x, y, z], rX, rY, rZ, 0, 0, 0);
      const topC = xf(0, h2, 0), botC = xf(0, -h2, 0);
      const topN = nf(0, 1, 0), botN = nf(0, -1, 0);

      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const t0 = xf(c0 * rTop, h2, s0 * rTop);
        const t1 = xf(c1 * rTop, h2, s1 * rTop);
        const b0 = xf(c0 * rBot, -h2, s0 * rBot);
        const b1 = xf(c1 * rBot, -h2, s1 * rBot);
        const n0 = nf(c0, 0, s0);
        const n1 = nf(c1, 0, s1);
        this.pushTri(b0, t0, t1, n0, n0, n1, color);
        this.pushTri(b0, t1, b1, n0, n1, n1, color);
        if (rTop > 0.001) this.pushTri(topC, t1, t0, topN, topN, topN, color);
        if (rBot > 0.001) this.pushTri(botC, b0, b1, botN, botN, botN, color);
      }
    }

    addCone(cx, cy, cz, radius, height, segs, color, rx, ry, rz) {
      this.addCylinder(cx, cy, cz, 0.0, radius, height, segs, color, rx, ry, rz);
    }

    // Torus in YZ plane (perfect for motorcycle tires spinning around X axis!)
    addTorusX(cx, cy, cz, majorR, minorR, majorSegs, minorSegs, color) {
      for (let i = 0; i < majorSegs; i++) {
        const u0 = (i / majorSegs) * Math.PI * 2;
        const u1 = ((i + 1) / majorSegs) * Math.PI * 2;
        for (let j = 0; j < minorSegs; j++) {
          const v0 = (j / minorSegs) * Math.PI * 2;
          const v1 = ((j + 1) / minorSegs) * Math.PI * 2;
          const pt = (u, v) => {
            const rr = majorR + minorR * Math.cos(v);
            return [cx + minorR * Math.sin(v), cy + rr * Math.cos(u), cz + rr * Math.sin(u)];
          };
          const nm = (u, v) => [Math.sin(v), Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u)];
          const p00 = pt(u0, v0), p10 = pt(u1, v0), p11 = pt(u1, v1), p01 = pt(u0, v1);
          const n00 = nm(u0, v0), n10 = nm(u1, v0), n11 = nm(u1, v1), n01 = nm(u0, v1);
          this.pushTri(p00, p10, p11, n00, n10, n11, color);
          this.pushTri(p00, p11, p01, n00, n11, n01, color);
        }
      }
    }

    // Torus in XY plane (perfect for glowing checkpoint rings!)
    addTorusZ(cx, cy, cz, majorR, minorR, majorSegs, minorSegs, color) {
      for (let i = 0; i < majorSegs; i++) {
        const u0 = (i / majorSegs) * Math.PI * 2;
        const u1 = ((i + 1) / majorSegs) * Math.PI * 2;
        for (let j = 0; j < minorSegs; j++) {
          const v0 = (j / minorSegs) * Math.PI * 2;
          const v1 = ((j + 1) / minorSegs) * Math.PI * 2;
          const pt = (u, v) => {
            const rr = majorR + minorR * Math.cos(v);
            return [cx + rr * Math.cos(u), cy + rr * Math.sin(u), cz + minorR * Math.sin(v)];
          };
          const nm = (u, v) => [Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)];
          const p00 = pt(u0, v0), p10 = pt(u1, v0), p11 = pt(u1, v1), p01 = pt(u0, v1);
          const n00 = nm(u0, v0), n10 = nm(u1, v0), n11 = nm(u1, v1), n01 = nm(u0, v1);
          this.pushTri(p00, p10, p11, n00, n10, n11, color);
          this.pushTri(p00, p11, p01, n00, n11, n01, color);
        }
      }
    }

    addSphere(cx, cy, cz, radius, latSegs, lonSegs, color, sx, sy, sz) {
      const sX = sx || 1, sY = sy || 1, sZ = sz || 1;
      for (let i = 0; i < latSegs; i++) {
        const t0 = (i / latSegs) * Math.PI;
        const t1 = ((i + 1) / latSegs) * Math.PI;
        for (let j = 0; j < lonSegs; j++) {
          const p0 = (j / lonSegs) * Math.PI * 2;
          const p1 = ((j + 1) / lonSegs) * Math.PI * 2;
          const v = (t, p) => [
            cx + Math.sin(t) * Math.cos(p) * radius * sX,
            cy + Math.cos(t) * radius * sY,
            cz + Math.sin(t) * Math.sin(p) * radius * sZ
          ];
          const n = (t, p) => [
            Math.sin(t) * Math.cos(p),
            Math.cos(t),
            Math.sin(t) * Math.sin(p)
          ];
          const a = v(t0, p0), b = v(t1, p0), c = v(t1, p1), d = v(t0, p1);
          const na = n(t0, p0), nb = n(t1, p0), nc = n(t1, p1), nd = n(t0, p1);
          this.pushTri(a, b, c, na, nb, nc, color);
          this.pushTri(a, c, d, na, nc, nd, color);
        }
      }
    }

    // Ramp sloping upward from -Z to +Z (low edge at cz - sz/2, high edge at cz + sz/2)
    addRamp(cx, baseY, cz, width, height, length, color, sideColor, ry) {
      const hw = width * 0.5, hl = length * 0.5;
      const rY = ry || 0;
      const xf = (x, y, z) => MeshBuilder.xform([x, y, z], 0, rY, 0, cx, baseY, cz);
      const bl = xf(-hw, 0, -hl), br = xf(hw, 0, -hl);
      const fl = xf(-hw, 0, hl), fr = xf(hw, 0, hl);
      const tl = xf(-hw, height, hl), tr = xf(hw, height, hl);

      this.pushQuadAuto(bl, br, tr, tl, color); // slope top
      this.pushQuadAuto(fr, fl, tl, tr, sideColor); // back vertical wall
      this.pushTri(bl, tl, fl, [-Math.cos(rY), 0, Math.sin(rY)], [-Math.cos(rY), 0, Math.sin(rY)], [-Math.cos(rY), 0, Math.sin(rY)], sideColor);
      this.pushTri(br, fr, tr, [Math.cos(rY), 0, -Math.sin(rY)], [Math.cos(rY), 0, -Math.sin(rY)], [Math.cos(rY), 0, -Math.sin(rY)], sideColor);
    }

    build(gl) {
      const vCount = this.pos.length / 3;
      if (vCount === 0) return null;
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.pos), gl.STATIC_DRAW);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.norm), gl.STATIC_DRAW);

      const colBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.col), gl.STATIC_DRAW);

      return { posBuf, normBuf, colBuf, count: vCount };
    }
  }

  class Engine {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl', { antialias: true, powerPreference: 'high-performance' }) ||
                 canvas.getContext('experimental-webgl');
      if (!gl) {
        this.gl = null;
        return;
      }
      this.gl = gl;
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE);

      this.worldProg = createProgram(gl, WORLD_VS, WORLD_FS);
      this.skyProg = createProgram(gl, SKY_VS, SKY_FS);
      this.waterProg = createProgram(gl, WATER_VS, WATER_FS);

      this.wLoc = {
        aPos: gl.getAttribLocation(this.worldProg, 'aPos'),
        aNorm: gl.getAttribLocation(this.worldProg, 'aNorm'),
        aCol: gl.getAttribLocation(this.worldProg, 'aCol'),
        uProj: gl.getUniformLocation(this.worldProg, 'uProj'),
        uView: gl.getUniformLocation(this.worldProg, 'uView'),
        uModel: gl.getUniformLocation(this.worldProg, 'uModel'),
        uCamPos: gl.getUniformLocation(this.worldProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(this.worldProg, 'uSunDir'),
        uSunCol: gl.getUniformLocation(this.worldProg, 'uSunCol'),
        uSkyAmbient: gl.getUniformLocation(this.worldProg, 'uSkyAmbient'),
        uGroundAmbient: gl.getUniformLocation(this.worldProg, 'uGroundAmbient'),
        uFogCol: gl.getUniformLocation(this.worldProg, 'uFogCol'),
        uFogStart: gl.getUniformLocation(this.worldProg, 'uFogStart'),
        uFogEnd: gl.getUniformLocation(this.worldProg, 'uFogEnd'),
        uTint: gl.getUniformLocation(this.worldProg, 'uTint'),
        uEmissive: gl.getUniformLocation(this.worldProg, 'uEmissive'),
        uSpec: gl.getUniformLocation(this.worldProg, 'uSpec'),
        uAlpha: gl.getUniformLocation(this.worldProg, 'uAlpha'),
        uNightGlow: gl.getUniformLocation(this.worldProg, 'uNightGlow')
      };

      this.sLoc = {
        aPos: gl.getAttribLocation(this.skyProg, 'aPos'),
        uProj: gl.getUniformLocation(this.skyProg, 'uProj'),
        uView: gl.getUniformLocation(this.skyProg, 'uView'),
        uZenith: gl.getUniformLocation(this.skyProg, 'uZenith'),
        uHorizon: gl.getUniformLocation(this.skyProg, 'uHorizon'),
        uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
        uSunCol: gl.getUniformLocation(this.skyProg, 'uSunCol'),
        uStarAmt: gl.getUniformLocation(this.skyProg, 'uStarAmt')
      };

      this.waLoc = {
        aPos: gl.getAttribLocation(this.waterProg, 'aPos'),
        uProj: gl.getUniformLocation(this.waterProg, 'uProj'),
        uView: gl.getUniformLocation(this.waterProg, 'uView'),
        uTime: gl.getUniformLocation(this.waterProg, 'uTime'),
        uCamPos: gl.getUniformLocation(this.waterProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(this.waterProg, 'uSunDir'),
        uSunCol: gl.getUniformLocation(this.waterProg, 'uSunCol'),
        uFogCol: gl.getUniformLocation(this.waterProg, 'uFogCol'),
        uWaterDeep: gl.getUniformLocation(this.waterProg, 'uWaterDeep'),
        uWaterShallow: gl.getUniformLocation(this.waterProg, 'uWaterShallow'),
        uFogStart: gl.getUniformLocation(this.waterProg, 'uFogStart'),
        uFogEnd: gl.getUniformLocation(this.waterProg, 'uFogEnd')
      };

      this.proj = Mat4.create();
      this.view = Mat4.create();
      this.camPos = [0, 8, -14];

      this.skyMesh = this.buildSkyDome();
      this.waterMesh = this.buildWaterPlane();
      this.timeMode = 0; // 0: Day, 1: Sunset, 2: Night
      this.themes = [
        {
          name: 'DAY',
          zenith: [0.18, 0.50, 0.90],
          horizon: [0.76, 0.89, 0.98],
          sunDir: [0.58, 0.68, 0.45],
          sunCol: [1.0, 0.96, 0.88],
          skyAmbient: [0.52, 0.62, 0.78],
          groundAmbient: [0.28, 0.28, 0.24],
          fogCol: [0.74, 0.86, 0.95],
          waterDeep: [0.04, 0.26, 0.50],
          waterShallow: [0.10, 0.58, 0.72],
          fogStart: 190,
          fogEnd: 690,
          stars: 0,
          nightGlow: 0.15
        },
        {
          name: 'SUNSET',
          zenith: [0.19, 0.21, 0.48],
          horizon: [0.98, 0.52, 0.30],
          sunDir: [0.85, 0.17, -0.49],
          sunCol: [1.0, 0.62, 0.32],
          skyAmbient: [0.56, 0.40, 0.48],
          groundAmbient: [0.28, 0.18, 0.16],
          fogCol: [0.90, 0.54, 0.38],
          waterDeep: [0.08, 0.16, 0.34],
          waterShallow: [0.28, 0.34, 0.48],
          fogStart: 165,
          fogEnd: 620,
          stars: 0.22,
          nightGlow: 0.55
        },
        {
          name: 'NIGHT',
          zenith: [0.02, 0.04, 0.12],
          horizon: [0.09, 0.13, 0.26],
          sunDir: [-0.45, 0.55, 0.68],
          sunCol: [0.42, 0.52, 0.78],
          skyAmbient: [0.20, 0.25, 0.40],
          groundAmbient: [0.09, 0.11, 0.16],
          fogCol: [0.08, 0.11, 0.22],
          waterDeep: [0.01, 0.05, 0.14],
          waterShallow: [0.04, 0.14, 0.26],
          fogStart: 140,
          fogEnd: 540,
          stars: 0.95,
          nightGlow: 1.0
        }
      ];

      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    buildSkyDome() {
      const mb = new MeshBuilder();
      mb.addSphere(0, 0, 0, 1.0, 14, 24, [1, 1, 1]);
      return mb.build(this.gl);
    }

    buildWaterPlane() {
      const gl = this.gl;
      const pos = [];
      const size = 2400;
      const segs = 38;
      const step = size / segs;
      const y = -1.6;
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < segs; j++) {
          const x0 = -size * 0.5 + i * step;
          const z0 = -size * 0.5 + j * step;
          const x1 = x0 + step;
          const z1 = z0 + step;
          pos.push(
            x0, y, z0, x1, y, z0, x1, y, z1,
            x0, y, z0, x1, y, z1, x0, y, z1
          );
        }
      }
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
      return { buf, count: pos.length / 3 };
    }

    resize() {
      if (!this.gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, w, h);
      this.aspect = w / h;
    }

    getTheme() {
      return this.themes[this.timeMode];
    }

    beginFrame(eye, target, fovDeg, timeSec) {
      const gl = this.gl;
      const t = this.getTheme();
      this.camPos = eye;
      Mat4.perspective(this.proj, (fovDeg * Math.PI) / 180, this.aspect, 0.35, 1600);
      Mat4.lookAt(this.view, eye[0], eye[1], eye[2], target[0], target[1], target[2], 0, 1, 0);

      gl.clearColor(t.fogCol[0], t.fogCol[1], t.fogCol[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Draw Sky Dome
      gl.depthMask(false);
      gl.useProgram(this.skyProg);
      gl.disableVertexAttribArray(this.wLoc.aNorm);
      gl.disableVertexAttribArray(this.wLoc.aCol);
      gl.uniformMatrix4fv(this.sLoc.uProj, false, this.proj);
      gl.uniformMatrix4fv(this.sLoc.uView, false, this.view);
      gl.uniform3fv(this.sLoc.uZenith, t.zenith);
      gl.uniform3fv(this.sLoc.uHorizon, t.horizon);
      gl.uniform3fv(this.sLoc.uSunDir, t.sunDir);
      gl.uniform3fv(this.sLoc.uSunCol, t.sunCol);
      gl.uniform1f(this.sLoc.uStarAmt, t.stars);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyMesh.posBuf);
      gl.enableVertexAttribArray(this.sLoc.aPos);
      gl.vertexAttribPointer(this.sLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, this.skyMesh.count);
      gl.depthMask(true);

      // Prepare world shader globals
      gl.useProgram(this.worldProg);
      gl.uniformMatrix4fv(this.wLoc.uProj, false, this.proj);
      gl.uniformMatrix4fv(this.wLoc.uView, false, this.view);
      gl.uniform3fv(this.wLoc.uCamPos, eye);
      gl.uniform3fv(this.wLoc.uSunDir, t.sunDir);
      gl.uniform3fv(this.wLoc.uSunCol, t.sunCol);
      gl.uniform3fv(this.wLoc.uSkyAmbient, t.skyAmbient);
      gl.uniform3fv(this.wLoc.uGroundAmbient, t.groundAmbient);
      gl.uniform3fv(this.wLoc.uFogCol, t.fogCol);
      gl.uniform1f(this.wLoc.uFogStart, t.fogStart);
      gl.uniform1f(this.wLoc.uFogEnd, t.fogEnd);
      gl.uniform1f(this.wLoc.uNightGlow, t.nightGlow);

      this.curTime = timeSec;
    }

    drawMesh(mesh, modelMat, opts) {
      if (!mesh) return;
      const gl = this.gl;
      const o = opts || {};
      gl.uniformMatrix4fv(this.wLoc.uModel, false, modelMat);
      gl.uniform3fv(this.wLoc.uTint, o.tint || [1, 1, 1]);
      gl.uniform1f(this.wLoc.uEmissive, o.emissive !== undefined ? o.emissive : 0);
      gl.uniform1f(this.wLoc.uSpec, o.spec !== undefined ? o.spec : 0.12);
      gl.uniform1f(this.wLoc.uAlpha, o.alpha !== undefined ? o.alpha : 1);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(this.wLoc.aPos);
      gl.vertexAttribPointer(this.wLoc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
      gl.enableVertexAttribArray(this.wLoc.aNorm);
      gl.vertexAttribPointer(this.wLoc.aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colBuf);
      gl.enableVertexAttribArray(this.wLoc.aCol);
      gl.vertexAttribPointer(this.wLoc.aCol, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    drawWater() {
      const gl = this.gl;
      const t = this.getTheme();
      gl.useProgram(this.waterProg);
      gl.disableVertexAttribArray(this.wLoc.aNorm);
      gl.disableVertexAttribArray(this.wLoc.aCol);
      gl.uniformMatrix4fv(this.waLoc.uProj, false, this.proj);
      gl.uniformMatrix4fv(this.waLoc.uView, false, this.view);
      gl.uniform1f(this.waLoc.uTime, this.curTime || 0);
      gl.uniform3fv(this.waLoc.uCamPos, this.camPos);
      gl.uniform3fv(this.waLoc.uSunDir, t.sunDir);
      gl.uniform3fv(this.waLoc.uSunCol, t.sunCol);
      gl.uniform3fv(this.waLoc.uFogCol, t.fogCol);
      gl.uniform3fv(this.waLoc.uWaterDeep, t.waterDeep);
      gl.uniform3fv(this.waLoc.uWaterShallow, t.waterShallow);
      gl.uniform1f(this.waLoc.uFogStart, t.fogStart);
      gl.uniform1f(this.waLoc.uFogEnd, t.fogEnd);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.waterMesh.buf);
      gl.enableVertexAttribArray(this.waLoc.aPos);
      gl.vertexAttribPointer(this.waLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, this.waterMesh.count);

      // Restore world program for any translucent draws afterwards
      gl.useProgram(this.worldProg);
    }
  }

  window.MotoWorld.Engine = Engine;
  window.MotoWorld.MeshBuilder = MeshBuilder;
})();
