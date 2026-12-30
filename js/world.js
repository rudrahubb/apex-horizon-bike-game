(function () {
  window.MotoWorld = window.MotoWorld || {};
  const { clamp, lerp, smoothstep, fbm2, makeRng, mixColor, shadeColor } = window.MotoWorld.Math;
  const { MeshBuilder } = window.MotoWorld;

  const WORLD_RADIUS = 580;
  const RING_RADIUS = 230;
  const WATER_Y = -1.6;

  const DISTRICTS = [
    { id: 'marina', name: 'Coastal Marina', color: '#38bdf8', desc: 'Downtown skyline, glowing archway, boardwalk pier & palms.', spawn: { x: 0, z: -28, yaw: 0 } },
    { id: 'stunt', name: 'Aero Stunt Park', color: '#f97316', desc: '360m drag strip, boost pads, and giant launch mega-ramps.', spawn: { x: -290, z: -300, yaw: 0 } },
    { id: 'highlands', name: 'Emerald Highlands', color: '#22c55e', desc: 'Alpine mountain trails, pine forest & summit jump.', spawn: { x: -295, z: 265, yaw: 2.35 } },
    { id: 'desert', name: 'Sunset Dunes', color: '#facc15', desc: 'Golden canyon dunes, mesa rocks, cacti & desert jumps.', spawn: { x: 295, z: 265, yaw: -2.2 } },
    { id: 'sakura', name: 'Sakura Bay', color: '#f472b6', desc: 'Pink blossom coast, beach boardwalk & lighthouse cape.', spawn: { x: 310, z: -255, yaw: -0.9 } }
  ];

  // Ramp descriptors (shared between visual mesh and physics height/launch!)
  const RAMPS = [
    // Aero Stunt Park (SW)
    { x: -260, z: -210, w: 12, h: 4.5, l: 16, ry: 0, col: '#f97316' },
    { x: -260, z: -155, w: 12, h: 6.2, l: 20, ry: 0, col: '#ef4444' },
    { x: -225, z: -250, w: 14, h: 5.0, l: 18, ry: Math.PI, col: '#38bdf8' },
    { x: -330, z: -240, w: 14, h: 7.8, l: 24, ry: 0, col: '#facc15' },
    { x: -330, z: -165, w: 14, h: 6.5, l: 20, ry: Math.PI, col: '#a855f7' },
    // Downtown Plaza jump
    { x: 34, z: 60, w: 10, h: 3.4, l: 14, ry: 0, col: '#38bdf8' },
    { x: -34, z: -85, w: 10, h: 3.4, l: 14, ry: Math.PI, col: '#f97316' },
    // Drag strip end launch
    { x: -290, z: -105, w: 18, h: 8.5, l: 26, ry: 0, col: '#ec4899' },
    // Desert dune ramps (NE)
    { x: 260, z: 240, w: 12, h: 5.2, l: 18, ry: 0.4, col: '#eab308' },
    { x: 335, z: 300, w: 12, h: 6.4, l: 20, ry: -0.6, col: '#f97316' },
    { x: 240, z: 350, w: 12, h: 5.6, l: 18, ry: 2.3, col: '#ef4444' },
    // Highlands summit jump (NW)
    { x: -275, z: 270, w: 14, h: 6.8, l: 22, ry: 2.5, col: '#22c55e' },
    { x: -160, z: 295, w: 12, h: 5.0, l: 18, ry: 1.57, col: '#38bdf8' },
    // Sakura Bay beach jump (SE)
    { x: 305, z: -240, w: 12, h: 4.8, l: 17, ry: 0.7, col: '#f472b6' },
    { x: 210, z: -315, w: 12, h: 4.4, l: 16, ry: -1.1, col: '#facc15' }
  ];

  // Turbo boost pads placed on roads, drag strip, and approaches
  const BOOST_PADS = [
    { x: -290, z: -345, ry: 0, r: 6.5 },
    { x: -290, z: -230, ry: 0, r: 6.5 },
    { x: -290, z: -150, ry: 0, r: 6.5 },
    { x: 0, z: 120, ry: 0, r: 6.2 },
    { x: 165, z: 0, ry: Math.PI * 0.5, r: 6.2 },
    { x: 0, z: -RING_RADIUS, ry: Math.PI * 0.5, r: 6.5 },
    { x: -RING_RADIUS, z: 0, ry: 0, r: 6.5 },
    { x: 260, z: 210, ry: 0.4, r: 6.2 }
  ];

  class OpenWorld {
    constructor(gl) {
      this.gl = gl;
      this.colliders = []; // { x, z, r }
      this.stars = []; // collectible glowing rings
      this.rampList = RAMPS.map((r) => Object.assign({}, r));
      this.boostPads = BOOST_PADS.map((b) => Object.assign({}, b));
      this.aiRiders = [];

      this.buildAll(gl);
      this.initStars();
      this.initAIRiders();
    }

    isOnRoad(x, z) {
      const r = Math.hypot(x, z);
      const ringDist = Math.abs(r - RING_RADIUS);
      if (ringDist < 12) return 1 - smoothstep(8, 12, ringDist);

      // North-South & East-West avenues
      if (Math.abs(z) < 330 && Math.abs(x) < 11.5) return 1 - smoothstep(8, 11.5, Math.abs(x));
      if (Math.abs(x) < 330 && Math.abs(z) < 11.5) return 1 - smoothstep(8, 11.5, Math.abs(z));

      // Central Plaza circle
      if (r < 54) return 1 - smoothstep(46, 54, r);

      // Aero Drag Strip (SW)
      if (x > -304 && x < -276 && z > -395 && z < -105) return 1;

      return 0;
    }

    getZone(x, z) {
      if (Math.hypot(x, z) < 150) return DISTRICTS[0];
      if (x < -80 && z < -80) return DISTRICTS[1];
      if (x < 0 && z >= 0) return DISTRICTS[2];
      if (x >= 0 && z >= 0) return DISTRICTS[3];
      return DISTRICTS[4];
    }

    getBaseHeight(x, z) {
      const r = Math.hypot(x, z);
      // Coastline drop-off
      const edge = fbm2(x * 0.004 + 11.3, z * 0.004 - 5.2, 3) * 58;
      const islandMask = 1 - smoothstep(WORLD_RADIUS - 125 + edge, WORLD_RADIUS + 20 + edge, r);
      let h = lerp(-12, 1.4, islandMask);

      if (islandMask > 0.04) {
        // Biome elevation shaping
        const nwWeight = smoothstep(40, -190, x) * smoothstep(30, 190, z);
        const neWeight = smoothstep(-30, 190, x) * smoothstep(30, 190, z);
        const seWeight = smoothstep(-20, 210, x) * smoothstep(20, -180, z);

        // Emerald Highlands mountains (NW)
        const mNoise = fbm2(x * 0.0065 + 2.1, z * 0.0065 + 7.4, 4);
        const summit = Math.exp(-((x + 310) * (x + 310) + (z - 300) * (z - 300)) / (115 * 115));
        h += nwWeight * (mNoise * 26 + summit * 26);

        // Sunset Desert dunes (NE)
        const dune = Math.sin((x * 0.032 + z * 0.021) + fbm2(x * 0.01, z * 0.01, 2) * 3.0) * 0.5 + 0.5;
        h += neWeight * (dune * 8.5 + fbm2(x * 0.008, z * 0.008, 3) * 7.0);

        // Gentle coastal hills (Sakura Bay SE)
        h += seWeight * fbm2(x * 0.009 - 4, z * 0.009 + 3, 3) * 7.5;

        // Flatten Aero Stunt Park & Drag Strip (SW)
        const stuntFlat = smoothstep(-85, -135, x) * smoothstep(-75, -125, z) * islandMask;
        h = lerp(h, 1.8, stuntFlat * 0.94);

        // Flatten Downtown Marina core
        const cityFlat = 1 - smoothstep(95, 165, r);
        h = lerp(h, 1.8, cityFlat * 0.96);

        // Flatten ring highway & cross roads smoothly so driving feels amazing
        const road = this.isOnRoad(x, z);
        if (road > 0.01) {
          const ringTarget = r > 180 ? 2.1 : 1.8;
          h = lerp(h, ringTarget, road * 0.92);
        }
      }

      // Pier deck protruding south from Marina into bay!
      if (Math.abs(x) < 11 && z < -410 && z > -555) {
        h = Math.max(h, 2.2);
      }

      return h;
    }

    // Returns { height, onRamp, rampPitch, surface }
    sampleGround(x, z) {
      let h = this.getBaseHeight(x, z);
      let onRamp = false;
      let rampPitch = 0;
      let surface = 'GRASS';

      // Check boardwalk pier
      if (Math.abs(x) < 11 && z < -410 && z > -555) {
        surface = 'BOARDWALK';
      } else if (this.isOnRoad(x, z) > 0.45) {
        surface = 'ASPHALT';
      } else if (h < 0.25) {
        surface = 'SHALLOWS';
      } else {
        const zInfo = this.getZone(x, z);
        const r = Math.hypot(x, z);
        if (r > WORLD_RADIUS - 125) surface = 'SAND';
        else if (zInfo.id === 'desert') surface = 'SAND';
        else if (zInfo.id === 'highlands') surface = h > 16 ? 'ROCK' : 'GRASS';
        else if (zInfo.id === 'sakura') surface = 'GRASS';
        else if (zInfo.id === 'stunt') surface = 'DIRT';
      }

      // Ramp surface height checks
      for (let i = 0; i < this.rampList.length; i++) {
        const rm = this.rampList[i];
        const dx = x - rm.x;
        const dz = z - rm.z;
        const c = Math.cos(-rm.ry);
        const s = Math.sin(-rm.ry);
        const lx = dx * c + dz * s;
        const lz = -dx * s + dz * c;
        if (Math.abs(lx) <= rm.w * 0.5 + 0.4 && Math.abs(lz) <= rm.l * 0.5 + 0.2) {
          const t = clamp((lz + rm.l * 0.5) / rm.l, 0, 1);
          const baseY = this.getBaseHeight(rm.x, rm.z);
          const ry = baseY + t * rm.h;
          if (ry >= h - 0.5) {
            h = ry;
            onRamp = true;
            rampPitch = Math.atan2(rm.h, rm.l);
            surface = 'RAMP';
          }
        }
      }

      return { height: h, onRamp, rampPitch, surface };
    }

    getSurfaceProps(surface) {
      switch (surface) {
        case 'ASPHALT': return { grip: 1.0, drag: 1.0, dust: [0.85, 0.85, 0.88] };
        case 'RAMP': return { grip: 1.05, drag: 0.92, dust: [1.0, 0.85, 0.55] };
        case 'BOARDWALK': return { grip: 0.96, drag: 1.02, dust: [0.82, 0.72, 0.56] };
        case 'DIRT': return { grip: 0.88, drag: 1.06, dust: [0.76, 0.60, 0.42] };
        case 'SAND': return { grip: 0.76, drag: 1.16, dust: [0.94, 0.82, 0.56] };
        case 'ROCK': return { grip: 0.85, drag: 1.06, dust: [0.65, 0.64, 0.62] };
        case 'SHALLOWS': return { grip: 0.70, drag: 1.28, dust: [0.70, 0.90, 1.0] };
        default: return { grip: 0.86, drag: 1.08, dust: [0.46, 0.72, 0.34] };
      }
    }

    resolveCollisions(x, z, bikeR) {
      let nx = x, nz = z;
      let hit = false;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        const dx = nx - c.x;
        const dz = nz - c.z;
        const minD = c.r + bikeR;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = minD - d;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
          hit = true;
        }
      }
      // Keep inside outer ocean boundary (can splash in shallows!)
      const dist = Math.hypot(nx, nz);
      if (dist > 640) {
        const s = 640 / dist;
        nx *= s; nz *= s;
        hit = true;
      }
      return { x: nx, z: nz, hit };
    }

    buildAll(gl) {
      this.terrainMesh = this.buildTerrain(gl);
      this.buildRoadsAndMarkings(gl);
      this.buildCityAndLandmarks(gl);
      this.buildNatureAndProps(gl);
      this.buildRampsAndPads(gl);

      // Shared star ring mesh
      const sm = new MeshBuilder();
      sm.addTorusZ(0, 0, 0, 3.3, 0.42, 20, 8, [1.0, 0.84, 0.16]);
      sm.addBox(0, 0, 0, 1.1, 1.1, 1.1, [1.0, 0.96, 0.55], Math.PI / 4, Math.PI / 4, 0);
      this.starMesh = sm.build(gl);

      // Shadow blob mesh
      const shm = new MeshBuilder();
      shm.addCylinder(0, 0.04, 0, 0.95, 0.95, 0.02, 14, [0.02, 0.03, 0.05]);
      this.shadowMesh = shm.build(gl);

      // Particle cube mesh
      const pm = new MeshBuilder();
      pm.addBox(0, 0, 0, 0.42, 0.42, 0.42, [1, 1, 1]);
      this.particleMesh = pm.build(gl);
    }

    buildTerrain(gl) {
      const N = 112;
      const size = 1280;
      const step = size / N;
      const half = size * 0.5;
      const mb = new MeshBuilder();

      const heights = [];
      for (let iz = 0; iz <= N; iz++) {
        heights[iz] = [];
        for (let ix = 0; ix <= N; ix++) {
          heights[iz][ix] = this.getBaseHeight(-half + ix * step, -half + iz * step);
        }
      }

      const normAt = (ix, iz) => {
        const l = heights[iz][Math.max(0, ix - 1)];
        const r = heights[iz][Math.min(N, ix + 1)];
        const d = heights[Math.max(0, iz - 1)][ix];
        const u = heights[Math.min(N, iz + 1)][ix];
        let nx = l - r, ny = 2 * step, nz = d - u;
        const len = Math.hypot(nx, ny, nz) || 1;
        return [nx / len, ny / len, nz / len];
      };

      const colorAt = (x, z, h, ny) => {
        const r = Math.hypot(x, z);
        const road = this.isOnRoad(x, z);
        if (road > 0.5) return [0.19, 0.21, 0.24];
        if (h < -0.4) return [0.76, 0.68, 0.50];
        if (h < 1.35 || r > WORLD_RADIUS - 115) return [0.91, 0.82, 0.60];

        const zInfo = this.getZone(x, z);
        const jitter = fbm2(x * 0.03, z * 0.03, 2) * 0.14 - 0.07;

        let c = [0.28, 0.62, 0.26];
        if (zInfo.id === 'marina') c = [0.30, 0.62, 0.34];
        else if (zInfo.id === 'stunt') c = [0.56, 0.50, 0.38];
        else if (zInfo.id === 'highlands') {
          c = h > 21 ? [0.50, 0.51, 0.53] : h > 11 ? [0.20, 0.48, 0.24] : [0.26, 0.60, 0.28];
        } else if (zInfo.id === 'desert') {
          c = ny < 0.82 ? [0.78, 0.42, 0.25] : [0.92, 0.74, 0.42];
        } else if (zInfo.id === 'sakura') {
          c = mixColor([0.32, 0.64, 0.34], [0.88, 0.62, 0.72], smoothstep(0.62, 0.85, fbm2(x * 0.025, z * 0.025, 2)) * 0.35);
        }

        if (road > 0.05) c = mixColor(c, [0.26, 0.28, 0.31], road);
        if (ny < 0.76 && zInfo.id !== 'desert') c = mixColor(c, [0.46, 0.46, 0.48], 0.55);
        return shadeColor(c, 1 + jitter);
      };

      for (let iz = 0; iz < N; iz++) {
        for (let ix = 0; ix < N; ix++) {
          const x0 = -half + ix * step, z0 = -half + iz * step;
          const x1 = x0 + step, z1 = z0 + step;
          const p00 = [x0, heights[iz][ix], z0];
          const p10 = [x1, heights[iz][ix + 1], z0];
          const p01 = [x0, heights[iz + 1][ix], z1];
          const p11 = [x1, heights[iz + 1][ix + 1], z1];
          const n00 = normAt(ix, iz), n10 = normAt(ix + 1, iz);
          const n01 = normAt(ix, iz + 1), n11 = normAt(ix + 1, iz + 1);
          const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
          const ch = (p00[1] + p10[1] + p01[1] + p11[1]) * 0.25;
          const c = colorAt(cx, cz, ch, n00[1]);
          mb.pushTri(p00, p01, p11, n00, n01, n11, c);
          mb.pushTri(p00, p11, p10, n00, n11, n10, c);
        }
      }

      return mb.build(gl);
    }

    buildRoadsAndMarkings(gl) {
      const roadMb = new MeshBuilder();
      const emitMb = new MeshBuilder();

      const ROAD_COL = [0.16, 0.18, 0.22];
      const STRIPE_W = [0.92, 0.94, 0.96];
      const STRIPE_Y = [0.98, 0.80, 0.20];

      // Ring Highway smooth ribbon + center dashes
      const segs = 96;
      const rw = 10.5;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const rIn = RING_RADIUS - rw, rOut = RING_RADIUS + rw;
        const p0 = [Math.cos(a0) * rIn, this.getBaseHeight(Math.cos(a0) * rIn, Math.sin(a0) * rIn) + 0.16, Math.sin(a0) * rIn];
        const p1 = [Math.cos(a0) * rOut, this.getBaseHeight(Math.cos(a0) * rOut, Math.sin(a0) * rOut) + 0.16, Math.sin(a0) * rOut];
        const p2 = [Math.cos(a1) * rOut, this.getBaseHeight(Math.cos(a1) * rOut, Math.sin(a1) * rOut) + 0.16, Math.sin(a1) * rOut];
        const p3 = [Math.cos(a1) * rIn, this.getBaseHeight(Math.cos(a1) * rIn, Math.sin(a1) * rIn) + 0.16, Math.sin(a1) * rIn];
        roadMb.pushQuad(p0, p3, p2, p1, [0, 1, 0], ROAD_COL);

        if (i % 2 === 0) {
          const mx = Math.cos((a0 + a1) * 0.5) * RING_RADIUS;
          const mz = Math.sin((a0 + a1) * 0.5) * RING_RADIUS;
          const my = this.getBaseHeight(mx, mz) + 0.24;
          roadMb.addBox(mx, my, mz, 0.55, 0.06, 6.2, STRIPE_Y, 0, -(a0 + a1) * 0.5, 0);
        }
      }

      // Cross Boulevards
      for (let t = -310; t <= 310; t += 16) {
        if (Math.abs(t) > 52) {
          const y1 = this.getBaseHeight(0, t) + 0.17;
          roadMb.addBox(0, y1, t, 19, 0.08, 16.5, ROAD_COL);
          roadMb.addBox(0, y1 + 0.06, t, 0.5, 0.05, 6.5, STRIPE_Y);

          const y2 = this.getBaseHeight(t, 0) + 0.17;
          roadMb.addBox(t, y2, 0, 16.5, 0.08, 19, ROAD_COL);
          roadMb.addBox(t, y2 + 0.06, 0, 6.5, 0.05, 0.5, STRIPE_Y);
        }
      }

      // Central Plaza paved circle
      roadMb.addCylinder(0, 1.92, 0, 50, 50, 0.12, 32, [0.24, 0.27, 0.32]);
      emitMb.addBox(0, 1.99, 0, 14, 0.04, 14, [0.18, 0.72, 0.96], 0, Math.PI / 4, 0);

      // Drag Strip (SW Aero Stunt Park)
      for (let z = -390; z <= -115; z += 18) {
        const y = this.getBaseHeight(-290, z) + 0.18;
        roadMb.addBox(-290, y, z, 26, 0.08, 18.5, [0.14, 0.15, 0.18]);
        roadMb.addBox(-290, y + 0.06, z, 0.65, 0.05, 18, STRIPE_W);
        roadMb.addBox(-302.5, y + 0.06, z, 0.6, 0.05, 18, z % 36 === 0 ? [0.92, 0.20, 0.20] : STRIPE_W);
        roadMb.addBox(-277.5, y + 0.06, z, 0.6, 0.05, 18, z % 36 === 0 ? [0.92, 0.20, 0.20] : STRIPE_W);
      }

      // Boardwalk Pier (South Peninsula)
      const wood = [0.60, 0.44, 0.28];
      roadMb.addBox(0, 2.0, -482, 22, 0.6, 150, wood);
      for (let z = -420; z >= -550; z -= 18) {
        roadMb.addBox(-10.5, 3.0, z, 0.8, 1.6, 0.8, [0.46, 0.32, 0.18]);
        roadMb.addBox(10.5, 3.0, z, 0.8, 1.6, 0.8, [0.46, 0.32, 0.18]);
        emitMb.addSphere(-10.5, 4.1, z, 0.42, 6, 8, [1.0, 0.88, 0.56]);
        emitMb.addSphere(10.5, 4.1, z, 0.42, 6, 8, [1.0, 0.88, 0.56]);
      }

      this.roadsMesh = roadMb.build(gl);
      this.roadGlowMesh = emitMb.build(gl);
    }

    buildCityAndLandmarks(gl) {
      const solid = new MeshBuilder();
      const glow = new MeshBuilder();
      const rng = makeRng(2026);

      // 1. GIANT GLOWING APEX ARCHWAY at Central Plaza
      const archY = 1.9;
      solid.addBox(-22, archY + 13, 28, 4.5, 26, 4.5, [0.92, 0.94, 0.98], 0, 0, -0.18);
      solid.addBox(22, archY + 13, 28, 4.5, 26, 4.5, [0.92, 0.94, 0.98], 0, 0, 0.18);
      solid.addBox(0, archY + 25.5, 28, 44, 4.2, 5.2, [0.16, 0.22, 0.32]);
      glow.addBox(0, archY + 25.5, 25.2, 42, 1.4, 0.6, [0.22, 0.85, 1.0]);
      glow.addBox(0, archY + 25.5, 30.8, 42, 1.4, 0.6, [1.0, 0.48, 0.18]);
      this.colliders.push({ x: -22, z: 28, r: 3.4 }, { x: 22, z: 28, r: 3.4 });

      // 2. Downtown Skyscrapers (grouped around the 4 corners of Central Plaza!)
      const palettes = [
        [0.82, 0.86, 0.92],
        [0.26, 0.34, 0.46],
        [0.74, 0.80, 0.88],
        [0.20, 0.26, 0.36],
        [0.88, 0.84, 0.78]
      ];
      const placed = [];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          for (let k = 0; k < 10; k++) {
            const bx = sx * (44 + rng() * 115);
            const bz = sz * (44 + rng() * 115);
            if (Math.hypot(bx, bz) > 195 || Math.hypot(bx, bz) < 62) continue;
            if (Math.abs(bx) < 30 || Math.abs(bz) < 30) continue;
            const bw = 15 + rng() * 14;
            const bd = 15 + rng() * 14;
            let overlap = false;
            for (const p of placed) {
              if (Math.hypot(bx - p.x, bz - p.z) < (bw + p.w) * 0.65) { overlap = true; break; }
            }
            if (overlap) continue;
            placed.push({ x: bx, z: bz, w: bw });

            const bh = 22 + rng() * 68;
            const by = this.getBaseHeight(bx, bz);
            const col = palettes[Math.floor(rng() * palettes.length)];
            solid.addBox(bx, by + bh * 0.5, bz, bw, bh, bd, col);
            solid.addBox(bx, by + bh + 1.5, bz, bw * 0.72, 3, bd * 0.72, shadeColor(col, 0.75));

            // Glowing window strips on building sides
            const winCol = rng() > 0.35 ? [0.98, 0.88, 0.60] : [0.42, 0.84, 1.0];
            const floors = Math.floor(bh / 8);
            for (let f = 1; f < floors; f++) {
              const fy = by + f * 7.6;
              glow.addBox(bx, fy, bz + bd * 0.51, bw * 0.78, 1.5, 0.16, winCol);
              glow.addBox(bx, fy, bz - bd * 0.51, bw * 0.78, 1.5, 0.16, winCol);
              glow.addBox(bx + bw * 0.51, fy, bz, 0.16, 1.5, bd * 0.78, winCol);
              glow.addBox(bx - bw * 0.51, fy, bz, 0.16, 1.5, bd * 0.78, winCol);
            }
            // Rooftop beacon
            if (bh > 58) {
              solid.addCylinder(bx, by + bh + 8, bz, 0.25, 0.5, 12, 6, [0.85, 0.85, 0.88]);
              glow.addSphere(bx, by + bh + 14.2, bz, 0.75, 6, 8, [1.0, 0.2, 0.2]);
            }
            this.colliders.push({ x: bx, z: bz, r: Math.max(bw, bd) * 0.55 });
          }
        }
      }

      // 3. Lighthouse on South Boardwalk Pier!
      solid.addCylinder(0, 16, -545, 3.6, 5.8, 28, 12, [0.94, 0.94, 0.96]);
      solid.addCylinder(0, 11, -545, 4.9, 5.3, 6, 12, [0.88, 0.18, 0.18]);
      solid.addCylinder(0, 22, -545, 4.0, 4.4, 5, 12, [0.88, 0.18, 0.18]);
      glow.addCylinder(0, 32, -545, 2.8, 2.8, 4.2, 12, [1.0, 0.95, 0.65]);
      solid.addCone(0, 36.5, -545, 3.8, 5, 12, [0.82, 0.16, 0.18]);
      this.colliders.push({ x: 0, z: -545, r: 6.2 });

      // 4. Drag Strip Start/Finish Gantry (Aero Stunt Park)
      const gY = this.getBaseHeight(-290, -345);
      solid.addBox(-306, gY + 6, -345, 2.2, 12, 2.2, [0.22, 0.25, 0.30]);
      solid.addBox(-274, gY + 6, -345, 2.2, 12, 2.2, [0.22, 0.25, 0.30]);
      solid.addBox(-290, gY + 11.5, -345, 34, 2.8, 2.8, [0.16, 0.18, 0.22]);
      glow.addBox(-290, gY + 11.5, -343.4, 28, 1.1, 0.4, [0.22, 0.92, 0.55]);
      this.colliders.push({ x: -306, z: -345, r: 1.6 }, { x: -274, z: -345, r: 1.6 });

      // 5. Radio Tower atop Emerald Highlands Summit (NW)
      const rY = this.getBaseHeight(-310, 300);
      solid.addCylinder(-310, rY + 22, 300, 0.8, 3.4, 44, 6, [0.88, 0.20, 0.20]);
      solid.addCylinder(-310, rY + 34, 300, 2.6, 2.6, 1.5, 8, [0.95, 0.95, 0.98]);
      glow.addSphere(-310, rY + 44.5, 300, 1.3, 8, 8, [1.0, 0.22, 0.22]);
      this.colliders.push({ x: -310, z: 300, r: 3.8 });

      // 6. Desert Mesa Rock Arches (NE)
      const mesas = [
        { x: 255, z: 315, w: 28, h: 30, d: 22 },
        { x: 365, z: 245, w: 34, h: 38, d: 26 },
        { x: 310, z: 395, w: 30, h: 26, d: 24 },
        { x: 185, z: 385, w: 22, h: 22, d: 18 }
      ];
      for (const m of mesas) {
        const my = this.getBaseHeight(m.x, m.z);
        solid.addBox(m.x, my + m.h * 0.45, m.z, m.w, m.h, m.d, [0.76, 0.36, 0.20]);
        solid.addBox(m.x, my + m.h * 0.92, m.z, m.w * 1.06, 3.5, m.d * 1.06, [0.86, 0.46, 0.28]);
        this.colliders.push({ x: m.x, z: m.z, r: Math.max(m.w, m.d) * 0.54 });
      }

      // 7. Streetlamps along Ring Highway
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const lx = Math.cos(a) * (RING_RADIUS + 13.5);
        const lz = Math.sin(a) * (RING_RADIUS + 13.5);
        if (Math.abs(lx) < 16 || Math.abs(lz) < 16) continue;
        const ly = this.getBaseHeight(lx, lz);
        if (ly < 0.2) continue;
        solid.addCylinder(lx, ly + 4.5, lz, 0.16, 0.24, 9, 6, [0.28, 0.32, 0.38]);
        glow.addSphere(lx, ly + 9.2, lz, 0.55, 6, 8, [1.0, 0.92, 0.68]);
      }

      this.cityMesh = solid.build(gl);
      this.cityGlowMesh = glow.build(gl);
    }

    buildNatureAndProps(gl) {
      const mb = new MeshBuilder();
      const rng = makeRng(777);

      const addPine = (x, y, z, s) => {
        mb.addCylinder(x, y + 2.2 * s, z, 0.32 * s, 0.48 * s, 4.4 * s, 6, [0.38, 0.24, 0.14]);
        mb.addCone(x, y + 5.8 * s, z, 3.2 * s, 5.2 * s, 7, [0.12, 0.42, 0.20]);
        mb.addCone(x, y + 8.6 * s, z, 2.5 * s, 4.6 * s, 7, [0.16, 0.50, 0.24]);
        mb.addCone(x, y + 11.2 * s, z, 1.7 * s, 3.8 * s, 7, [0.22, 0.58, 0.28]);
        this.colliders.push({ x, z, r: 0.75 * s });
      };

      const addPalm = (x, y, z, s) => {
        mb.addCylinder(x, y + 4.2 * s, z, 0.24 * s, 0.42 * s, 8.4 * s, 6, [0.54, 0.38, 0.22], 0.08, 0, 0.05);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          mb.addBox(x + Math.cos(a) * 1.9 * s, y + 8.4 * s, z + Math.sin(a) * 1.9 * s, 3.6 * s, 0.22 * s, 0.9 * s, [0.22, 0.66, 0.24], 0.22, -a, 0.24);
        }
        this.colliders.push({ x, z, r: 0.65 * s });
      };

      const addSakura = (x, y, z, s) => {
        mb.addCylinder(x, y + 2.4 * s, z, 0.32 * s, 0.48 * s, 4.8 * s, 6, [0.36, 0.22, 0.16]);
        mb.addSphere(x, y + 6.4 * s, z, 3.2 * s, 6, 8, [0.98, 0.66, 0.80], 1.15, 0.82, 1.15);
        mb.addSphere(x + 1.4 * s, y + 5.8 * s, z + 0.8 * s, 2.0 * s, 5, 7, [1.0, 0.78, 0.88], 1.1, 0.8, 1.1);
        this.colliders.push({ x, z, r: 0.72 * s });
      };

      const addCactus = (x, y, z, s) => {
        const col = [0.20, 0.56, 0.26];
        mb.addCylinder(x, y + 2.4 * s, z, 0.44 * s, 0.48 * s, 4.8 * s, 7, col);
        mb.addBox(x + 0.9 * s, y + 2.8 * s, z, 1.4 * s, 0.55 * s, 0.55 * s, col);
        mb.addCylinder(x + 1.5 * s, y + 3.6 * s, z, 0.32 * s, 0.35 * s, 1.9 * s, 6, col);
        mb.addBox(x - 0.9 * s, y + 2.2 * s, z, 1.4 * s, 0.55 * s, 0.55 * s, col);
        mb.addCylinder(x - 1.5 * s, y + 3.0 * s, z, 0.32 * s, 0.35 * s, 1.6 * s, 6, col);
        this.colliders.push({ x, z, r: 0.68 * s });
      };

      const addRock = (x, y, z, s) => {
        mb.addSphere(x, y + 0.8 * s, z, 2.0 * s, 5, 7, [0.54, 0.54, 0.56], 1.25, 0.72, 1.05);
        this.colliders.push({ x, z, r: 1.8 * s });
      };

      for (let i = 0; i < 340; i++) {
        const a = rng() * Math.PI * 2;
        const rad = 125 + Math.sqrt(rng()) * 410;
        const x = Math.cos(a) * rad;
        const z = Math.sin(a) * rad;
        if (this.isOnRoad(x, z) > 0.15) continue;
        // Keep Aero Stunt Park drag strip & ramp approaches clear
        if (x > -360 && x < -190 && z > -400 && z < -100) continue;
        const h = this.getBaseHeight(x, z);
        if (h < 1.2) continue;

        const zone = this.getZone(x, z);
        const s = 0.85 + rng() * 0.75;
        if (zone.id === 'highlands') {
          if (rng() > 0.15) addPine(x, h, z, s); else addRock(x, h, z, s);
        } else if (zone.id === 'desert') {
          if (rng() > 0.32) addCactus(x, h, z, s); else addRock(x, h, z, s * 1.1);
        } else if (zone.id === 'sakura') {
          if (rad > 395) addPalm(x, h, z, s); else addSakura(x, h, z, s);
        } else {
          if (rad > 360 || zone.id === 'marina') addPalm(x, h, z, s); else addPine(x, h, z, s * 0.9);
        }
      }

      // Extra palms framing Central Plaza
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const px = Math.cos(a) * 56;
        const pz = Math.sin(a) * 56;
        if (Math.abs(px) < 16 || Math.abs(pz) < 16) continue;
        addPalm(px, this.getBaseHeight(px, pz), pz, 1.1);
      }

      this.natureMesh = mb.build(gl);
    }

    buildRampsAndPads(gl) {
      const solid = new MeshBuilder();
      const glow = new MeshBuilder();
      const { hexToRgb } = window.MotoWorld.Math;

      for (const r of this.rampList) {
        const baseY = this.getBaseHeight(r.x, r.z);
        const topCol = hexToRgb(r.col);
        solid.addRamp(r.x, baseY, r.z, r.w, r.h, r.l, topCol, shadeColor(topCol, 0.55), r.ry);
        // Glowing side chevrons along launch lip
        const lipX = r.x + Math.sin(r.ry) * (r.l * 0.48);
        const lipZ = r.z + Math.cos(r.ry) * (r.l * 0.48);
        glow.addBox(lipX, baseY + r.h + 0.12, lipZ, r.w, 0.25, 0.65, [1.0, 0.96, 0.55], 0, r.ry, 0);
      }

      for (const b of this.boostPads) {
        const by = this.getBaseHeight(b.x, b.z) + 0.24;
        glow.addBox(b.x, by, b.z, 7.5, 0.12, 11.5, [0.10, 0.92, 1.0], 0, b.ry, 0);
        solid.addBox(b.x, by + 0.08, b.z, 5.2, 0.08, 2.2, [1.0, 0.98, 0.65], 0, b.ry, 0);
        solid.addBox(b.x, by + 0.08, b.z - Math.cos(b.ry) * 3.2, 5.2, 0.08, 2.2, [1.0, 0.98, 0.65], 0, b.ry, 0);
      }

      this.rampMesh = solid.build(gl);
      this.rampGlowMesh = glow.build(gl);
    }

    initStars() {
      const coords = [
        [0, 62], [0, -140], [120, 0], [-120, 0],
        [RING_RADIUS, 0], [-RING_RADIUS, 0], [0, RING_RADIUS], [0, -RING_RADIUS],
        [0, -470], [0, -525],
        [-290, -290], [-290, -170], [-260, -145], [-330, -225],
        [-275, 270], [-210, 295],
        [260, 240], [335, 300],
        [305, -240], [210, -315]
      ];
      this.stars = coords.map((p, idx) => {
        const s = this.sampleGround(p[0], p[1]);
        return { id: idx, x: p[0], y: s.height + 3.8, z: p[1], collected: false };
      });
    }

    initAIRiders() {
      const colors = ['#f43f5e', '#38bdf8', '#a3e635', '#fb923c', '#c084fc', '#facc15'];
      for (let i = 0; i < 6; i++) {
        this.aiRiders.push({
          angle: (i / 6) * Math.PI * 2,
          dir: i % 2 === 0 ? 1 : -1,
          speed: (0.14 + (i % 3) * 0.03) * (i % 2 === 0 ? 1 : -1),
          lane: i % 2 === 0 ? RING_RADIUS - 4.5 : RING_RADIUS + 4.5,
          bikeIdx: (i * 2) % 10,
          color: colors[i],
          x: 0, y: 0, z: 0, yaw: 0, wheelRot: 0
        });
      }
    }

    updateAI(dt) {
      for (const ai of this.aiRiders) {
        ai.angle += ai.speed * dt;
        ai.x = Math.cos(ai.angle) * ai.lane;
        ai.z = Math.sin(ai.angle) * ai.lane;
        ai.y = this.getBaseHeight(ai.x, ai.z);
        const vx = -Math.sin(ai.angle) * ai.dir;
        const vz = Math.cos(ai.angle) * ai.dir;
        ai.yaw = Math.atan2(vx, vz);
        ai.wheelRot += Math.abs(ai.speed) * ai.lane * dt * 2.2;
      }
    }
  }

  OpenWorld.DISTRICTS = DISTRICTS;
  OpenWorld.RING_RADIUS = RING_RADIUS;
  OpenWorld.WATER_Y = WATER_Y;
  window.MotoWorld.OpenWorld = OpenWorld;
})();
