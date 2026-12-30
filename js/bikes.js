(function () {
  window.MotoWorld = window.MotoWorld || {};
  const { hexToRgb, shadeColor } = window.MotoWorld.Math;
  const { MeshBuilder } = window.MotoWorld;

  const BIKE_SPECS = [
    {
      id: 'viper',
      name: 'Viper R1',
      category: 'SUPERBIKE',
      style: 'sport',
      engine: 'Inline-4 · 998cc',
      desc: 'Track-bred superbike with razor cornering, twin aero fairings, and a screaming inline-4.',
      defaultColor: '#e11d48',
      accentColor: '#f8fafc',
      glowColor: '#fde68a',
      swatches: ['#e11d48', '#2563eb', '#16a34a', '#f97316', '#f8fafc', '#18181b'],
      stats: { speed: 94, accel: 92, handling: 95, offroad: 42, jump: 70 },
      phys: {
        maxSpeed: 84, accel: 38, brake: 48, turnRate: 2.55, offroadGrip: 0.62,
        jumpBoost: 1.0, wheelieMax: 0.52, nitroPower: 26, driftGrip: 0.72,
        wheelBase: 1.56, wheelR: 0.36, rearW: 0.16, frontW: 0.12
      },
      audio: { wave1: 'sawtooth', wave2: 'triangle', baseFreq: 92, freqSpan: 280, harmonic: 2.0, cutoff: 650, gears: 6, vol: 0.9 }
    },
    {
      id: 'dunecross',
      name: 'DuneCross 450',
      category: 'MOTOCROSS',
      style: 'dirt',
      engine: 'Single 2T · 450cc',
      desc: 'Featherweight dirt rocket built to fly off canyon ramps and tear across sand & dirt.',
      defaultColor: '#84cc16',
      accentColor: '#18181b',
      glowColor: '#fef08a',
      swatches: ['#84cc16', '#f97316', '#3b82f6', '#ef4444', '#facc15', '#e2e8f0'],
      stats: { speed: 72, accel: 86, handling: 90, offroad: 99, jump: 98 },
      phys: {
        maxSpeed: 64, accel: 36, brake: 42, turnRate: 2.75, offroadGrip: 0.98,
        jumpBoost: 1.24, wheelieMax: 0.68, nitroPower: 22, driftGrip: 0.66,
        wheelBase: 1.62, wheelR: 0.42, rearW: 0.12, frontW: 0.10
      },
      audio: { wave1: 'square', wave2: 'sawtooth', baseFreq: 76, freqSpan: 230, harmonic: 1.5, cutoff: 520, gears: 5, vol: 0.78 }
    },
    {
      id: 'ironhorse',
      name: 'IronHorse 1800',
      category: 'CRUISER',
      style: 'chopper',
      engine: 'V-Twin · 1800cc',
      desc: 'Long raked fork, ape-hanger bars, twin chrome side pipes, and thunderous highway torque.',
      defaultColor: '#1d4ed8',
      accentColor: '#cbd5e1',
      glowColor: '#fde68a',
      swatches: ['#1d4ed8', '#111827', '#991b1b', '#047857', '#d97706', '#6b21a8'],
      stats: { speed: 80, accel: 74, handling: 68, offroad: 48, jump: 56 },
      phys: {
        maxSpeed: 70, accel: 30, brake: 36, turnRate: 1.95, offroadGrip: 0.68,
        jumpBoost: 0.88, wheelieMax: 0.44, nitroPower: 24, driftGrip: 0.75,
        wheelBase: 1.98, wheelR: 0.37, rearW: 0.22, frontW: 0.12
      },
      audio: { wave1: 'sawtooth', wave2: 'square', baseFreq: 38, freqSpan: 115, harmonic: 1.98, cutoff: 290, gears: 5, vol: 1.0 }
    },
    {
      id: 'voltx',
      name: 'VoltX-9',
      category: 'ELECTRIC',
      style: 'cyber',
      engine: 'Dual Flux Drive',
      desc: 'Futuristic silent hyperbike with glowing neon rims, monocoque shell, and instant torque.',
      defaultColor: '#0f172a',
      accentColor: '#22d3ee',
      glowColor: '#22d3ee',
      swatches: ['#0f172a', '#e2e8f0', '#312e81', '#134e4a', '#4c1d95', '#7f1d1d'],
      stats: { speed: 92, accel: 98, handling: 90, offroad: 60, jump: 80 },
      phys: {
        maxSpeed: 82, accel: 46, brake: 50, turnRate: 2.45, offroadGrip: 0.74,
        jumpBoost: 1.08, wheelieMax: 0.56, nitroPower: 28, driftGrip: 0.70,
        wheelBase: 1.66, wheelR: 0.38, rearW: 0.19, frontW: 0.14
      },
      audio: { wave1: 'sine', wave2: 'triangle', baseFreq: 180, freqSpan: 520, harmonic: 2.02, cutoff: 1400, gears: 1, vol: 0.62 }
    },
    {
      id: 'caferacer',
      name: 'CafeRacer 75',
      category: 'CLASSIC',
      style: 'cafe',
      engine: 'Parallel Twin · 750cc',
      desc: 'Timeless vintage icon with ribbed tan leather seat, round chrome lamp, and dual megaphones.',
      defaultColor: '#15803d',
      accentColor: '#eab308',
      glowColor: '#fef3c7',
      swatches: ['#15803d', '#991b1b', '#1e3a8a', '#f8fafc', '#27272a', '#b45309'],
      stats: { speed: 76, accel: 76, handling: 88, offroad: 62, jump: 72 },
      phys: {
        maxSpeed: 68, accel: 31, brake: 40, turnRate: 2.42, offroadGrip: 0.74,
        jumpBoost: 0.98, wheelieMax: 0.50, nitroPower: 21, driftGrip: 0.70,
        wheelBase: 1.54, wheelR: 0.37, rearW: 0.13, frontW: 0.11
      },
      audio: { wave1: 'triangle', wave2: 'sawtooth', baseFreq: 55, freqSpan: 170, harmonic: 2.0, cutoff: 420, gears: 5, vol: 0.92 }
    },
    {
      id: 'titan',
      name: 'Titan ADV 1250',
      category: 'ADVENTURE',
      style: 'adv',
      engine: 'Boxer Twin · 1254cc',
      desc: 'Go-anywhere expedition machine equipped with aluminum pannier cases, tall screen, and fog lamps.',
      defaultColor: '#ea580c',
      accentColor: '#d6d3d1',
      glowColor: '#fef9c3',
      swatches: ['#ea580c', '#0284c7', '#4d7c0f', '#f8fafc', '#334155', '#b91c1c'],
      stats: { speed: 79, accel: 78, handling: 78, offroad: 94, jump: 84 },
      phys: {
        maxSpeed: 71, accel: 32, brake: 42, turnRate: 2.18, offroadGrip: 0.95,
        jumpBoost: 1.12, wheelieMax: 0.54, nitroPower: 23, driftGrip: 0.74,
        wheelBase: 1.70, wheelR: 0.41, rearW: 0.16, frontW: 0.12
      },
      audio: { wave1: 'sawtooth', wave2: 'triangle', baseFreq: 50, freqSpan: 155, harmonic: 1.5, cutoff: 380, gears: 6, vol: 0.95 }
    },
    {
      id: 'nukestreet',
      name: 'NukeStreet 900',
      category: 'NAKED',
      style: 'street',
      engine: 'Triple · 890cc',
      desc: 'Aggressive streetfighter with exposed trellis frame, twin-stack headlight, and effortless wheelies.',
      defaultColor: '#eab308',
      accentColor: '#1f2937',
      glowColor: '#e0f2fe',
      swatches: ['#eab308', '#f97316', '#ef4444', '#06b6d4', '#a855f7', '#e5e7eb'],
      stats: { speed: 88, accel: 90, handling: 94, offroad: 56, jump: 82 },
      phys: {
        maxSpeed: 78, accel: 37, brake: 46, turnRate: 2.65, offroadGrip: 0.70,
        jumpBoost: 1.06, wheelieMax: 0.66, nitroPower: 25, driftGrip: 0.68,
        wheelBase: 1.52, wheelR: 0.36, rearW: 0.17, frontW: 0.12
      },
      audio: { wave1: 'sawtooth', wave2: 'triangle', baseFreq: 74, freqSpan: 245, harmonic: 1.5, cutoff: 580, gears: 6, vol: 0.92 }
    },
    {
      id: 'vespaluna',
      name: 'VespaLuna 300',
      category: 'SCOOTER',
      style: 'scooter',
      engine: 'Single · 278cc',
      desc: 'Charming coastal cruiser with step-through floorboard, rounded shield, and hyper-nimble handling.',
      defaultColor: '#2dd4bf',
      accentColor: '#fef3c7',
      glowColor: '#fef9c3',
      swatches: ['#2dd4bf', '#fb7185', '#fde047', '#60a5fa', '#f8fafc', '#c084fc'],
      stats: { speed: 58, accel: 72, handling: 99, offroad: 65, jump: 76 },
      phys: {
        maxSpeed: 54, accel: 29, brake: 38, turnRate: 3.1, offroadGrip: 0.76,
        jumpBoost: 1.02, wheelieMax: 0.45, nitroPower: 20, driftGrip: 0.68,
        wheelBase: 1.38, wheelR: 0.28, rearW: 0.12, frontW: 0.11
      },
      audio: { wave1: 'triangle', wave2: 'sine', baseFreq: 68, freqSpan: 155, harmonic: 2.0, cutoff: 420, gears: 1, vol: 0.72 }
    },
    {
      id: 'sandhog',
      name: 'SandHog 6x',
      category: 'SCRAMBLER',
      style: 'fat',
      engine: 'Thumper · 650cc',
      desc: 'Ultra-fat balloon tires and high twin pipes made to float over dunes, rocks, and boardwalks.',
      defaultColor: '#f97316',
      accentColor: '#374151',
      glowColor: '#fde68a',
      swatches: ['#f97316', '#dc2626', '#65a30d', '#0284c7', '#78716c', '#eab308'],
      stats: { speed: 70, accel: 80, handling: 82, offroad: 97, jump: 90 },
      phys: {
        maxSpeed: 62, accel: 34, brake: 40, turnRate: 2.38, offroadGrip: 1.0,
        jumpBoost: 1.15, wheelieMax: 0.60, nitroPower: 22, driftGrip: 0.72,
        wheelBase: 1.60, wheelR: 0.40, rearW: 0.26, frontW: 0.22
      },
      audio: { wave1: 'sawtooth', wave2: 'square', baseFreq: 44, freqSpan: 135, harmonic: 1.5, cutoff: 340, gears: 5, vol: 0.96 }
    },
    {
      id: 'apexdrag',
      name: 'Apex Dragster Z',
      category: 'DRAG BIKE',
      style: 'drag',
      engine: 'Turbo V4 · 1400cc',
      desc: 'Stretched swingarm, massive slick rear tire, rear wheelie bars, and blistering nitro speed.',
      defaultColor: '#a855f7',
      accentColor: '#f472b6',
      glowColor: '#f0abfc',
      swatches: ['#a855f7', '#06b6d4', '#f43f5e', '#facc15', '#10b981', '#18181b'],
      stats: { speed: 100, accel: 100, handling: 72, offroad: 36, jump: 68 },
      phys: {
        maxSpeed: 98, accel: 48, brake: 52, turnRate: 2.02, offroadGrip: 0.56,
        jumpBoost: 0.96, wheelieMax: 0.36, nitroPower: 34, driftGrip: 0.76,
        wheelBase: 2.08, wheelR: 0.35, rearW: 0.30, frontW: 0.09
      },
      audio: { wave1: 'sawtooth', wave2: 'sawtooth', baseFreq: 86, freqSpan: 310, harmonic: 1.99, cutoff: 820, gears: 6, vol: 0.95 }
    }
  ];

  // Shared colors
  const TIRE = [0.10, 0.11, 0.13];
  const RIM = [0.75, 0.78, 0.82];
  const DARK_METAL = [0.19, 0.21, 0.25];
  const CHROME = [0.85, 0.88, 0.92];
  const SEAT_BLK = [0.12, 0.12, 0.14];
  const SEAT_TAN = [0.58, 0.36, 0.18];
  const BRAKE_RED = [0.95, 0.12, 0.15];
  const WHITE = [0.95, 0.96, 0.98];

  function buildWheel(gl, radius, width, rimCol, isCyber, glowCol, isKnobby) {
    const mb = new MeshBuilder();
    const gmb = new MeshBuilder();
    const tubeR = Math.max(0.055, width * 0.42);
    const majorR = radius - tubeR * 0.72;
    mb.addTorusX(0, 0, 0, majorR, tubeR, 18, 10, TIRE);

    if (isKnobby) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        mb.addBox(0, Math.cos(a) * (radius - 0.02), Math.sin(a) * (radius - 0.02), width * 0.78, 0.045, 0.055, TIRE, a, 0, 0);
      }
    }

    if (isCyber) {
      // Glowing futuristic rim ring (hubless look!)
      gmb.addTorusX(0, 0, 0, majorR * 0.72, 0.032, 18, 6, glowCol);
      mb.addTorusX(0, 0, 0, majorR * 0.62, 0.028, 16, 6, DARK_METAL);
    } else {
      // Hub + spokes + brake disc
      mb.addCylinder(0, 0, 0, 0.085, 0.085, width * 0.75, 10, DARK_METAL, 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        mb.addBox(0, Math.cos(a) * majorR * 0.42, Math.sin(a) * majorR * 0.42, 0.035, majorR * 0.85, 0.042, rimCol, a, 0, 0);
      }
      mb.addTorusX(0, 0, 0, majorR * 0.78, 0.022, 16, 6, rimCol);
      mb.addCylinder(width * 0.36, 0, 0, majorR * 0.48, majorR * 0.48, 0.018, 12, [0.55, 0.58, 0.62], 0, 0, Math.PI / 2);
    }

    return {
      solid: mb.build(gl),
      glow: gmb.pos.length > 0 ? gmb.build(gl) : null
    };
  }

  function addRider(body, paint, accentRgb, style) {
    // Stylized rider in distinct postures per bike category
    const jacket = shadeColor(DARK_METAL, 1.05);
    const pants = [0.14, 0.17, 0.22];
    const glove = [0.09, 0.09, 0.11];
    const visor = [0.08, 0.14, 0.22];

    let hipY = 0.92, hipZ = -0.20, lean = 0.28, kneeY = 0.60, kneeZ = 0.18, footY = 0.36, footZ = -0.05;
    let handY = 0.98, handZ = 0.40, handX = 0.28, helmY = 1.48, helmZ = 0.04;

    if (style === 'sport' || style === 'drag') {
      hipY = 0.92; hipZ = -0.34; lean = 0.88; kneeY = 0.62; kneeZ = 0.08; footY = 0.44; footZ = -0.36;
      handY = 0.92; handZ = 0.44; handX = 0.26; helmY = 1.32; helmZ = 0.18;
    } else if (style === 'chopper') {
      hipY = 0.72; hipZ = -0.28; lean = -0.14; kneeY = 0.60; kneeZ = 0.22; footY = 0.34; footZ = 0.50;
      handY = 1.24; handZ = 0.34; handX = 0.34; helmY = 1.38; helmZ = -0.32;
    } else if (style === 'scooter') {
      hipY = 0.84; hipZ = -0.20; lean = 0.06; kneeY = 0.62; kneeZ = 0.22; footY = 0.32; footZ = 0.26;
      handY = 1.00; handZ = 0.28; handX = 0.26; helmY = 1.48; helmZ = -0.14;
    } else if (style === 'dirt' || style === 'fat' || style === 'adv') {
      hipY = 0.98; hipZ = -0.18; lean = 0.22; kneeY = 0.68; kneeZ = 0.18; footY = 0.40; footZ = -0.02;
      handY = 1.12; handZ = 0.42; handX = 0.34; helmY = 1.58; helmZ = -0.02;
    } else if (style === 'cyber') {
      hipY = 0.88; hipZ = -0.30; lean = 0.76; kneeY = 0.60; kneeZ = 0.10; footY = 0.40; footZ = -0.28;
      handY = 0.92; handZ = 0.46; handX = 0.25; helmY = 1.32; helmZ = 0.12;
    }

    // Torso
    const tx = 0, ty = hipY + 0.26 * Math.cos(lean), tz = hipZ + 0.26 * Math.sin(lean);
    body.addBox(tx, ty, tz, 0.34, 0.48, 0.22, jacket, lean, 0, 0);
    // Painted shoulder stripe / racing hump
    paint.addBox(0, ty + 0.10, tz - 0.09, 0.24, 0.20, 0.10, WHITE, lean, 0, 0);
    // Hips
    body.addBox(0, hipY, hipZ, 0.30, 0.16, 0.22, pants, 0, 0, 0);

    // Legs (both sides)
    for (const side of [-1, 1]) {
      const sx = side * 0.19;
      body.addCylinder(sx, (hipY + kneeY) * 0.5, (hipZ + kneeZ) * 0.5, 0.075, 0.068, 0.42, 7, pants, Math.atan2(kneeZ - hipZ, hipY - kneeY) * -1, 0, 0);
      body.addCylinder(sx, (kneeY + footY) * 0.5, (kneeZ + footZ) * 0.5, 0.062, 0.055, 0.36, 7, pants, Math.atan2(footZ - kneeZ, kneeY - footY) * -1, 0, 0);
      body.addBox(sx, footY, footZ + 0.04, 0.09, 0.08, 0.19, glove, 0, 0, 0);

      // Arms reaching handlebars
      const shX = side * 0.21, shY = ty + 0.15, shZ = tz + 0.05;
      const mx = (shX + side * handX) * 0.5;
      const my = (shY + handY) * 0.5;
      const mz = (shZ + handZ) * 0.5;
      const len = Math.hypot(side * handX - shX, handY - shY, handZ - shZ);
      const pitch = Math.atan2(handZ - shZ, handY - shY);
      body.addBox(mx, my, mz, 0.10, len, 0.10, jacket, pitch, 0, side * 0.12);
      body.addSphere(side * handX, handY, handZ, 0.05, 6, 8, glove);
    }

    // Helmet (painted to match bike livery!)
    paint.addSphere(0, helmY, helmZ, 0.145, 9, 12, WHITE, 0.96, 1.0, 1.08);
    // Visor
    body.addBox(0, helmY + 0.01, helmZ + 0.115, 0.18, 0.095, 0.08, visor, -0.1, 0, 0);
    // Helmet stripe / accent
    body.addBox(0, helmY + 0.12, helmZ - 0.01, 0.06, 0.04, 0.22, accentRgb, -0.15, 0, 0);
    if (style === 'dirt' || style === 'adv') {
      // Peak visor brim
      paint.addBox(0, helmY + 0.10, helmZ + 0.16, 0.17, 0.025, 0.14, WHITE, -0.18, 0, 0);
    }
  }

  function buildBikeMeshes(gl, spec) {
    const p = spec.phys;
    const style = spec.style;
    const accent = hexToRgb(spec.accentColor);
    const glowCol = hexToRgb(spec.glowColor);
    const isCyber = style === 'cyber';
    const isKnobby = style === 'dirt' || style === 'fat' || style === 'adv';

    const body = new MeshBuilder();
    const paint = new MeshBuilder();
    const fork = new MeshBuilder();
    const forkPaint = new MeshBuilder();
    const glow = new MeshBuilder();
    const tail = new MeshBuilder();
    const riderBody = new MeshBuilder();
    const riderPaint = new MeshBuilder();

    const fZ = p.wheelBase * 0.5;
    const rZ = -p.wheelBase * 0.5;
    const wR = p.wheelR;

    // Shared chassis core base
    // Swingarm (rear wheel connection)
    const swingY = wR + 0.04;
    const swingLen = Math.abs(rZ) + (style === 'drag' ? 0.18 : 0.0);
    for (const s of [-1, 1]) {
      body.addBox(s * (p.rearW * 0.6 + 0.04), swingY, rZ + swingLen * 0.45, 0.05, 0.075, swingLen, style === 'chopper' ? CHROME : DARK_METAL, 0.06, 0, 0);
    }

    // Engine block
    const engY = wR + 0.16;
    if (style !== 'scooter') {
      body.addBox(0, engY, 0.02, 0.30, 0.34, 0.48, DARK_METAL);
      // Cylinder heads / fins
      if (style === 'adv') {
        body.addBox(0, engY, 0.06, 0.62, 0.18, 0.22, CHROME);
      } else if (style === 'chopper') {
        body.addCylinder(-0.02, engY + 0.14, 0.14, 0.11, 0.11, 0.28, 8, CHROME, 0.42, 0, 0);
        body.addCylinder(-0.02, engY + 0.14, -0.08, 0.11, 0.11, 0.28, 8, CHROME, -0.42, 0, 0);
      }
    }

    // Tail light helper
    let tailY = 0.86, tailZ = rZ - 0.10;

    // === STYLE-SPECIFIC SCULPTING ===
    if (style === 'sport') {
      // Full aerodynamic side fairings & sharp nose
      paint.addBox(0, 0.72, 0.18, 0.38, 0.42, 0.86, WHITE, 0.12, 0, 0);
      paint.addBox(0, 0.88, 0.08, 0.34, 0.24, 0.56, WHITE, -0.1, 0, 0); // sculpted tank
      paint.addBox(0, 0.96, -0.48, 0.24, 0.14, 0.58, WHITE, 0.24, 0, 0); // sharp tail
      body.addBox(0, 0.90, -0.24, 0.26, 0.07, 0.36, SEAT_BLK);
      // Winglets
      body.addBox(0, 0.78, 0.56, 0.66, 0.03, 0.14, DARK_METAL, 0.1, 0, 0);
      // Exhaust
      body.addCylinder(0.21, 0.52, -0.52, 0.055, 0.045, 0.56, 8, CHROME, Math.PI / 2 - 0.24, 0, 0);
      // Front fairing + windscreen + twin sharp headlights
      forkPaint.addBox(0, 0.92, fZ - 0.08, 0.42, 0.30, 0.44, WHITE, -0.28, 0, 0);
      fork.addBox(0, 1.09, fZ - 0.18, 0.32, 0.24, 0.04, [0.45, 0.72, 0.95], -0.65, 0, 0);
      glow.addBox(-0.12, 0.92, fZ + 0.14, 0.11, 0.06, 0.05, glowCol);
      glow.addBox(0.12, 0.92, fZ + 0.14, 0.11, 0.06, 0.05, glowCol);
      forkPaint.addBox(0, wR + 0.26, fZ + 0.04, 0.16, 0.08, 0.36, WHITE, 0.15, 0, 0);
      // Clip-on bars
      fork.addCylinder(0, 0.94, fZ - 0.24, 0.024, 0.024, 0.58, 8, DARK_METAL, 0, 0, Math.PI / 2);
      tailY = 0.98; tailZ = -0.76;
    } else if (style === 'dirt') {
      // High slim motocross frame + tall fender + knobby style
      body.addBox(0, 0.76, 0.0, 0.20, 0.28, 0.85, DARK_METAL);
      paint.addBox(0, 0.92, 0.26, 0.26, 0.22, 0.48, WHITE, -0.2, 0, 0); // radiator shrouds
      body.addBox(0, 0.96, -0.18, 0.18, 0.09, 0.64, SEAT_BLK, 0.06, 0, 0); // long narrow seat
      paint.addBox(0, 0.95, -0.68, 0.20, 0.06, 0.48, WHITE, 0.28, 0, 0); // high rear fender
      body.addCylinder(0.16, 0.86, -0.58, 0.048, 0.045, 0.48, 8, CHROME, Math.PI / 2 - 0.18, 0, 0); // high exhaust
      // Number plate + high beak fender
      forkPaint.addBox(0, 0.86, fZ + 0.20, 0.18, 0.05, 0.48, WHITE, -0.22, 0, 0);
      fork.addBox(0, 1.05, fZ - 0.05, 0.26, 0.24, 0.08, accent, -0.18, 0, 0);
      glow.addBox(0, 1.02, fZ + 0.01, 0.16, 0.10, 0.04, glowCol);
      // Tall wide MX bars
      fork.addCylinder(0, 1.14, fZ - 0.20, 0.025, 0.025, 0.76, 8, CHROME, 0, 0, Math.PI / 2);
      tailY = 0.98; tailZ = -0.82;
    } else if (style === 'chopper') {
      // Low slung teardrop cruiser, raked fork, ape hangers, twin chrome side pipes, sissy bar
      body.addBox(0, 0.56, 0.0, 0.34, 0.22, 1.08, DARK_METAL);
      paint.addSphere(0, 0.80, 0.20, 0.25, 8, 12, WHITE, 0.9, 0.65, 1.35); // teardrop tank
      body.addBox(0, 0.66, -0.28, 0.32, 0.10, 0.46, SEAT_BLK);
      paint.addBox(0, 0.62, rZ - 0.05, 0.30, 0.18, 0.52, WHITE, 0.18, 0, 0); // fat rear fender
      // Sissy bar backrest
      body.addCylinder(-0.11, 0.92, rZ - 0.04, 0.022, 0.022, 0.56, 6, CHROME, -0.2, 0, 0);
      body.addCylinder(0.11, 0.92, rZ - 0.04, 0.022, 0.022, 0.56, 6, CHROME, -0.2, 0, 0);
      body.addBox(0, 1.06, rZ - 0.08, 0.24, 0.16, 0.08, SEAT_BLK, -0.2, 0, 0);
      // Twin long chrome side pipes
      body.addCylinder(0.24, 0.44, -0.42, 0.048, 0.048, 1.15, 8, CHROME, Math.PI / 2, 0, 0);
      body.addCylinder(0.24, 0.56, -0.46, 0.048, 0.048, 1.05, 8, CHROME, Math.PI / 2, 0, 0);
      // Classic round chrome headlight + ape hangers
      fork.addCylinder(0, 0.96, fZ - 0.08, 0.13, 0.11, 0.18, 10, CHROME, Math.PI / 2, 0, 0);
      glow.addCylinder(0, 0.96, fZ + 0.02, 0.105, 0.105, 0.03, 10, glowCol, Math.PI / 2, 0, 0);
      forkPaint.addBox(0, wR + 0.28, fZ + 0.04, 0.18, 0.08, 0.38, WHITE, 0.15, 0, 0);
      fork.addCylinder(-0.24, 1.12, fZ - 0.38, 0.022, 0.022, 0.44, 6, CHROME, -0.35, 0, 0.25);
      fork.addCylinder(0.24, 1.12, fZ - 0.38, 0.022, 0.022, 0.44, 6, CHROME, -0.35, 0, -0.25);
      fork.addCylinder(0, 1.28, fZ - 0.48, 0.024, 0.024, 0.72, 8, CHROME, 0, 0, Math.PI / 2);
      tailY = 0.70; tailZ = rZ - 0.32;
    } else if (style === 'cyber') {
      // Sleek futuristic wedge monocoque + neon lightbars + underglow
      paint.addBox(0, 0.78, 0.05, 0.40, 0.36, 1.22, WHITE, 0.08, 0, 0);
      paint.addBox(0, 0.96, -0.34, 0.32, 0.16, 0.68, WHITE, 0.18, 0, 0);
      body.addBox(0, 0.88, -0.22, 0.28, 0.07, 0.42, DARK_METAL);
      // Glowing cyan neon strips & underglow
      glow.addBox(-0.21, 0.78, 0.08, 0.03, 0.05, 1.04, glowCol, 0.08, 0, 0);
      glow.addBox(0.21, 0.78, 0.08, 0.03, 0.05, 1.04, glowCol, 0.08, 0, 0);
      glow.addBox(0, 0.26, 0.0, 0.26, 0.03, 0.95, glowCol);
      // Futuristic lightbar visor
      forkPaint.addBox(0, 0.86, fZ - 0.12, 0.36, 0.26, 0.50, WHITE, -0.32, 0, 0);
      glow.addBox(0, 0.88, fZ + 0.14, 0.34, 0.06, 0.05, glowCol);
      fork.addCylinder(0, 0.94, fZ - 0.26, 0.024, 0.024, 0.56, 8, DARK_METAL, 0, 0, Math.PI / 2);
      tailY = 0.98; tailZ = -0.72;
    } else if (style === 'cafe') {
      // Vintage rounded tank + ribbed tan seat + cafe rear cowl + dual megaphones
      paint.addSphere(0, 0.86, 0.16, 0.22, 8, 12, WHITE, 0.92, 0.72, 1.48);
      body.addBox(0, 0.84, -0.22, 0.28, 0.09, 0.46, SEAT_TAN);
      paint.addSphere(0, 0.86, -0.56, 0.16, 8, 10, WHITE, 0.95, 0.78, 1.35);
      // Gold accent stripe
      body.addBox(0, 1.00, 0.14, 0.06, 0.03, 0.56, accent);
      // Dual megaphone exhausts
      body.addCylinder(0.20, 0.46, -0.46, 0.058, 0.035, 0.68, 8, CHROME, Math.PI / 2, 0, 0);
      body.addCylinder(-0.20, 0.46, -0.46, 0.058, 0.035, 0.68, 8, CHROME, Math.PI / 2, 0, 0);
      // Round chrome headlight
      fork.addCylinder(0, 0.92, fZ - 0.06, 0.13, 0.10, 0.16, 10, CHROME, Math.PI / 2, 0, 0);
      glow.addCylinder(0, 0.92, fZ + 0.03, 0.10, 0.10, 0.03, 10, glowCol, Math.PI / 2, 0, 0);
      forkPaint.addBox(0, wR + 0.26, fZ + 0.02, 0.15, 0.07, 0.34, WHITE, 0.14, 0, 0);
      fork.addCylinder(0, 0.94, fZ - 0.22, 0.022, 0.022, 0.58, 8, CHROME, 0, 0, Math.PI / 2);
      tailY = 0.84; tailZ = -0.78;
    } else if (style === 'adv') {
      // Tall adventure tourer with beak, crash bars, aluminum side panniers, tall screen
      paint.addBox(0, 0.90, 0.22, 0.40, 0.34, 0.60, WHITE, -0.1, 0, 0);
      body.addBox(0, 0.90, -0.22, 0.30, 0.10, 0.52, SEAT_BLK);
      // Aluminum side pannier luggage boxes
      body.addBox(-0.34, 0.78, -0.58, 0.24, 0.32, 0.44, CHROME);
      body.addBox(0.34, 0.78, -0.58, 0.24, 0.32, 0.44, CHROME);
      // Top rack
      body.addBox(0, 0.96, -0.70, 0.34, 0.04, 0.26, DARK_METAL);
      // Crash bars
      body.addBox(0, 0.66, 0.28, 0.58, 0.04, 0.32, CHROME);
      body.addCylinder(0.22, 0.66, -0.58, 0.055, 0.048, 0.52, 8, CHROME, Math.PI / 2 - 0.12, 0, 0);
      // Beak + tall touring windshield + fog lamps
      forkPaint.addBox(0, 0.98, fZ + 0.10, 0.22, 0.07, 0.44, WHITE, -0.18, 0, 0);
      fork.addBox(0, 1.24, fZ - 0.10, 0.38, 0.34, 0.04, [0.72, 0.85, 0.96], -0.26, 0, 0);
      glow.addBox(0, 1.05, fZ + 0.08, 0.26, 0.10, 0.05, glowCol);
      glow.addBox(-0.26, 0.86, fZ - 0.06, 0.08, 0.08, 0.06, glowCol);
      glow.addBox(0.26, 0.86, fZ - 0.06, 0.08, 0.08, 0.06, glowCol);
      fork.addCylinder(0, 1.14, fZ - 0.20, 0.025, 0.025, 0.74, 8, DARK_METAL, 0, 0, Math.PI / 2);
      tailY = 0.96; tailZ = -0.84;
    } else if (style === 'street') {
      // Aggressive naked streetfighter + exposed trellis + stubby exhaust
      paint.addBox(0, 0.88, 0.14, 0.36, 0.26, 0.56, WHITE, -0.14, 0, 0);
      body.addBox(0, 0.76, 0.02, 0.30, 0.06, 0.70, accent, 0.22, 0, 0); // colored trellis accent
      body.addBox(0, 0.86, -0.22, 0.28, 0.08, 0.40, SEAT_BLK);
      paint.addBox(0, 0.92, -0.48, 0.26, 0.12, 0.44, WHITE, 0.22, 0, 0);
      body.addCylinder(0.20, 0.46, -0.26, 0.058, 0.048, 0.34, 8, DARK_METAL, Math.PI / 2 - 0.3, 0, 0);
      // Twin-stack fierce headlight
      forkPaint.addBox(0, 0.92, fZ - 0.04, 0.26, 0.26, 0.18, WHITE, -0.22, 0, 0);
      glow.addBox(0, 0.95, fZ + 0.06, 0.18, 0.07, 0.05, glowCol);
      glow.addBox(0, 0.86, fZ + 0.06, 0.14, 0.06, 0.05, glowCol);
      forkPaint.addBox(0, wR + 0.26, fZ + 0.02, 0.16, 0.07, 0.34, WHITE, 0.15, 0, 0);
      fork.addCylinder(0, 1.00, fZ - 0.20, 0.025, 0.025, 0.68, 8, DARK_METAL, 0, 0, Math.PI / 2);
      tailY = 0.96; tailZ = -0.68;
    } else if (style === 'scooter') {
      // Classic Italian step-through scooter with rounded body + chrome luggage rack
      body.addBox(0, 0.34, 0.06, 0.36, 0.08, 0.62, accent); // flat floorboard
      paint.addBox(0, 0.66, 0.36, 0.44, 0.56, 0.22, WHITE, -0.2, 0, 0); // leg shield
      paint.addSphere(0, 0.62, -0.34, 0.28, 8, 12, WHITE, 0.95, 0.82, 1.25); // curvy rear body
      body.addBox(0, 0.82, -0.26, 0.32, 0.12, 0.50, SEAT_TAN); // comfy scooter seat
      body.addBox(0, 0.82, -0.68, 0.28, 0.04, 0.20, CHROME); // luggage rack
      body.addCylinder(0.20, 0.38, -0.44, 0.042, 0.042, 0.40, 8, DARK_METAL, Math.PI / 2, 0, 0);
      // Rounded scooter headset + lamp + fender
      forkPaint.addBox(0, 0.98, fZ - 0.16, 0.38, 0.16, 0.18, WHITE);
      forkPaint.addSphere(0, wR + 0.18, fZ + 0.02, 0.17, 7, 10, WHITE, 0.72, 0.75, 1.2);
      glow.addCylinder(0, 0.99, fZ - 0.06, 0.085, 0.085, 0.04, 10, glowCol, Math.PI / 2, 0, 0);
      fork.addCylinder(0, 1.00, fZ - 0.22, 0.022, 0.022, 0.56, 8, CHROME, 0, 0, Math.PI / 2);
      tailY = 0.74; tailZ = -0.68;
    } else if (style === 'fat') {
      // Baja fat-tire scrambler
      paint.addBox(0, 0.88, 0.16, 0.34, 0.22, 0.58, WHITE, -0.08, 0, 0);
      body.addBox(0, 0.88, -0.22, 0.30, 0.10, 0.58, SEAT_TAN);
      paint.addBox(0, 0.84, rZ - 0.02, 0.32, 0.08, 0.42, WHITE, 0.2, 0, 0);
      // High scrambler twin pipes
      body.addCylinder(0.22, 0.76, -0.44, 0.052, 0.048, 0.76, 8, CHROME, Math.PI / 2, 0, 0);
      body.addCylinder(-0.22, 0.76, -0.44, 0.052, 0.048, 0.76, 8, CHROME, Math.PI / 2, 0, 0);
      // Big round headlight with dark cage
      fork.addCylinder(0, 0.98, fZ - 0.06, 0.14, 0.12, 0.18, 10, DARK_METAL, Math.PI / 2, 0, 0);
      glow.addCylinder(0, 0.98, fZ + 0.04, 0.11, 0.11, 0.03, 10, glowCol, Math.PI / 2, 0, 0);
      forkPaint.addBox(0, wR + 0.26, fZ + 0.02, 0.28, 0.08, 0.40, WHITE, 0.12, 0, 0);
      fork.addCylinder(0, 1.12, fZ - 0.20, 0.026, 0.026, 0.74, 8, DARK_METAL, 0, 0, Math.PI / 2);
      tailY = 0.88; tailZ = rZ - 0.24;
    } else if (style === 'drag') {
      // Stretched nitro drag bike with turbo scoop, nitro bottles & rear wheelie bars
      paint.addBox(0, 0.70, 0.22, 0.40, 0.36, 1.04, WHITE, 0.14, 0, 0);
      paint.addBox(0, 0.84, -0.10, 0.34, 0.16, 0.62, WHITE, 0.18, 0, 0);
      body.addBox(0, 0.76, -0.26, 0.28, 0.07, 0.40, SEAT_BLK);
      // Twin bright cyan/magenta nitro bottles on the sides!
      glow.addCylinder(-0.24, 0.66, -0.46, 0.055, 0.055, 0.36, 8, glowCol, Math.PI / 2, 0, 0);
      glow.addCylinder(0.24, 0.66, -0.46, 0.055, 0.055, 0.36, 8, glowCol, Math.PI / 2, 0, 0);
      // Rear wheelie bars extending way back!
      for (const s of [-1, 1]) {
        body.addCylinder(s * 0.18, 0.28, rZ - 0.42, 0.020, 0.020, 0.82, 6, CHROME, Math.PI / 2 + 0.14, 0, 0);
        body.addCylinder(s * 0.18, 0.22, rZ - 0.82, 0.06, 0.06, 0.05, 8, DARK_METAL, 0, 0, Math.PI / 2);
      }
      // Turbo intake scoop
      body.addBox(0, 0.94, 0.56, 0.24, 0.14, 0.32, CHROME, 0.15, 0, 0);
      // Sleek drag nose cone
      forkPaint.addBox(0, 0.84, fZ - 0.12, 0.34, 0.26, 0.48, WHITE, -0.34, 0, 0);
      glow.addBox(0, 0.82, fZ + 0.14, 0.22, 0.07, 0.05, glowCol);
      fork.addCylinder(0, 0.92, fZ - 0.30, 0.024, 0.024, 0.54, 8, DARK_METAL, 0, 0, Math.PI / 2);
      tailY = 0.88; tailZ = -0.58;
    }

    // Brake / tail light bar
    tail.addBox(0, tailY, tailZ, 0.20, 0.06, 0.05, BRAKE_RED);

    // Fork tubes (connect steering head to front axle)
    const forkSpacing = Math.max(0.14, p.frontW * 0.65 + 0.05);
    const rake = style === 'chopper' ? 0.52 : style === 'drag' ? 0.42 : 0.28;
    const forkLen = wR + 0.42;
    const fCol = style === 'chopper' || style === 'cafe' ? CHROME : DARK_METAL;
    for (const s of [-1, 1]) {
      fork.addCylinder(s * forkSpacing, wR + forkLen * 0.36, fZ - 0.14, 0.032, 0.028, forkLen, 8, fCol, -rake, 0, 0);
    }

    // Rider
    addRider(riderBody, riderPaint, accent, style);

    const frontWheel = buildWheel(gl, wR, p.frontW, RIM, isCyber, glowCol, isKnobby);
    const rearWheel = buildWheel(gl, wR + (style === 'drag' ? 0.02 : 0), p.rearW, RIM, isCyber, glowCol, isKnobby);

    // Nitro flame cone mesh
    const flMb = new MeshBuilder();
    flMb.addCone(0, 0, 0, 0.12, 0.95, 8, [1.0, 0.65, 0.18], -Math.PI / 2, 0, 0);
    flMb.addCone(0, 0, 0.18, 0.075, 0.65, 8, [0.35, 0.88, 1.0], -Math.PI / 2, 0, 0);
    const flameMesh = flMb.build(gl);

    return {
      spec,
      fZ, rZ, wR,
      body: body.build(gl),
      paint: paint.build(gl),
      fork: fork.build(gl),
      forkPaint: forkPaint.build(gl),
      glow: glow.build(gl),
      tail: tail.build(gl),
      riderBody: riderBody.build(gl),
      riderPaint: riderPaint.build(gl),
      frontWheel,
      rearWheel,
      flameMesh
    };
  }

  window.MotoWorld.BIKE_SPECS = BIKE_SPECS;
  window.MotoWorld.buildBikeMeshes = buildBikeMeshes;
})();
