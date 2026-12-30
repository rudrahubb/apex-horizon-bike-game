(function () {
  const { clamp, lerp, damp, wrapAngle, lerpAngle, hexToRgb, Mat4 } = window.MotoWorld.Math;
  const { Engine, SoundEngine, OpenWorld, BIKE_SPECS, buildBikeMeshes } = window.MotoWorld;
  const { DISTRICTS, RING_RADIUS, WATER_Y } = OpenWorld;

  const CAM_MODES = ['CHASE', 'CLOSE', 'LOW', 'FPV', 'FAR'];
  const SAVE_KEY = 'apex_horizon_save_v1';

  class Game {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.engine = new Engine(this.canvas);
      if (!this.engine.gl) {
        document.getElementById('webglError').classList.remove('hidden');
        return;
      }
      this.gl = this.engine.gl;
      this.sound = new SoundEngine();
      this.world = new OpenWorld(this.gl);

      // Build all 10 bike meshes once for instant 0-hitch switching!
      this.bikeMeshes = BIKE_SPECS.map((spec) => buildBikeMeshes(this.gl, spec));
      this.bikeColors = BIKE_SPECS.map((spec) => spec.defaultColor);

      this.currentBikeIdx = 0;
      this.mode = 'title'; // 'title' | 'play' | 'garage'
      this.camMode = 0;
      this.camYaw = 0;
      this.camPos = [0, 8, -38];
      this.camTarget = [0, 2, -20];
      this.garageOrbitYaw = 0.65;
      this.garageOrbitPitch = 0.24;
      this.garageDragging = false;
      this.dragLastX = 0;
      this.dragLastY = 0;

      // Player bike state
      this.p = {
        x: 0, y: 2.0, z: -28,
        vx: 0, vy: 0, vz: 0,
        yaw: 0, speed: 0,
        steer: 0, lean: 0, pitch: 0, wheelie: 0,
        wheelRot: 0, susp: 0, suspVel: 0,
        grounded: true, airTime: 0, airFlip: 0,
        nitro: 100, boosting: false, boostPadTimer: 0,
        drifting: false, braking: false,
        driftAccum: 0, wheelieAccum: 0,
        surface: 'ASPHALT'
      };

      // Progression / stats
      this.score = 0;
      this.bestSpeedKmh = 0;
      this.bestAir = 0;
      this.distanceM = 0;
      this.starsCollected = 0;
      this.loadSave();

      // Particles
      this.particles = [];
      this.toastTimer = 0;
      this.stuntTimer = 0;
      this.lastTime = performance.now();
      this.elapsed = 0;
      this.minimapTimer = 0;

      // Input state
      this.keys = {};
      this.touch = { left: false, right: false, gas: false, brake: false, nitro: false, wheelie: false };

      this.bindUI();
      this.bindEvents();
      this.refreshBikeUI();
      this.buildTravelUI();

      // Reusable matrices
      this.idMat = Mat4.create();
      this.mTmp = Mat4.create();
      this.mBike = Mat4.create();
      this.mPart = Mat4.create();
      this.mFork = Mat4.create();

      // Minimap ctx
      this.mmCanvas = document.getElementById('minimapCanvas');
      this.mmCtx = this.mmCanvas.getContext('2d');
      this.renderMinimapBase();

      this.loop(performance.now());
    }

    loadSave() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (typeof data.score === 'number') this.score = data.score;
        if (typeof data.bestSpeedKmh === 'number') this.bestSpeedKmh = data.bestSpeedKmh;
        if (typeof data.bestAir === 'number') this.bestAir = data.bestAir;
        if (typeof data.distanceM === 'number') this.distanceM = data.distanceM;
        if (Array.isArray(data.bikeColors) && data.bikeColors.length === 10) {
          this.bikeColors = data.bikeColors;
        }
      } catch (e) {}
    }

    saveProgress() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
          score: this.score,
          bestSpeedKmh: this.bestSpeedKmh,
          bestAir: this.bestAir,
          distanceM: this.distanceM,
          bikeColors: this.bikeColors
        }));
      } catch (e) {}
    }

    bindUI() {
      document.getElementById('playBtn').addEventListener('click', () => {
        this.sound.unlock();
        this.sound.setProfile(BIKE_SPECS[this.currentBikeIdx].audio);
        this.mode = 'play';
        document.getElementById('titleScreen').classList.add('hidden');
        document.getElementById('hud').classList.remove('hidden');
        this.showToast(`Mounted ${BIKE_SPECS[this.currentBikeIdx].name} — Press 1–0 or G to swap bikes!`);
      });

      document.getElementById('titleGarageBtn').addEventListener('click', () => {
        this.sound.unlock();
        this.sound.setProfile(BIKE_SPECS[this.currentBikeIdx].audio);
        document.getElementById('titleScreen').classList.add('hidden');
        this.openGarage();
      });

      document.getElementById('garageBtn').addEventListener('click', () => this.openGarage());
      document.getElementById('closeGarageBtn').addEventListener('click', () => this.closeGarage());
      document.getElementById('camBtn').addEventListener('click', () => this.cycleCamera());
      document.getElementById('timeBtn').addEventListener('click', () => this.cycleTime());
      document.getElementById('soundBtn').addEventListener('click', () => this.toggleSound());
      document.getElementById('travelBtn').addEventListener('click', () => this.openTravel());
      document.getElementById('closeTravelBtn').addEventListener('click', () => this.closeModals());
      document.getElementById('helpBtn').addEventListener('click', () => {
        this.closeModals();
        document.getElementById('helpOverlay').classList.remove('hidden');
      });
      document.getElementById('closeHelpBtn').addEventListener('click', () => this.closeModals());

      // Bottom quick bike switcher strip
      const strip = document.getElementById('bikeStrip');
      strip.innerHTML = '';
      BIKE_SPECS.forEach((b, i) => {
        const btn = document.createElement('button');
        btn.className = 'bike-pill';
        btn.dataset.idx = i;
        btn.innerHTML = `<span class="bike-key">${i === 9 ? 0 : i + 1}</span><span class="bike-dot" style="background:${this.bikeColors[i]}"></span><span>${b.name.split(' ')[0]}</span>`;
        btn.addEventListener('click', () => this.selectBike(i, true));
        strip.appendChild(btn);
      });

      // Garage 10-bike grid
      const grid = document.getElementById('garageGrid');
      grid.innerHTML = '';
      BIKE_SPECS.forEach((b, i) => {
        const card = document.createElement('button');
        card.className = 'garage-card';
        card.dataset.idx = i;
        card.innerHTML = `
          <div class="gc-top">
            <span class="gc-color" style="background:${this.bikeColors[i]}"></span>
            <span class="gc-num">#${i + 1}</span>
          </div>
          <div class="gc-name">${b.name}</div>
          <div class="gc-cat">${b.category}</div>
        `;
        card.addEventListener('click', () => this.selectBike(i, true));
        grid.appendChild(card);
      });

      // Touch controls visibility & bindings
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      if (isTouch) {
        document.getElementById('touchControls').classList.remove('hidden');
      }
      const bindTouch = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        const set = (v) => (e) => { e.preventDefault(); this.sound.unlock(); this.touch[key] = v; };
        el.addEventListener('touchstart', set(true), { passive: false });
        el.addEventListener('touchend', set(false), { passive: false });
        el.addEventListener('touchcancel', set(false), { passive: false });
        el.addEventListener('mousedown', set(true));
        el.addEventListener('mouseup', set(false));
        el.addEventListener('mouseleave', set(false));
      };
      bindTouch('tLeft', 'left');
      bindTouch('tRight', 'right');
      bindTouch('tGas', 'gas');
      bindTouch('tBrake', 'brake');
      bindTouch('tNitro', 'nitro');
      bindTouch('tWheelie', 'wheelie');
    }

    buildTravelUI() {
      const grid = document.getElementById('travelGrid');
      grid.innerHTML = '';
      for (const d of DISTRICTS) {
        const card = document.createElement('button');
        card.className = 'travel-card';
        card.innerHTML = `
          <div class="travel-dot" style="background:${d.color}; box-shadow:0 0 10px ${d.color}"></div>
          <div class="travel-name">${d.name}</div>
          <div class="travel-desc">${d.desc}</div>
        `;
        card.addEventListener('click', () => {
          this.teleportTo(d.spawn.x, d.spawn.z, d.spawn.yaw);
          this.closeModals();
          this.showToast(`Arrived at ${d.name}`);
        });
        grid.appendChild(card);
      }
    }

    bindEvents() {
      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
          e.preventDefault();
        }
        this.keys[code] = true;

        if (this.mode === 'title' && (code === 'Enter' || code === 'Space')) {
          document.getElementById('playBtn').click();
          return;
        }
        if (code === 'KeyG' || code === 'Tab') {
          if (this.mode === 'garage') this.closeGarage();
          else if (this.mode === 'play') this.openGarage();
        } else if (code === 'Escape') {
          if (this.mode === 'garage') this.closeGarage();
          else this.closeModals();
        } else if (code === 'KeyC' && this.mode === 'play') {
          this.cycleCamera();
        } else if (code === 'KeyT') {
          this.cycleTime();
        } else if (code === 'KeyV') {
          this.toggleSound();
        } else if (code === 'KeyH' && this.mode === 'play') {
          this.sound.unlock();
          this.sound.playHorn();
          this.showToast('BEEP BEEP!');
        } else if (code === 'KeyM' && this.mode === 'play') {
          const open = !document.getElementById('travelOverlay').classList.contains('hidden');
          if (open) this.closeModals(); else this.openTravel();
        } else if (code === 'KeyR' && this.mode === 'play') {
          this.resetToRoad();
        } else if (code.startsWith('Digit')) {
          const n = parseInt(code.replace('Digit', ''), 10);
          const idx = n === 0 ? 9 : n - 1;
          if (idx >= 0 && idx < BIKE_SPECS.length && this.mode !== 'title') {
            this.selectBike(idx, true);
          }
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      // Drag to orbit camera in Garage
      const onDown = (x, y) => {
        if (this.mode !== 'garage') return;
        this.garageDragging = true;
        this.dragLastX = x;
        this.dragLastY = y;
      };
      const onMove = (x, y) => {
        if (!this.garageDragging || this.mode !== 'garage') return;
        const dx = x - this.dragLastX;
        const dy = y - this.dragLastY;
        this.dragLastX = x;
        this.dragLastY = y;
        this.garageOrbitYaw -= dx * 0.008;
        this.garageOrbitPitch = clamp(this.garageOrbitPitch + dy * 0.006, 0.05, 0.85);
      };
      const onUp = () => { this.garageDragging = false; };

      this.canvas.addEventListener('mousedown', (e) => onDown(e.clientX, e.clientY));
      window.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY));
      window.addEventListener('mouseup', onUp);
      this.canvas.addEventListener('touchstart', (e) => {
        if (e.touches[0]) onDown(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      window.addEventListener('touchmove', (e) => {
        if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      window.addEventListener('touchend', onUp);
    }

    selectBike(idx, notify) {
      this.sound.unlock();
      this.currentBikeIdx = clamp(idx, 0, BIKE_SPECS.length - 1);
      const spec = BIKE_SPECS[this.currentBikeIdx];
      this.sound.setProfile(spec.audio);
      if (notify) {
        this.sound.playSwitch();
        this.p.suspVel -= 2.2;
        this.spawnBurst(this.p.x, this.p.y + 0.8, this.p.z, 12, hexToRgb(this.bikeColors[this.currentBikeIdx]), 6);
        this.showToast(`${spec.name} · ${spec.category}`);
      }
      this.refreshBikeUI();
    }

    refreshBikeUI() {
      const idx = this.currentBikeIdx;
      const spec = BIKE_SPECS[idx];
      const color = this.bikeColors[idx];

      document.getElementById('hudBikeCat').textContent = spec.category;
      document.getElementById('hudBikeName').textContent = spec.name;

      document.querySelectorAll('.bike-pill').forEach((el) => {
        const i = parseInt(el.dataset.idx, 10);
        el.classList.toggle('active', i === idx);
        el.querySelector('.bike-dot').style.background = this.bikeColors[i];
      });
      document.querySelectorAll('.garage-card').forEach((el) => {
        const i = parseInt(el.dataset.idx, 10);
        el.classList.toggle('active', i === idx);
        el.querySelector('.gc-color').style.background = this.bikeColors[i];
      });

      document.getElementById('garageBikeName').textContent = spec.name;
      document.getElementById('garageBikeDesc').textContent = spec.desc;
      document.getElementById('garageBikeCat').textContent = spec.category;
      document.getElementById('garageEngine').textContent = spec.engine;

      const setBar = (id, numId, val) => {
        document.getElementById(id).style.width = val + '%';
        document.getElementById(numId).textContent = val;
      };
      setBar('statSpeed', 'statSpeedNum', spec.stats.speed);
      setBar('statAccel', 'statAccelNum', spec.stats.accel);
      setBar('statHandle', 'statHandleNum', spec.stats.handling);
      setBar('statOffroad', 'statOffroadNum', spec.stats.offroad);
      setBar('statJump', 'statJumpNum', spec.stats.jump);

      const swWrap = document.getElementById('paintSwatches');
      swWrap.innerHTML = '';
      spec.swatches.forEach((hex) => {
        const sw = document.createElement('button');
        sw.className = 'swatch' + (hex.toLowerCase() === color.toLowerCase() ? ' active' : '');
        sw.style.background = hex;
        sw.addEventListener('click', () => {
          this.bikeColors[idx] = hex;
          this.saveProgress();
          this.refreshBikeUI();
          this.sound.playSwitch();
        });
        swWrap.appendChild(sw);
      });
    }

    openGarage() {
      this.closeModals();
      this.mode = 'garage';
      this.p.speed *= 0.25;
      this.p.vx *= 0.25;
      this.p.vz *= 0.25;
      this.garageOrbitYaw = this.p.yaw + 0.72;
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('garageOverlay').classList.remove('hidden');
      this.refreshBikeUI();
    }

    closeGarage() {
      this.mode = 'play';
      document.getElementById('garageOverlay').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      this.showToast(`Riding ${BIKE_SPECS[this.currentBikeIdx].name}`);
    }

    openTravel() {
      this.closeModals();
      const s = document.getElementById('travelStats');
      s.innerHTML = `
        <span><strong>Distance:</strong> ${(this.distanceM / 1000).toFixed(2)} km</span>
        <span><strong>Top Speed:</strong> ${Math.round(this.bestSpeedKmh)} km/h</span>
        <span><strong>Best Air:</strong> ${this.bestAir.toFixed(1)}s</span>
        <span><strong>Stars:</strong> ${this.starsCollected} / ${this.world.stars.length}</span>
      `;
      document.getElementById('travelOverlay').classList.remove('hidden');
    }

    closeModals() {
      document.getElementById('travelOverlay').classList.add('hidden');
      document.getElementById('helpOverlay').classList.add('hidden');
    }

    cycleCamera() {
      this.camMode = (this.camMode + 1) % CAM_MODES.length;
      document.getElementById('camBtn').innerHTML = `${CAM_MODES[this.camMode]} <kbd>C</kbd>`;
      this.showToast(`Camera: ${CAM_MODES[this.camMode]}`);
    }

    cycleTime() {
      this.engine.timeMode = (this.engine.timeMode + 1) % 3;
      const nm = this.engine.getTheme().name;
      document.getElementById('timeBtn').innerHTML = `${nm} <kbd>T</kbd>`;
      this.showToast(`Time: ${nm}`);
    }

    toggleSound() {
      this.sound.unlock();
      this.sound.setEnabled(!this.sound.enabled);
      document.getElementById('soundBtn').textContent = this.sound.enabled ? 'SFX ON' : 'SFX OFF';
    }

    teleportTo(x, z, yaw) {
      const g = this.world.sampleGround(x, z);
      this.p.x = x; this.p.z = z; this.p.y = g.height + 0.5;
      this.p.vx = 0; this.p.vy = 0; this.p.vz = 0;
      this.p.speed = 0; this.p.yaw = yaw || 0;
      this.p.wheelie = 0; this.p.airFlip = 0; this.p.grounded = true;
      this.camYaw = this.p.yaw;
    }

    resetToRoad() {
      // Snap back to closest ring road or plaza
      const r = Math.hypot(this.p.x, this.p.z);
      if (r < 55) {
        this.teleportTo(0, -28, 0);
      } else {
        const a = Math.atan2(this.p.z, this.p.x);
        this.teleportTo(Math.cos(a) * RING_RADIUS, Math.sin(a) * RING_RADIUS, -a);
      }
      this.showToast('Reset to road');
    }

    showToast(msg) {
      const el = document.getElementById('toastBanner');
      el.textContent = msg;
      el.classList.remove('hidden');
      this.toastTimer = 2.6;
    }

    showStunt(label, pts) {
      this.score += pts;
      this.saveProgress();
      document.getElementById('stuntLabel').textContent = label;
      document.getElementById('stuntScore').textContent = `+${pts} PTS`;
      document.getElementById('stuntBanner').classList.remove('hidden');
      this.stuntTimer = 2.3;
    }

    spawnParticle(x, y, z, vx, vy, vz, life, size, col) {
      if (this.particles.length > 220) this.particles.shift();
      this.particles.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, col });
    }

    spawnBurst(x, y, z, count, col, spd) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const up = 2 + Math.random() * spd;
        const rr = (0.3 + Math.random() * 0.7) * spd;
        this.spawnParticle(x, y, z, Math.cos(a) * rr, up, Math.sin(a) * rr, 0.35 + Math.random() * 0.4, 0.35 + Math.random() * 0.45, col);
      }
    }

    updatePhysics(dt) {
      const spec = BIKE_SPECS[this.currentBikeIdx];
      const ph = spec.phys;
      const p = this.p;

      const throttle = ((this.keys['KeyW'] || this.keys['ArrowUp'] || this.touch.gas) ? 1 : 0) -
                       ((this.keys['KeyS'] || this.keys['ArrowDown'] || this.touch.brake) ? 1 : 0);
      const steerInput = ((this.keys['KeyA'] || this.keys['ArrowLeft'] || this.touch.left) ? 1 : 0) -
                         ((this.keys['KeyD'] || this.keys['ArrowRight'] || this.touch.right) ? 1 : 0);
      const handbrake = !!(this.keys['Space']);
      const wantNitro = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touch.nitro);
      const wantWheelie = !!(this.keys['KeyE'] || this.keys['KeyF'] || this.touch.wheelie);
      const wantNoseDip = !!(this.keys['KeyQ']);

      const g = this.world.sampleGround(p.x, p.z);
      const surf = this.world.getSurfaceProps(g.surface);
      p.surface = g.surface;

      // Off-road modifier blended with bike's off-road capability!
      const terrainFactor = lerp(surf.grip, 1.0, ph.offroadGrip * 0.85);
      const maxSpd = (ph.maxSpeed * lerp(0.84, 1.0, terrainFactor)) + (p.boosting ? ph.nitroPower * 0.65 : 0) + (p.boostPadTimer > 0 ? 28 : 0);

      // Nitro logic
      const wasBoost = p.boosting;
      p.boosting = (wantNitro && p.nitro > 2 && throttle >= 0) || p.boostPadTimer > 0;
      if (p.boosting && p.boostPadTimer <= 0) {
        p.nitro = Math.max(0, p.nitro - 28 * dt);
        if (!wasBoost) { this.sound.unlock(); this.sound.playBoost(); }
      } else {
        p.nitro = Math.min(100, p.nitro + (p.drifting || p.wheelie > 0.15 ? 20 : 9) * dt);
      }
      if (p.boostPadTimer > 0) p.boostPadTimer = Math.max(0, p.boostPadTimer - dt);

      // Check boost pads
      for (const pad of this.world.boostPads) {
        if (Math.hypot(p.x - pad.x, p.z - pad.z) < pad.r && Math.abs(p.y - this.world.getBaseHeight(pad.x, pad.z)) < 3.5) {
          if (p.boostPadTimer < 0.8) {
            this.sound.playBoost();
            this.showToast('TURBO BOOST!');
            this.spawnBurst(p.x, p.y + 0.6, p.z, 12, [0.2, 0.92, 1.0], 8);
          }
          p.boostPadTimer = 1.65;
          p.nitro = Math.min(100, p.nitro + 30);
        }
      }

      // Forward direction vector
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);

      if (p.grounded) {
        // Accelerate / brake / reverse
        p.braking = throttle < 0 && p.speed > 1.5 || handbrake;
        if (throttle > 0 || p.boostPadTimer > 0) {
          const boostAcc = p.boosting ? ph.nitroPower : 0;
          const rampDrag = g.onRamp ? 0.95 : 1.0;
          p.speed += (ph.accel * lerp(0.75, 1.0, terrainFactor) + boostAcc) * rampDrag * dt;
        } else if (throttle < 0) {
          if (p.speed > 0.5) p.speed -= ph.brake * dt;
          else p.speed -= ph.accel * 0.45 * dt;
        } else {
          p.speed = damp(p.speed, 0, 1.35 * surf.drag, dt);
        }

        if (handbrake) {
          p.speed = damp(p.speed, 0, 2.2, dt);
        }
        p.speed = clamp(p.speed, -16, maxSpd);

        // Steering & drifting
        const spdFactor = clamp(Math.abs(p.speed) / 14, 0, 1);
        const hiSpdDamp = 1 - clamp((Math.abs(p.speed) - 38) / 110, 0, 0.42);
        const dirSign = p.speed >= -0.2 ? 1 : -1;
        p.drifting = handbrake && Math.abs(p.speed) > 12 && Math.abs(steerInput) > 0.1;
        const turnMult = p.drifting ? 1.48 : 1.0;

        p.steer = damp(p.steer, steerInput, 11, dt);
        p.yaw += steerInput * ph.turnRate * spdFactor * hiSpdDamp * turnMult * dirSign * dt;

        // Lateral slip for juicy drifting!
        const nfx = Math.sin(p.yaw), nfz = Math.cos(p.yaw);
        const grip = p.drifting ? 3.2 : (9.5 * terrainFactor);
        p.vx = damp(p.vx, nfx * p.speed, grip, dt);
        p.vz = damp(p.vz, nfz * p.speed, grip, dt);

        // Lean smoothly into turns
        const targetLean = -steerInput * clamp(Math.abs(p.speed) / 34, 0, 1) * (p.drifting ? 0.62 : 0.46);
        p.lean = damp(p.lean, targetLean, 9.5, dt);

        // Wheelie control
        const targetWheelie = (wantWheelie && p.speed > 6 && !p.braking) ? ph.wheelieMax : 0;
        p.wheelie = damp(p.wheelie, targetWheelie, 6.5, dt);
        if (p.wheelie > 0.22) {
          p.wheelieAccum += dt;
        } else if (p.wheelieAccum > 1.2) {
          const pts = Math.round(p.wheelieAccum * 120);
          this.showStunt(`WHEELIE! ${p.wheelieAccum.toFixed(1)}s`, pts);
          p.wheelieAccum = 0;
        } else {
          p.wheelieAccum = 0;
        }

        if (p.drifting) {
          p.driftAccum += dt;
        } else if (p.driftAccum > 1.0) {
          const pts = Math.round(p.driftAccum * 140);
          this.showStunt(`DRIFT! ${p.driftAccum.toFixed(1)}s`, pts);
          p.driftAccum = 0;
        } else {
          p.driftAccum = 0;
        }

        // Ramp launch detection!
        const prevOnRamp = this.prevOnRamp || false;
        const prevRampPitch = this.prevRampPitch || 0;
        this.prevOnRamp = g.onRamp;
        this.prevRampPitch = g.rampPitch;

        if (prevOnRamp && !g.onRamp && p.speed > 14) {
          // Launched off ramp lip!
          p.vy = Math.max(9.5, Math.sin(prevRampPitch) * p.speed * 1.15 * ph.jumpBoost + 4.5);
          p.grounded = false;
          p.airTime = 0;
          p.airFlip = 0;
          this.sound.playBoost();
        }

        // Tire dust / drift smoke particles
        if ((Math.abs(p.speed) > 10 && g.surface !== 'ASPHALT') || p.drifting || p.boosting) {
          if (Math.random() < (p.drifting ? 0.9 : 0.45)) {
            const rearX = p.x - nfx * spec.phys.wheelBase * 0.5;
            const rearZ = p.z - nfz * spec.phys.wheelBase * 0.5;
            const col = p.drifting ? [0.92, 0.92, 0.95] : surf.dust;
            this.spawnParticle(
              rearX + (Math.random() - 0.5) * 0.4,
              p.y + 0.15,
              rearZ + (Math.random() - 0.5) * 0.4,
              (Math.random() - 0.5) * 2,
              1.2 + Math.random() * 1.8,
              (Math.random() - 0.5) * 2,
              0.38 + Math.random() * 0.25,
              p.drifting ? 0.65 : 0.42,
              col
            );
          }
        }
      } else {
        // === AIRBORNE PHYSICS ===
        p.airTime += dt;
        p.vy -= 26.5 * dt; // punchy arcade gravity
        p.yaw += steerInput * 1.55 * dt;
        if (wantWheelie) p.airFlip += 5.4 * dt; // backflip!
        else if (wantNoseDip) p.airFlip -= 5.4 * dt; // frontflip!
        else p.airFlip = damp(p.airFlip, 0, 2.5, dt);
        p.lean = damp(p.lean, -steerInput * 0.35, 4, dt);
      }

      // Move
      const prevX = p.x, prevZ = p.z;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt;

      // Collisions with buildings / trees / mesas
      const colRes = this.world.resolveCollisions(p.x, p.z, 0.85);
      if (colRes.hit) {
        p.x = colRes.x;
        p.z = colRes.z;
        p.speed *= 0.58;
        p.vx *= 0.5;
        p.vz *= 0.5;
        this.spawnBurst(p.x, p.y + 0.7, p.z, 6, [1.0, 0.85, 0.35], 5);
      }

      // Re-sample ground height at new location
      const ng = this.world.sampleGround(p.x, p.z);

      if (p.grounded) {
        const drop = p.y - ng.height;
        if (drop > 1.85 && p.speed > 18) {
          // Catch air off hill crest / dune!
          p.grounded = false;
          p.vy = Math.max(2.5, p.vy);
          p.airTime = 0;
          p.airFlip = 0;
        } else {
          const targetY = ng.height;
          p.y = damp(p.y, targetY, 24, dt);
          p.vy = (targetY - p.y) * 8;
          // Slope pitch matching
          const ahead = this.world.sampleGround(p.x + fx * 1.4, p.z + fz * 1.4).height;
          const slopePitch = Math.atan2(ng.height - ahead, 1.4);
          p.pitch = damp(p.pitch, clamp(slopePitch, -0.55, 0.55) - p.wheelie, 10, dt);
        }
      } else {
        p.pitch = -p.airFlip;
        if (p.y <= ng.height) {
          const impact = Math.abs(p.vy);
          p.y = ng.height;
          p.vy = 0;
          p.grounded = true;
          p.suspVel = -clamp(impact * 0.28, 1.2, 5.5);
          this.sound.playLand(clamp(impact / 22, 0.1, 1));
          this.spawnBurst(p.x, p.y + 0.2, p.z, 10, this.world.getSurfaceProps(ng.surface).dust, 4.5);

          if (p.airTime > 0.75) {
            if (p.airTime > this.bestAir) this.bestAir = p.airTime;
            const flips = Math.round(Math.abs(p.airFlip) / (Math.PI * 1.55));
            const label = flips > 0 ? `${flips}x FLIP + BIG AIR!` : `BIG AIR! ${p.airTime.toFixed(1)}s`;
            this.showStunt(label, Math.round(p.airTime * 220 + flips * 500));
            this.sound.playChime(flips > 0 ? 1.2 : 1.0);
          }
          p.airTime = 0;
          p.airFlip = 0;
        }
      }

      // Deep ocean rescue
      if (p.y < WATER_Y - 0.8 && ng.height < WATER_Y - 0.8) {
        this.showToast('Splashed into the ocean! Back to shore...');
        this.resetToRoad();
      }

      // Suspension spring
      const k = 95, d = 11;
      p.suspVel += (-k * p.susp - d * p.suspVel) * dt;
      p.susp = clamp(p.susp + p.suspVel * dt, -0.22, 0.18);

      // Wheel spin
      p.wheelRot += (p.speed / Math.max(0.25, ph.wheelR)) * dt;

      // Distance & top speed records
      this.distanceM += Math.hypot(p.x - prevX, p.z - prevZ);
      const kmh = Math.abs(p.speed) * 3.1;
      if (kmh > this.bestSpeedKmh) this.bestSpeedKmh = kmh;

      // Collectible Star Rings
      for (const s of this.world.stars) {
        if (s.collected) continue;
        if (Math.hypot(p.x - s.x, p.z - s.z) < 5.2 && Math.abs(p.y + 1.0 - s.y) < 5.2) {
          s.collected = true;
          this.starsCollected++;
          this.showStunt('STAR RING COLLECTED!', 1000);
          this.sound.playChime(1.1);
          this.spawnBurst(s.x, s.y, s.z, 22, [1.0, 0.88, 0.2], 9);
          p.nitro = 100;
        }
      }

      // Update audio engine
      this.sound.updateEngine(clamp(Math.abs(p.speed) / ph.maxSpeed, 0, 1.15), throttle, p.boosting, true);
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        pt.vy -= 4.5 * dt;
      }
    }

    computeCamera(dt) {
      const p = this.p;
      if (this.mode === 'title') {
        const a = this.elapsed * 0.22;
        const eye = [Math.sin(a) * 14 + p.x, 6.2 + p.y, Math.cos(a) * 14 + p.z];
        return { eye, target: [p.x, p.y + 1.8, p.z + 2], fov: 56 };
      }

      if (this.mode === 'garage') {
        if (!this.garageDragging) this.garageOrbitYaw += dt * 0.34;
        const dist = 5.4;
        const eye = [
          p.x + Math.sin(this.garageOrbitYaw) * Math.cos(this.garageOrbitPitch) * dist,
          p.y + 1.1 + Math.sin(this.garageOrbitPitch) * dist,
          p.z + Math.cos(this.garageOrbitYaw) * Math.cos(this.garageOrbitPitch) * dist
        ];
        return { eye, target: [p.x, p.y + 0.92, p.z], fov: 46 };
      }

      // Active Gameplay camera modes
      this.camYaw = lerpAngle(this.camYaw, p.yaw, 1 - Math.exp(-6.5 * dt));
      const cm = CAM_MODES[this.camMode];
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      const speedFov = clamp(Math.abs(p.speed) * 0.22, 0, 16) + (p.boosting ? 7 : 0);

      if (cm === 'FPV') {
        const bfx = Math.sin(p.yaw), bfz = Math.cos(p.yaw);
        const eye = [p.x + bfx * 0.22, p.y + 1.48 + p.susp * 0.5, p.z + bfz * 0.22];
        const target = [eye[0] + bfx * 22, eye[1] - p.pitch * 10 - 0.5, eye[2] + bfz * 22];
        return { eye, target, fov: 68 + speedFov * 0.7 };
      }

      let back = 7.4, height = 3.15, lookAhead = 6.0;
      if (cm === 'CLOSE') { back = 5.2; height = 2.35; lookAhead = 5.5; }
      else if (cm === 'LOW') { back = 5.8; height = 1.45; lookAhead = 7.0; }
      else if (cm === 'FAR') { back = 11.8; height = 5.6; lookAhead = 6.5; }

      const tx = p.x - fx * back;
      const tz = p.z - fz * back;
      const groundAtCam = this.world.getBaseHeight(tx, tz) + 1.25;
      const ty = Math.max(groundAtCam, p.y + height);

      this.camPos[0] = damp(this.camPos[0], tx, 10, dt);
      this.camPos[1] = damp(this.camPos[1], ty, 8, dt);
      this.camPos[2] = damp(this.camPos[2], tz, 10, dt);

      const lx = p.x + fx * lookAhead;
      const ly = p.y + 1.3;
      const lz = p.z + fz * lookAhead;
      this.camTarget[0] = damp(this.camTarget[0], lx, 14, dt);
      this.camTarget[1] = damp(this.camTarget[1], ly, 12, dt);
      this.camTarget[2] = damp(this.camTarget[2], lz, 14, dt);

      return { eye: this.camPos, target: this.camTarget, fov: 58 + speedFov };
    }

    drawBike(idx, x, y, z, yaw, pitch, lean, steer, wheelRot, susp, paintHex, braking, boosting, isPlayer) {
      const bm = this.bikeMeshes[idx];
      const paintRgb = hexToRgb(paintHex);
      const isNight = this.engine.timeMode === 2;

      // Ground shadow disc
      const gH = this.world.sampleGround(x, z).height;
      const shadowScale = clamp(1.25 - (y - gH) * 0.06, 0.35, 1.25);
      Mat4.identity(this.mTmp);
      Mat4.translate(this.mTmp, this.mTmp, x, gH + 0.06, z);
      Mat4.rotateY(this.mTmp, this.mTmp, yaw);
      Mat4.scale(this.mTmp, this.mTmp, shadowScale * 0.85, 1, shadowScale * 1.45);
      this.engine.drawMesh(this.world.shadowMesh, this.mTmp, { alpha: clamp(0.42 - (y - gH) * 0.03, 0.1, 0.42), spec: 0 });

      // Bike main transform
      Mat4.identity(this.mBike);
      Mat4.translate(this.mBike, this.mBike, x, y + susp, z);
      Mat4.rotateY(this.mBike, this.mBike, yaw);
      Mat4.rotateZ(this.mBike, this.mBike, lean);
      Mat4.rotateX(this.mBike, this.mBike, pitch);

      // Chassis & rider
      this.engine.drawMesh(bm.body, this.mBike, { spec: 0.35 });
      this.engine.drawMesh(bm.paint, this.mBike, { tint: paintRgb, spec: 0.65 });
      this.engine.drawMesh(bm.riderBody, this.mBike, { spec: 0.18 });
      this.engine.drawMesh(bm.riderPaint, this.mBike, { tint: paintRgb, spec: 0.55 });
      this.engine.drawMesh(bm.glow, this.mBike, { emissive: isNight ? 1.0 : 0.88 });
      this.engine.drawMesh(bm.tail, this.mBike, {
        emissive: braking ? 1.0 : 0.55,
        tint: braking ? [1.6, 0.25, 0.25] : [0.85, 0.12, 0.12]
      });

      // Steerable front fork
      const steerAngle = steer * 0.34;
      Mat4.copy(this.mFork, this.mBike);
      Mat4.translate(this.mFork, this.mFork, 0, 0, bm.fZ - 0.18);
      Mat4.rotateY(this.mFork, this.mFork, steerAngle);
      Mat4.translate(this.mFork, this.mFork, 0, 0, -(bm.fZ - 0.18));
      this.engine.drawMesh(bm.fork, this.mFork, { spec: 0.42 });
      this.engine.drawMesh(bm.forkPaint, this.mFork, { tint: paintRgb, spec: 0.65 });

      // Front wheel (inside fork frame)
      Mat4.copy(this.mPart, this.mFork);
      Mat4.translate(this.mPart, this.mPart, 0, bm.wR, bm.fZ);
      Mat4.rotateX(this.mPart, this.mPart, wheelRot);
      this.engine.drawMesh(bm.frontWheel.solid, this.mPart, { spec: 0.28 });
      if (bm.frontWheel.glow) this.engine.drawMesh(bm.frontWheel.glow, this.mPart, { emissive: 0.95 });

      // Rear wheel
      Mat4.copy(this.mPart, this.mBike);
      Mat4.translate(this.mPart, this.mPart, 0, bm.wR, bm.rZ);
      Mat4.rotateX(this.mPart, this.mPart, wheelRot);
      this.engine.drawMesh(bm.rearWheel.solid, this.mPart, { spec: 0.28 });
      if (bm.rearWheel.glow) this.engine.drawMesh(bm.rearWheel.glow, this.mPart, { emissive: 0.95 });

      // Nitro flames!
      if (boosting && isPlayer) {
        const flicker = 0.8 + Math.random() * 0.65;
        Mat4.copy(this.mPart, this.mBike);
        Mat4.translate(this.mPart, this.mPart, 0.16, 0.56, bm.rZ - 0.42);
        Mat4.scale(this.mPart, this.mPart, 0.9, 0.9, flicker * 1.4);
        this.engine.drawMesh(bm.flameMesh, this.mPart, { emissive: 1.0, alpha: 0.9 });
      }
    }

    renderScene(cam) {
      const e = this.engine;
      const isNight = e.timeMode === 2;
      const glowLevel = isNight ? 1.0 : e.timeMode === 1 ? 0.72 : 0.28;

      e.beginFrame(cam.eye, cam.target, cam.fov, this.elapsed);

      // Static world meshes (super low draw calls!)
      e.drawMesh(this.world.terrainMesh, this.idMat, { spec: 0.04 });
      e.drawMesh(this.world.roadsMesh, this.idMat, { spec: 0.08 });
      e.drawMesh(this.world.roadGlowMesh, this.idMat, { emissive: glowLevel });
      e.drawMesh(this.world.cityMesh, this.idMat, { spec: 0.16 });
      e.drawMesh(this.world.cityGlowMesh, this.idMat, { emissive: glowLevel });
      e.drawMesh(this.world.natureMesh, this.idMat, { spec: 0.05 });
      e.drawMesh(this.world.rampMesh, this.idMat, { spec: 0.18 });
      e.drawMesh(this.world.rampGlowMesh, this.idMat, { emissive: 0.9 });

      // Animated water ocean
      e.drawWater();

      // Collectible Star Rings
      for (const s of this.world.stars) {
        if (s.collected) continue;
        Mat4.identity(this.mTmp);
        Mat4.translate(this.mTmp, this.mTmp, s.x, s.y + Math.sin(this.elapsed * 2.5 + s.id) * 0.45, s.z);
        Mat4.rotateY(this.mTmp, this.mTmp, this.elapsed * 1.6 + s.id * 0.5);
        e.drawMesh(this.world.starMesh, this.mTmp, { emissive: 0.95 });
      }

      // Roaming AI Riders on the ring highway
      for (const ai of this.world.aiRiders) {
        this.drawBike(ai.bikeIdx, ai.x, ai.y, ai.z, ai.yaw, 0, 0, 0, ai.wheelRot, 0, ai.color, false, false, false);
      }

      // Player Bike (skip in FPV to avoid clipping inside helmet)
      if (!(this.mode === 'play' && CAM_MODES[this.camMode] === 'FPV')) {
        const p = this.p;
        this.drawBike(
          this.currentBikeIdx, p.x, p.y, p.z, p.yaw, p.pitch, p.lean,
          p.steer, p.wheelRot, p.susp, this.bikeColors[this.currentBikeIdx],
          p.braking, p.boosting, true
        );
      }

      // Particles (dust, drift smoke, boost sparks)
      for (const pt of this.particles) {
        const alpha = clamp(pt.life / pt.maxLife, 0, 1);
        const s = pt.size * (0.4 + 0.9 * (1 - alpha));
        Mat4.identity(this.mTmp);
        Mat4.translate(this.mTmp, this.mTmp, pt.x, pt.y, pt.z);
        Mat4.scale(this.mTmp, this.mTmp, s, s, s);
        e.drawMesh(this.world.particleMesh, this.mTmp, { tint: pt.col, alpha: alpha * 0.72, spec: 0 });
      }
    }

    renderMinimapBase() {
      // Pre-render the static island silhouette once to an offscreen canvas!
      const c = document.createElement('canvas');
      c.width = 168; c.height = 168;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0c2440';
      ctx.fillRect(0, 0, 168, 168);

      const scale = 168 / 1280;
      const step = 4;
      for (let py = 0; py < 168; py += step) {
        for (let px = 0; px < 168; px += step) {
          const wx = (84 - px) / scale;
          const wz = (84 - py) / scale;
          const h = this.world.getBaseHeight(wx, wz);
          if (h < WATER_Y) continue;
          const z = this.world.getZone(wx, wz);
          if (h < 1.0) ctx.fillStyle = '#d4bd82';
          else if (z.id === 'desert') ctx.fillStyle = '#c29b50';
          else if (z.id === 'highlands') ctx.fillStyle = '#2d6a3e';
          else if (z.id === 'sakura') ctx.fillStyle = '#d888aa';
          else if (z.id === 'stunt') ctx.fillStyle = '#6f6658';
          else ctx.fillStyle = '#477a52';
          ctx.fillRect(px, py, step, step);
        }
      }
      // Roads
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(84, 84, RING_RADIUS * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(84 - 320 * scale, 84);
      ctx.lineTo(84 + 320 * scale, 84);
      ctx.moveTo(84, 84 - 320 * scale);
      ctx.lineTo(84, 84 + 320 * scale);
      ctx.stroke();
      // Drag strip
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(84 - (-278) * scale, 84 - (-115) * scale, 24 * scale, 280 * scale);
      this.mmBase = c;
    }

    updateHUD(dt) {
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) document.getElementById('toastBanner').classList.add('hidden');
      }
      if (this.stuntTimer > 0) {
        this.stuntTimer -= dt;
        if (this.stuntTimer <= 0) document.getElementById('stuntBanner').classList.add('hidden');
      }
      if (this.mode !== 'play') return;

      const p = this.p;
      const spec = BIKE_SPECS[this.currentBikeIdx];
      const kmh = Math.round(Math.abs(p.speed) * 3.1);
      const maxKmh = Math.round((spec.phys.maxSpeed + spec.phys.nitroPower * 0.65) * 3.1);

      document.getElementById('speedNum').textContent = kmh;
      const pct = clamp(kmh / Math.max(120, maxKmh), 0, 1);
      document.getElementById('speedoArc').style.strokeDashoffset = String(288 * (1 - pct));
      document.getElementById('gearBadge').textContent = kmh < 2 ? 'N' : p.speed < -0.5 ? 'R' : String(clamp(Math.ceil((kmh / Math.max(100, maxKmh)) * (spec.audio.gears || 6)), 1, 6));
      document.getElementById('nitroFill').style.width = `${Math.round(p.nitro)}%`;

      document.getElementById('wheeliePill').classList.toggle('hidden', p.wheelie < 0.18);
      document.getElementById('driftPill').classList.toggle('hidden', !p.drifting);
      document.getElementById('airPill').classList.toggle('hidden', p.grounded);

      const zone = this.world.getZone(p.x, p.z);
      document.getElementById('zoneName').textContent = zone.name;
      document.getElementById('zoneDot').style.background = zone.color;
      document.getElementById('zoneDot').style.color = zone.color;
      document.getElementById('surfaceLabel').textContent = p.surface;

      document.getElementById('starsVal').textContent = `${this.starsCollected} / ${this.world.stars.length}`;
      document.getElementById('scoreVal').textContent = this.score.toLocaleString();
      document.getElementById('bestSpeedVal').textContent = `${Math.round(this.bestSpeedKmh)}`;

      // Compass (facing +Z is North, turning left +yaw moves to +X West)
      const dirs = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
      const dIdx = Math.round((((p.yaw * 180) / Math.PI) % 360 + 360) % 360 / 45) % 8;
      document.getElementById('compassDir').textContent = dirs[dIdx];

      // Minimap (throttled lightly for smooth perf)
      this.minimapTimer += dt;
      if (this.minimapTimer >= 0.05) {
        this.minimapTimer = 0;
        const ctx = this.mmCtx;
        const scale = 168 / 1280;
        ctx.drawImage(this.mmBase, 0, 0);

        // Uncollected stars
        ctx.fillStyle = '#facc15';
        for (const s of this.world.stars) {
          if (s.collected) continue;
          ctx.beginPath();
          ctx.arc(84 - s.x * scale, 84 - s.z * scale, 2.7, 0, Math.PI * 2);
          ctx.fill();
        }
        // AI riders
        ctx.fillStyle = '#e2e8f0';
        for (const ai of this.world.aiRiders) {
          ctx.beginPath();
          ctx.arc(84 - ai.x * scale, 84 - ai.z * scale, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Player arrow
        const px = 84 - p.x * scale;
        const py = 84 - p.z * scale;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-p.yaw);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(4.8, 5);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-4.8, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    loop(now) {
      const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.05);
      this.lastTime = now;
      this.elapsed += dt;

      this.world.updateAI(dt);
      if (this.mode === 'play') {
        this.updatePhysics(dt);
      } else {
        this.sound.updateEngine(0, 0, false, false);
        this.p.y = this.world.sampleGround(this.p.x, this.p.z).height;
      }
      this.updateParticles(dt);

      const cam = this.computeCamera(dt);
      this.renderScene(cam);
      this.updateHUD(dt);

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.game = new Game();
  });
})();
