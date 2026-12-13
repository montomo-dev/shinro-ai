/** Original, resolution-independent art. Nothing is fetched or loaded at runtime. */
const C = {
  ink: '#17231f', suit: '#202c28', suitLight: '#35433b', paper: '#f6f4ec',
  room: '#eeeee6', lime: '#d8f47a', leaf: '#526b4c', pale: '#cdd4c4', line: '#b7bfae',
};
const TAU = Math.PI * 2;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export class GameScene {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.reducedMotion = reducedMotion;
    this.stage = 1;
    this.progress = 0;
    this.particles = [];
    this.pulse = 0;
    this.evolution = -10000;
    this.frame = 0;
    this.lastTime = 0;
    this.destroyed = false;
    this.stars = Array.from({ length: 95 }, (_, i) => ({
      x: ((i * 137.508) % 1000) / 1000,
      y: ((i * 91.37 + 27) % 700) / 700,
      r: i % 7 === 0 ? 1.8 : 0.8,
      phase: i * 0.73,
    }));
    this.tick = this.tick.bind(this);
    this.onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
      } else {
        this.lastTime = 0;
        this.invalidate();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(rect.width, 1);
    this.height = Math.max(rect.height, 1);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.scale = Math.min(this.width / 660, this.height / 420);
    this.ox = this.width / 2 - 400 * this.scale;
    this.oy = this.height / 2 - 210 * this.scale;
    this.invalidate();
  }

  setStage(stage) {
    this.stage = clamp(Number(stage) || 1, 1, 5);
    this.previousScene = null;
    this.evolution = -10000;
    this.invalidate();
  }

  setProgress(count) {
    this.progress = clamp(Number(count) || 0, 0, 100);
    this.invalidate();
  }

  setReducedMotion(value) {
    this.reducedMotion = !!value;
    this.invalidate();
  }

  target() {
    const p = this.focusPoint();
    return { x: this.ox + p.x * this.scale, y: this.oy + p.y * this.scale };
  }

  focusPoint() {
    return { x: this.stage <= 2 ? 470 : 400, y: this.stage === 1 ? 230 : this.stage === 2 ? 168 : 190 };
  }

  absorb(amount = 1) {
    this.pulse = 1;
    const target = this.focusPoint();
    const n = this.reducedMotion ? 6 : Math.min(40, 14 + amount * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      this.particles.push({
        x: target.x, y: target.y,
        vx: Math.cos(a) * (25 + (i % 4) * 16),
        vy: Math.sin(a) * (25 + (i % 4) * 16) - 16,
        age: 0, life: 0.6 + (i % 6) * 0.1, r: i % 3 ? 2 : 3.5,
      });
    }
    this.invalidate();
  }

  evolve(stage) {
    let previousScene = null;
    if (!this.reducedMotion) {
      previousScene = document.createElement('canvas');
      previousScene.width = this.canvas.width;
      previousScene.height = this.canvas.height;
      previousScene.getContext('2d').drawImage(this.canvas, 0, 0);
    }
    this.setStage(stage);
    this.previousScene = previousScene;
    this.evolution = performance.now();
    this.pulse = 1;
    this.invalidate();
  }

  invalidate() {
    if (!this.destroyed && !document.hidden && !this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.frame = 0;
    if (this.destroyed || document.hidden) return;
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.05) : 1 / 60;
    this.lastTime = now;
    this.pulse = Math.max(0, this.pulse - dt * 1.5);
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.975;
      p.vy += dt * 8;
    }
    this.particles = this.particles.filter(p => p.age < p.life);
    this.draw(this.reducedMotion ? 0 : now / 1000, now);
    if (!this.reducedMotion || this.particles.length || this.pulse > 0 || now - this.evolution < 2400) this.invalidate();
  }

  draw(t, now) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = this.stage >= 4 ? C.ink : C.room;
    c.fillRect(0, 0, this.width, this.height);
    c.save();
    c.translate(this.ox, this.oy);
    c.scale(this.scale, this.scale);
    const age = (now - this.evolution) / 1000;
    if (!this.reducedMotion && age >= 0 && age < 2.2) {
      const p = clamp(age / 2.2, 0, 1);
      const amount = this.stage === 3 ? 0.52 : this.stage === 4 ? 0.25 : 0.14;
      const zoom = 1 + amount * (1 - p) ** 3;
      c.translate(400, 210); c.scale(zoom, zoom); c.translate(-400, -210);
    }
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (this.stage <= 2) this.room(t);
    else if (this.stage === 3) this.city(t);
    else this.cosmos(t);
    this.effects(now);
    c.restore();
    if (this.previousScene) {
      if (age < 0.85) {
        c.globalAlpha = Math.max(0, 1 - age / 0.85);
        c.drawImage(this.previousScene, 0, 0, this.width, this.height);
        c.globalAlpha = 1;
      } else this.previousScene = null;
    }
  }

  path(points, fill, stroke = null, width = 1.5) {
    const c = this.ctx;
    c.beginPath();
    for (const [i, p] of points.entries()) {
      if (!i) c.moveTo(...p);
      else c.lineTo(...p);
    }
    if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }

  line(x1, y1, x2, y2, stroke = C.ink, width = 1.5) {
    this.path([[x1, y1], [x2, y2]], null, stroke, width);
  }

  rect(x, y, w, h, fill, radius = 0, stroke = null) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke(); }
  }

  circle(x, y, r, fill, stroke = null, lineWidth = 1.5) {
    const c = this.ctx;
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lineWidth; c.stroke(); }
  }

  ellipse(x, y, rx, ry, fill, stroke = null) {
    const c = this.ctx;
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke(); }
  }

  envelope(x, y, size, angle = 0, color = C.ink, fill = C.paper) {
    const c = this.ctx;
    c.save(); c.translate(x, y); c.rotate(angle);
    this.rect(-size / 2, -size * 0.33, size, size * 0.66, fill, 2, color);
    this.path([[-size / 2 + 1, -size * 0.3], [0, size * 0.06], [size / 2 - 1, -size * 0.3]], null, color, 1.4);
    c.restore();
  }

  sparkle(x, y, size, color = C.lime) {
    this.path([[x, y - size], [x + size * 0.25, y - size * 0.25], [x + size, y],
      [x + size * 0.25, y + size * 0.25], [x, y + size], [x - size * 0.25, y + size * 0.25],
      [x - size, y], [x - size * 0.25, y - size * 0.25]], color);
  }

  room(t) {
    const c = this.ctx;
    const awake = this.stage === 2;
    // Fine architectural lines continue beyond the crop at every aspect ratio.
    for (let x = -200; x <= 1000; x += 52) this.line(x, -100, x, 345, '#dfe2d6', 0.7);
    for (let y = -80; y < 345; y += 52) this.line(-200, y, 1000, y, '#dfe2d6', 0.7);
    this.rect(-300, 345, 1400, 220, '#e3e6d8');
    this.line(-300, 345, 1100, 345, '#adb8a2', 1);
    this.line(670, -100, 670, 345, '#c9cfbf', 1);
    // A quiet, anonymous Japanese apartment; no licensed names or symbols.
    this.rect(102, 75, 145, 137, '#f5f7e9', 2, '#a7b29d');
    this.rect(109, 82, 131, 123, '#d4dfd1');
    this.circle(205, 109, 16, '#edf2d9');
    this.path([[109, 178], [132, 178], [132, 148], [154, 148], [154, 166], [172, 166],
      [172, 135], [202, 135], [202, 159], [218, 159], [218, 148], [240, 148], [240, 205], [109, 205]], '#b9c7b6');
    this.line(174, 82, 174, 205, C.paper, 5);
    this.line(109, 144, 240, 144, C.paper, 5);
    this.rect(95, 211, 159, 7, '#b6c0a9', 2);
    this.line(550, -80, 550, 69, '#7d8c78', 1.5);
    this.path([[526, 69], [574, 69], [589, 94], [511, 94]], '#cbd3ba', C.ink, 1.4);
    this.ellipse(550, 94, 39, 6, '#e5edce', '#778a68');
    this.circle(624, 108, 22, C.paper, '#a7b19e');
    this.line(624, 108, 624, 95, '#65775c');
    this.line(624, 108, 633, 113, '#65775c');
    this.rect(582, 173, 49, 62, '#f5f3e8', 0, '#b6beaa');
    this.line(595, 190, 618, 190, '#9da98e', 1);
    this.line(595, 196, 613, 196, '#c3cbb6', 1);
    this.line(595, 202, 618, 202, '#c3cbb6', 1);
    this.line(595, 208, 609, 208, '#c3cbb6', 1);
    this.plant(687, 334, awake ? Math.sin(t * 1.7) * 5 - 14 : 0);
    const float = awake ? Math.sin(t * 1.8) * 5 : 0;
    this.ellipse(468, 353, awake ? 49 : 58, awake ? 7 : 10, '#ccd3be');
    if (awake) {
      const glow = c.createRadialGradient(470, 200, 12, 470, 200, 150);
      glow.addColorStop(0, '#d8f47a65'); glow.addColorStop(1, '#d8f47a00');
      c.fillStyle = glow; c.fillRect(300, 25, 340, 325);
      this.circle(470, 125 + float, 65, null, '#b0c36e', 1.2);
      this.circle(470, 125 + float, 72, null, '#c9d6a6', 0.7);
      for (let i = 0; i < 10; i++) {
        const a = i * TAU / 10 - Math.PI / 2;
        this.line(470 + Math.cos(a) * 82, 125 + float + Math.sin(a) * 82,
          470 + Math.cos(a) * 88, 125 + float + Math.sin(a) * 88, '#a6ba74', 1);
      }
    }
    // Chair, then applicant, then desk. The little suit remains visible behind the PC.
    this.rect(479, 245, 50, 65, '#8e9c85', 9, '#6b7d61');
    this.line(493, 303, 493, 347, '#596b50', 3);
    this.line(493, 345, 469, 353, '#596b50', 3);
    this.line(493, 345, 518, 353, '#596b50', 3);
    this.character(470, (awake ? 109 : 180) + float, awake ? 0.9 : 0.88, awake ? 'float' : 'seated', t);
    this.path([[286, 287], [563, 287], [584, 301], [274, 301]], '#c1c9ad', C.ink, 1.5);
    this.rect(275, 301, 309, 8, '#a7b593', 1, '#5f7354');
    this.line(296, 309, 288, 365, '#6b7e59', 5);
    this.line(557, 309, 566, 365, '#6b7e59', 5);
    this.path([[322, 242], [400, 242], [415, 291], [337, 291]], C.ink, '#101a16', 1);
    this.path([[329, 249], [395, 249], [406, 285], [340, 285]], '#596f52');
    this.envelope(367, 266, 25, 0.2, '#e0edc5', '#7a9260');
    this.path([[337, 291], [415, 291], [439, 297], [349, 297]], '#778b67', C.ink, 1);
    this.line(354, 293, 406, 293, '#b8c4a4', 1);
    this.rect(512, 282, 36, 5, '#52654b', 1);
    this.rect(515, 276, 32, 6, '#d1d8ba', 1, '#87966f');
    const lift = awake ? -12 + Math.sin(t * 2) * 4 : 0;
    c.save(); c.translate(486, 277 + lift); c.rotate(awake ? -0.16 + Math.sin(t) * 0.07 : 0);
    this.rect(-8, -12, 16, 20, '#f6f4e9', 3, '#6c7c5b');
    c.beginPath(); c.arc(10, -3, 5, -Math.PI / 2, Math.PI / 2); c.strokeStyle = '#6c7c5b'; c.lineWidth = 1.5; c.stroke();
    c.restore();
    if (awake) {
      this.envelope(260, 239 + Math.sin(t * 1.6) * 9, 29, -0.22, '#7f9360');
      this.line(567, 265 + Math.sin(t * 2) * 6, 581, 248 + Math.sin(t * 2) * 6, C.ink, 3);
      this.sparkle(555, 147 + Math.sin(t) * 5, 6, '#a5bc60');
      this.sparkle(367, 166 + Math.cos(t) * 5, 4, '#a5bc60');
    } else if (this.progress) {
      const glow = c.createRadialGradient(470, 230, 3, 470, 230, 50 + this.progress * 3);
      glow.addColorStop(0, '#d8f47a65'); glow.addColorStop(1, '#d8f47a00');
      c.fillStyle = glow; c.fillRect(380, 140, 180, 180);
      this.sparkle(441, 199, 2.2, '#a7bd64');
    }
  }

  plant(x, y, float = 0) {
    const c = this.ctx;
    this.ellipse(x, y + 5, 28, 5, '#cbd2bd');
    c.save(); c.translate(x, y + float);
    this.path([[-18, -35], [18, -35], [12, 1], [-12, 1]], '#b4c099', '#718164', 1.2);
    this.rect(-21, -40, 42, 7, '#cbd4b5', 2, '#718164');
    this.line(0, -40, -4, -111, '#526b4c', 2);
    const leaves = [[-4, -105, -23, -123], [-3, -91, 18, -110], [-2, -77, -28, -93], [-1, -62, 22, -81]];
    for (const [a, b, d, e] of leaves) {
      c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(d, e - 11, d, e); c.quadraticCurveTo(d - 2, e + 16, a, b);
      c.fillStyle = d > 0 ? '#6f8557' : '#8a9d6b'; c.fill();
    }
    c.restore();
  }

  character(x, y, scale, pose, t) {
    const c = this.ctx;
    c.save(); c.translate(x, y); c.scale(scale, scale);
    const cosmic = pose === 'cosmic';
    const floating = pose === 'float' || cosmic;
    const seated = pose === 'seated';
    const outline = cosmic ? '#7b8d74' : '#14221b';
    // Trouser legs, polished black shoes. Even the final form has an interview outfit.
    if (seated) {
      this.path([[-20, 105], [10, 105], [22, 130], [7, 167], [-9, 166], [-1, 132], [-28, 127]], '#29392d', outline);
      this.path([[6, 108], [27, 110], [35, 132], [38, 164], [20, 166], [16, 139], [0, 129]], '#1e2d25', outline);
      this.rect(-18, 162, 26, 9, '#14201a', 4);
      this.rect(19, 161, 32, 10, '#14201a', 4);
    } else {
      this.path([[-27, 107], [1, 108], [-1, 190], [-18, 192], [-28, 151]], '#202e26', outline);
      this.path([[1, 108], [28, 107], [28, 151], [20, 192], [3, 190]], '#29392d', outline);
      this.line(0, 126, 0, 172, '#66715b', 0.8);
      this.rect(-25, 186, 25, 11, '#12201a', 4);
      this.rect(3, 186, 31, 11, '#12201a', 4);
    }
    // Neck and shirt under the lapelled jacket.
    this.rect(-10, 23, 20, 24, '#eadfcd', 4);
    this.path([[-17, 35], [17, 35], [34, 52], [28, 119], [-28, 119], [-34, 52]], C.suit, outline, 1.6);
    this.path([[-13, 35], [0, 47], [13, 35], [7, 88], [-7, 88]], '#f1f0e5');
    this.path([[-6, 45], [0, 42], [6, 45], [3, 54], [-3, 54]], '#101c16');
    this.path([[-3, 54], [3, 54], [6, 83], [0, 90], [-6, 83]], '#15231b');
    this.path([[-17, 35], [-29, 47], [-17, 64], [-24, 70], [-1, 103], [-7, 69]], '#3c4c3e');
    this.path([[17, 35], [29, 47], [17, 64], [24, 70], [1, 103], [7, 69]], '#304131');
    this.line(0, 100, 0, 118, '#6b775f', 0.8);
    this.circle(5, 103, 1.6, '#8b957d');
    this.line(14, 57, 22, 57, '#708066', 1);
    this.line(-20, 101, -10, 101, '#607158', 1);
    if (cosmic) {
      this.path([[-29, 44], [-41, 47], [-65, 86], [-92, 80], [-97, 94], [-60, 108], [-50, 101], [-25, 66]], C.suit, outline, 1.6);
      this.path([[29, 44], [42, 49], [66, 85], [100, 79], [104, 94], [61, 107], [49, 98], [25, 65]], '#293a2d', outline, 1.6);
      this.path([[98, 79], [109, 73], [121, 75], [123, 82], [113, 87], [103, 89]], '#eadfcd', outline, 1.2);
      this.path([[-95, 80], [-103, 74], [-113, 75], [-117, 82], [-109, 87], [-98, 90]], '#eadfcd', outline, 1.2);
      this.line(111, 77, 120, 78, '#a4947c', 0.7);
      this.rect(96, 80, 7, 15, '#eceee2', 1);
      this.rect(-103, 79, 7, 15, '#eceee2', 1);
    } else if (floating) {
      this.path([[-30, 44], [-41, 46], [-52, 90], [-46, 112], [-31, 108], [-33, 87], [-23, 64]], C.suit, outline, 1.5);
      this.path([[30, 44], [41, 46], [53, 89], [47, 111], [33, 108], [34, 88], [24, 64]], '#2c3c2e', outline, 1.5);
      this.ellipse(-39, 116, 7, 10, '#eadfcd', outline);
      this.ellipse(40, 115, 7, 10, '#eadfcd', outline);
      this.rect(-46, 104, 14, 7, '#eceee2', 1);
      this.rect(33, 104, 14, 7, '#eceee2', 1);
    } else {
      this.path([[-31, 45], [-41, 48], [-53, 83], [-83, 99], [-77, 112], [-41, 97], [-32, 86], [-23, 65]], '#293b2c', outline, 1.4);
      this.path([[29, 43], [41, 49], [48, 91], [37, 101], [15, 98], [16, 83], [31, 83], [23, 62]], '#2b3b2e', outline, 1.5);
      this.ellipse(-82, 105, 10, 6, '#eadfcd', outline);
      this.ellipse(13, 90, 10, 6, '#eadfcd', outline);
      this.rect(-81, 98, 7, 13, '#eceee2', 1);
    }
    // Oval face, small ears, asymmetrical ink hair, low-key deadpan expression.
    this.ellipse(-29, 3, 5, 8, '#e7dcc8', outline);
    this.ellipse(29, 3, 5, 8, '#e7dcc8', outline);
    c.beginPath(); c.moveTo(-28, -16); c.bezierCurveTo(-31, -41, 28, -42, 30, -13);
    c.lineTo(28, 13); c.bezierCurveTo(24, 40, -23, 41, -28, 13); c.closePath();
    c.fillStyle = '#ede4d4'; c.fill(); c.strokeStyle = outline; c.lineWidth = 1.5; c.stroke();
    c.beginPath(); c.moveTo(-29, 4); c.bezierCurveTo(-37, -14, -29, -38, -13, -38);
    c.bezierCurveTo(3, -49, 34, -35, 33, -15); c.lineTo(29, 8); c.lineTo(23, -7);
    c.bezierCurveTo(14, -7, 6, -13, 2, -20); c.bezierCurveTo(-6, -10, -16, -8, -24, -9);
    c.lineTo(-26, 7); c.closePath(); c.fillStyle = '#18271e'; c.fill();
    this.line(-16, -3, -9, -5, '#3d4937', 1);
    this.line(10, -5, 17, -3, '#3d4937', 1);
    const blink = t !== 0 && Math.sin(t * 1.3) > 0.998;
    if (blink) {
      this.line(-15, 4, -10, 4, C.ink, 1.5); this.line(11, 4, 16, 4, C.ink, 1.5);
    } else {
      this.circle(-12, 4, 1.8, '#1d2c22'); this.circle(13, 4, 1.8, '#1d2c22');
    }
    this.path([[0, 6], [-2, 13], [2, 13]], null, '#aa9f86', 1);
    this.line(-4, 21, 5, 21, '#6f7562', 1);
    if (seated) { this.line(-21, 11, -17, 13, '#c9b6a1', 0.8); this.line(18, 13, 22, 11, '#c9b6a1', 0.8); }
    c.restore();
  }

  city(t) {
    const c = this.ctx;
    this.rect(-300, -200, 1400, 800, '#e6eadc');
    this.circle(414, 150, 129, '#dceca6');
    this.circle(414, 150, 143, null, '#cedcaa', 0.8);
    this.cloud(140, 102, 0.8); this.cloud(605, 77, 0.7);
    this.cloud(525, 217, 0.5);
    for (let i = 0; i < 15; i++) {
      const x = -70 + i * 67;
      const h = 45 + ((i * 31) % 5) * 13;
      this.building(x, 329, 51, h, '#b9c5ac', '#acbba0', false);
    }
    const drift = Math.sin(t * 1.7) * 3;
    this.ellipse(400, 360, 118, 15, '#c5cdb2');
    const g = c.createRadialGradient(400, 190, 20, 400, 190, 165);
    g.addColorStop(0, '#e0f48a44'); g.addColorStop(1, '#d8f47a00'); c.fillStyle = g; c.fillRect(210, 5, 380, 380);
    this.character(400, 105 + drift, 1.18, 'float', t);
    // Lightning stays thin and warm; no alternating flash frames.
    this.path([[305, 117], [285, 157], [300, 155], [279, 202]], null, '#8ca747', 2);
    this.path([[503, 151], [524, 190], [510, 186], [532, 228]], null, '#a3ba5c', 2);
    this.sparkle(527, 105 + drift, 7, '#aac45d');
    this.sparkle(282, 256 - drift, 5, '#aac45d');
    for (let i = 0; i < 12; i++) {
      const x = -55 + i * 83;
      const h = 40 + ((i * 19) % 5) * 9;
      this.building(x, 383, 61, h, i % 3 ? '#879977' : '#98a785', '#647d58', true);
    }
    this.rect(-300, 383, 1400, 90, '#c5cdb3');
    this.line(-300, 383, 1100, 383, '#8a9b79', 1);
    for (let i = 0; i < 6; i++) this.line(60 + i * 145, 401, 112 + i * 145, 401, '#eef0df', 3);
    this.rect(188, 371, 25, 10, C.ink, 3); this.circle(194, 383, 3, C.ink); this.circle(208, 383, 3, C.ink);
    this.rect(605, 371, 24, 10, '#506447', 3); this.circle(611, 383, 3, C.ink); this.circle(624, 383, 3, C.ink);
    this.envelope(310, 222 + drift, 25, -0.2, '#70884f');
    this.envelope(493, 291 - drift, 22, 0.2, '#70884f');
  }

  cloud(x, y, scale) {
    const c = this.ctx;
    c.save(); c.translate(x, y); c.scale(scale, scale);
    c.beginPath(); c.moveTo(-44, 0); c.bezierCurveTo(-48, -17, -27, -26, -16, -18);
    c.bezierCurveTo(-8, -43, 27, -37, 29, -16); c.bezierCurveTo(53, -20, 62, 0, 44, 3);
    c.lineTo(-44, 3); c.fillStyle = '#f0f1e5'; c.fill();
    this.line(-45, 8, 50, 8, '#cbd4bd', 0.8);
    c.restore();
  }

  building(x, base, w, h, fill, stroke, foreground) {
    this.rect(x, base - h, w, h, fill, 0, stroke);
    this.rect(x + 6, base - h - 5, w - 12, 5, fill, 0, stroke);
    if (h > 85) this.line(x + w / 2, base - h - 5, x + w / 2, base - h - 20, stroke, 1);
    for (let row = 0; row < Math.floor((h - 14) / 16); row++) {
      for (let col = 0; col < 3; col++) this.rect(x + 8 + col * (w - 18) / 3, base - h + 12 + row * 16, 5, 7,
        foreground ? '#d2debb' : '#d9e2cc', 0);
    }
    if (foreground) this.rect(x + w / 2 - 6, base - 15, 12, 15, stroke);
  }

  cosmos(t) {
    const c = this.ctx;
    const god = this.stage === 5;
    // Screen-spanning star field rather than the smaller room's framing.
    const left = -this.ox / this.scale;
    const top = -this.oy / this.scale;
    const width = this.width / this.scale;
    const height = this.height / this.scale;
    const nebula = c.createRadialGradient(400, 180, 10, 400, 180, god ? 330 : 260);
    nebula.addColorStop(0, god ? '#617342' : '#334737');
    nebula.addColorStop(0.6, god ? '#2b402b' : '#24382b');
    nebula.addColorStop(1, C.ink);
    c.fillStyle = nebula; c.fillRect(left, top, width, height);
    for (const s of this.stars) {
      const alpha = 0.35 + Math.sin(t * 0.7 + s.phase) * 0.18;
      c.globalAlpha = alpha;
      this.circle(left + s.x * width, top + s.y * height, s.r, s.r > 1 ? C.lime : C.paper);
    }
    c.globalAlpha = 1;
    const float = Math.sin(t * 1.15) * 5;
    c.save(); c.translate(400, 214); c.rotate(-0.18);
    c.strokeStyle = '#829763'; c.lineWidth = 0.7;
    c.beginPath(); c.ellipse(0, 0, 262, 71, 0, 0, TAU); c.stroke();
    c.strokeStyle = '#4b6246';
    c.beginPath(); c.ellipse(0, 0, 295, 111, 0.5, 0, TAU); c.stroke();
    c.restore();
    const haloY = 119 + float;
    if (god) {
      const glow = c.createRadialGradient(400, haloY, 40, 400, haloY, 190);
      glow.addColorStop(0, '#d8f47a22'); glow.addColorStop(0.45, '#d8f47a10'); glow.addColorStop(1, '#d8f47a00');
      c.fillStyle = glow; c.fillRect(190, haloY - 210, 420, 420);
      this.circle(400, haloY, 101, null, '#c0da77', 2);
      this.circle(400, haloY, 112, null, '#718750', 0.8);
      this.circle(400, haloY, 125, null, '#7a9658', 0.8);
      for (let i = 0; i < 36; i++) {
        const a = i * TAU / 36 + t * 0.018;
        const r = i % 3 === 0 ? 154 : 142;
        this.line(400 + Math.cos(a) * 131, haloY + Math.sin(a) * 131,
          400 + Math.cos(a) * r, haloY + Math.sin(a) * r, i % 3 ? '#6f8950' : '#c1dc79', i % 3 ? 1 : 2);
      }
      this.ellipse(400, 354, 105, 16, '#b6d16e12', '#718d4e');
      this.ellipse(400, 354, 145, 23, null, '#526d40');
    } else {
      this.circle(400, haloY, 65, null, '#80965c', 1.5);
      this.circle(400, haloY, 74, null, '#435c3c', 0.8);
    }
    this.character(400, 105 + float, 1.08, 'cosmic', t);
    this.earth(526, 152 + float, god ? 25 : 29, t);
    this.sparkle(526, 108 + float, god ? 8 : 5, C.lime);
    this.sparkle(308, 85 - float, 5, '#b9d46f');
    const count = god ? 16 : 12;
    for (let i = 0; i < count; i++) {
      const angle = i * TAU / count + t * 0.08;
      const x = 400 + Math.cos(angle) * 250;
      const y = 225 + Math.sin(angle) * 91;
      c.globalAlpha = Math.sin(angle) > 0 ? 0.78 : 0.3;
      this.envelope(x, y, i % 3 ? 17 : 26, angle * 0.15, '#9db86c', '#273c2a');
    }
    c.globalAlpha = 1;
    if (god) {
      // A tiny old laptop survives at the edge of the universe.
      this.path([[608, 328], [638, 328], [646, 349], [616, 349]], '#324a30', '#76915a', 1);
      this.path([[616, 349], [646, 349], [656, 353], [625, 353]], '#4b6540', '#76915a', 1);
    }
  }

  earth(x, y, radius, t) {
    const c = this.ctx;
    c.save(); c.translate(x, y);
    const glow = c.createRadialGradient(0, 0, radius * 0.7, 0, 0, radius * 1.8);
    glow.addColorStop(0, '#d8f47a44'); glow.addColorStop(1, '#d8f47a00');
    c.fillStyle = glow; c.fillRect(-radius * 2, -radius * 2, radius * 4, radius * 4);
    this.circle(0, 0, radius, '#7faca0', '#c6e0a4', 1);
    c.save(); c.beginPath(); c.arc(0, 0, radius - 0.8, 0, TAU); c.clip(); c.scale(radius / 29, radius / 29);
    this.path([[-23, -19], [-11, -25], [-5, -16], [-9, -9], [-2, -5], [-7, 3], [-16, 0], [-18, 8], [-25, 1]], '#c2d58e');
    this.path([[-7, 4], [3, 9], [3, 20], [-4, 28], [-10, 17], [-12, 10]], '#c2d58e');
    this.path([[5, -25], [16, -24], [28, -14], [21, -8], [28, 0], [21, 6], [14, -2], [8, 0], [3, -8], [7, -15]], '#bfd18b');
    this.path([[15, 14], [25, 11], [31, 20], [22, 25], [13, 23]], '#d1dfa3');
    this.line(-21, -12, 0, -12, '#d6e4c9', 1.5); this.line(4, 7, 22, 7, '#d6e4c9', 1.5);
    const shadow = c.createLinearGradient(-29, 0, 29, 0);
    shadow.addColorStop(0, '#17231f00'); shadow.addColorStop(0.55, '#17231f00'); shadow.addColorStop(1, '#17231f66');
    c.fillStyle = shadow; c.fillRect(-29, -29, 58, 58);
    c.restore();
    c.save(); c.rotate(-0.3); this.ellipse(0, 0, radius * 1.4, radius * 0.29, null, '#bad27a'); c.restore();
    c.restore();
  }

  effects(now) {
    const c = this.ctx;
    const { x, y } = this.focusPoint();
    if (this.pulse > 0) {
      const r = 30 + (1 - this.pulse) * 70;
      c.globalAlpha = this.pulse * 0.5;
      const g = c.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, C.lime); g.addColorStop(1, '#d8f47a00');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      c.globalAlpha = this.pulse * 0.5;
      this.circle(x, y, r * 0.8, null, C.lime, 1.5);
      c.globalAlpha = 1;
    }
    for (const p of this.particles) {
      c.globalAlpha = Math.max(0, 1 - p.age / p.life);
      if (p.r > 3) this.sparkle(p.x, p.y, p.r, this.stage < 4 ? '#8da63f' : C.lime);
      else this.circle(p.x, p.y, p.r, this.stage < 4 ? '#94ac49' : C.lime);
    }
    c.globalAlpha = 1;
    const age = (now - this.evolution) / 1000;
    if (age >= 0 && age < 2.4) {
      const p = age / 2.4;
      c.globalAlpha = (1 - p) * 0.38;
      this.circle(x, y, 25 + p * 340, null, this.stage >= 4 ? C.lime : '#a5ba62', 2 - p);
      if (!this.reducedMotion) this.circle(x, y, 15 + p * 220, null, '#b8ce83', 1);
      c.globalAlpha = 1;
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
  }
}
