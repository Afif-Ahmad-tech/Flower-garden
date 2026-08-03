(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const CONFIG = {
    viewBoxWidth: 1600,
    viewBoxHeight: 900,
    flowerCount: 10,
    fireflyCount: 48,
    particlesPerFlower: 10,
    loopDuration: 18000,
    growEnd: 7200,
    budHold: 700,
    bloomDuration: 2300,
    fadeStart: 16000,
    fadeDuration: 1900,
    groundY: 812
  };

  const FLOWERS = [
    { x: 170, y: 813, height: 305, scale: 1.05, rotation: -5, curve: -64, thickness: 5.2, petals: 11, bloom: 46, depth: 0.88, hue: 0.07 },
    { x: 342, y: 802, height: 385, scale: 1.2, rotation: 3, curve: 76, thickness: 6.1, petals: 13, bloom: 57, depth: 1.0, hue: 0.13 },
    { x: 542, y: 822, height: 285, scale: 0.92, rotation: -9, curve: -52, thickness: 4.4, petals: 9, bloom: 42, depth: 0.78, hue: 0.18 },
    { x: 688, y: 780, height: 455, scale: 1.28, rotation: 6, curve: 94, thickness: 6.4, petals: 14, bloom: 62, depth: 1.12, hue: 0.03 },
    { x: 850, y: 833, height: 330, scale: 0.98, rotation: 2, curve: -70, thickness: 4.8, petals: 10, bloom: 49, depth: 0.86, hue: 0.1 },
    { x: 1018, y: 794, height: 415, scale: 1.16, rotation: -4, curve: 61, thickness: 5.8, petals: 12, bloom: 58, depth: 1.02, hue: 0.16 },
    { x: 1195, y: 818, height: 270, scale: 0.84, rotation: 7, curve: -42, thickness: 4.2, petals: 8, bloom: 40, depth: 0.72, hue: 0.22 },
    { x: 1325, y: 770, height: 500, scale: 1.35, rotation: -3, curve: 86, thickness: 6.8, petals: 14, bloom: 67, depth: 1.16, hue: 0.08 },
    { x: 1465, y: 828, height: 345, scale: 0.96, rotation: 8, curve: -78, thickness: 4.9, petals: 10, bloom: 47, depth: 0.83, hue: 0.14 },
    { x: 760, y: 842, height: 240, scale: 0.78, rotation: -1, curve: 46, thickness: 3.8, petals: 9, bloom: 37, depth: 0.66, hue: 0.2 }
  ];

  const START_FRACTIONS = [0, 0.28, 0.47, 0.6, 0.7, 0.78, 0.84, 0.89, 0.93, 0.96];

  class Util {
    /**
     * Creates an SVG node and applies attributes in one pass.
     * @param {string} tag SVG element tag name.
     * @param {Object<string, string|number>} attrs Attributes to apply.
     * @returns {SVGElement} The created SVG node.
     */
    static svg(tag, attrs = {}) {
      const element = document.createElementNS(SVG_NS, tag);
      Util.attr(element, attrs);
      return element;
    }

    /**
     * Applies SVG attributes without forcing layout reads.
     * @param {Element} element Target element.
     * @param {Object<string, string|number|null|undefined>} attrs Attribute map.
     * @returns {Element} The target element for chaining.
     */
    static attr(element, attrs) {
      Object.entries(attrs).forEach(([key, value]) => {
        if (value !== null && value !== undefined) {
          element.setAttribute(key, String(value));
        }
      });
      return element;
    }

    /**
     * Keeps a number inside an inclusive range.
     * @param {number} value Input number.
     * @param {number} min Lower bound.
     * @param {number} max Upper bound.
     * @returns {number} Clamped number.
     */
    static clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    /**
     * Blends between two values.
     * @param {number} a Start value.
     * @param {number} b End value.
     * @param {number} t Normalized progress.
     * @returns {number} Interpolated value.
     */
    static lerp(a, b, t) {
      return a + (b - a) * t;
    }

    /**
     * Cubic ease for organic growth and fading.
     * @param {number} t Normalized progress.
     * @returns {number} Eased progress.
     */
    static easeInOutCubic(t) {
      const n = Util.clamp(t, 0, 1);
      return n < 0.5 ? 4 * n * n * n : 1 - Math.pow(-2 * n + 2, 3) / 2;
    }

    /**
     * Gives stems an organic fast-start and slow-finish profile.
     * This lets each next flower begin when the previous stem appears near halfway
     * while every stem still reaches full height on the same frame.
     * @param {number} t Normalized growth progress.
     * @returns {number} Eased stem growth.
     */
    static stemGrowth(t) {
      const n = Util.clamp(t, 0, 1);
      return 1 - Math.pow(1 - n, 2);
    }

    /**
     * Overshooting ease for petals that unfold past their resting position.
     * @param {number} t Normalized progress.
     * @returns {number} Eased progress with overshoot.
     */
    static easeOutBack(t) {
      const n = Util.clamp(t, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(n - 1, 3) + c1 * Math.pow(n - 1, 2);
    }

    /**
     * Gives a smooth bell-shaped pulse.
     * @param {number} t Normalized progress.
     * @returns {number} Pulse value from 0 to 1.
     */
    static sinePulse(t) {
      return Math.sin(Util.clamp(t, 0, 1) * Math.PI);
    }

    /**
     * Evaluates a cubic Bezier point used by the stem and leaf anchors.
     * @param {{x:number,y:number}} p0 Start point.
     * @param {{x:number,y:number}} p1 First control point.
     * @param {{x:number,y:number}} p2 Second control point.
     * @param {{x:number,y:number}} p3 End point.
     * @param {number} t Normalized curve position.
     * @returns {{x:number,y:number}} Point on the curve.
     */
    static cubicPoint(p0, p1, p2, p3, t) {
      const n = Util.clamp(t, 0, 1);
      const inv = 1 - n;
      return {
        x: inv * inv * inv * p0.x + 3 * inv * inv * n * p1.x + 3 * inv * n * n * p2.x + n * n * n * p3.x,
        y: inv * inv * inv * p0.y + 3 * inv * inv * n * p1.y + 3 * inv * n * n * p2.y + n * n * n * p3.y
      };
    }

    /**
     * Builds a closed rounded petal with the base at the local origin.
     * @param {number} width Petal width.
     * @param {number} length Petal length.
     * @returns {string} SVG path data.
     */
    static petalPath(width, length) {
      const half = width / 2;
      return `M 0 0 C ${-half} ${-length * 0.28}, ${-half} ${-length * 0.82}, 0 ${-length} C ${half} ${-length * 0.82}, ${half} ${-length * 0.28}, 0 0 Z`;
    }

    /**
     * Builds a tapered leaf path with an anchored base.
     * @param {number} width Leaf width.
     * @param {number} length Leaf length.
     * @param {number} side Direction multiplier, -1 for left and 1 for right.
     * @returns {string} SVG path data.
     */
    static leafPath(width, length, side) {
      const tipX = side * length;
      const c1 = side * length * 0.34;
      const c2 = side * length * 0.72;
      return `M 0 0 C ${c1} ${-width}, ${c2} ${-width * 0.9}, ${tipX} 0 C ${c2} ${width * 0.84}, ${c1} ${width}, 0 0 Z`;
    }
  }

  class Wind {
    constructor() {
      this.baseSpeed = 0.00035;
      this.secondSpeed = 0.00019;
      this.thirdSpeed = 0.00009;
    }

    /**
     * Produces slowly changing wind strength without random jumps.
     * @param {number} time Current scene time in milliseconds.
     * @returns {number} Wind value roughly between -1 and 1.
     */
    value(time) {
      return (
        Math.sin(time * this.baseSpeed) * 0.52 +
        Math.sin(time * this.secondSpeed + 1.7) * 0.31 +
        Math.sin(time * this.thirdSpeed + 4.2) * 0.17
      );
    }

    /**
     * Calculates local sway for one flower.
     * @param {number} time Current scene time in milliseconds.
     * @param {number} phase Per-flower phase offset.
     * @param {number} amplitude Flower-specific amplitude.
     * @param {number} speed Flower-specific sway speed.
     * @returns {number} Rotation in degrees.
     */
    sway(time, phase, amplitude, speed) {
      const globalWind = this.value(time);
      const localMotion = Math.sin(time * speed + phase) * 0.45;
      return (globalWind + localMotion) * amplitude;
    }
  }

  class AnimationController {
    constructor(field) {
      this.field = field;
      this.startTime = 0;
      this.frameId = 0;
      this.running = false;
      this.tick = this.tick.bind(this);
    }

    /**
     * Starts the requestAnimationFrame loop.
     * @returns {void}
     */
    start() {
      if (this.running) {
        return;
      }
      this.running = true;
      this.startTime = performance.now();
      this.frameId = requestAnimationFrame(this.tick);
    }

    /**
     * Stops the animation and releases the active frame callback.
     * @returns {void}
     */
    stop() {
      this.running = false;
      cancelAnimationFrame(this.frameId);
    }

    /**
     * Advances the scene using a wrapped loop clock.
     * @param {number} now Current high resolution time.
     * @returns {void}
     */
    tick(now) {
      if (!this.running) {
        return;
      }
      const elapsed = now - this.startTime;
      const loopTime = elapsed % CONFIG.loopDuration;
      this.field.update(loopTime, elapsed);
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  class Background {
    constructor(svg) {
      this.svg = svg;
      this.stars = [];
      this.mist = [];
      this.group = Util.svg('g', { class: 'gff-background' });
      this.svg.appendChild(this.group);
      this.createSky();
      this.createMoon();
      this.createStars();
      this.createMist();
      this.createHills();
    }

    /**
     * Adds the animated night sky base.
     * @returns {void}
     */
    createSky() {
      this.group.appendChild(Util.svg('rect', {
        width: CONFIG.viewBoxWidth,
        height: CONFIG.viewBoxHeight,
        fill: 'url(#gff-sky-gradient)'
      }));
      this.group.appendChild(Util.svg('rect', {
        width: CONFIG.viewBoxWidth,
        height: CONFIG.viewBoxHeight,
        fill: 'url(#gff-vignette-gradient)',
        opacity: 0.82
      }));
    }

    /**
     * Adds the moon and its soft halo.
     * @returns {void}
     */
    createMoon() {
      const moon = Util.svg('g', { class: 'gff-moon' });
      moon.appendChild(Util.svg('circle', { cx: 1265, cy: 142, r: 104, fill: '#f8e8ad', opacity: 0.11, filter: 'url(#gff-soft-blur)' }));
      moon.appendChild(Util.svg('circle', { cx: 1265, cy: 142, r: 55, fill: '#f8eec4', opacity: 0.86 }));
      moon.appendChild(Util.svg('circle', { cx: 1241, cy: 126, r: 8, fill: '#d9c788', opacity: 0.34 }));
      moon.appendChild(Util.svg('circle', { cx: 1284, cy: 154, r: 12, fill: '#d9c788', opacity: 0.22 }));
      moon.appendChild(Util.svg('circle', { cx: 1273, cy: 110, r: 5, fill: '#d9c788', opacity: 0.2 }));
      this.group.appendChild(moon);
      this.moon = moon;
    }

    /**
     * Builds a deterministic star field with individual twinkle phases.
     * @returns {void}
     */
    createStars() {
      const starGroup = Util.svg('g', { class: 'gff-stars' });
      for (let index = 0; index < 120; index += 1) {
        const x = (index * 137.53) % CONFIG.viewBoxWidth;
        const y = 28 + ((index * 83.17) % 470);
        const radius = 0.8 + ((index * 17) % 19) / 12;
        const opacity = 0.22 + ((index * 31) % 50) / 100;
        const star = Util.svg('circle', {
          cx: x.toFixed(2),
          cy: y.toFixed(2),
          r: radius.toFixed(2),
          fill: index % 7 === 0 ? '#ffe7a6' : '#fff8d6',
          opacity: opacity.toFixed(2)
        });
        starGroup.appendChild(star);
        this.stars.push({ element: star, phase: index * 0.71, speed: 0.001 + (index % 9) * 0.00013, base: opacity });
      }
      this.group.appendChild(starGroup);
    }

    /**
     * Adds wide translucent mist bands that drift across the field.
     * @returns {void}
     */
    createMist() {
      const mistGroup = Util.svg('g', { class: 'gff-mist' });
      const paths = [
        { d: 'M -180 595 C 90 535, 250 655, 520 590 C 815 520, 980 665, 1240 592 C 1460 530, 1640 580, 1810 548 L 1810 660 L -180 665 Z', opacity: 0.16, speed: 0.018, y: 0 },
        { d: 'M -220 687 C 80 618, 245 708, 525 672 C 790 637, 1010 725, 1290 666 C 1510 620, 1668 676, 1835 640 L 1835 745 L -220 752 Z', opacity: 0.19, speed: -0.013, y: 10 },
        { d: 'M -260 746 C 45 690, 310 780, 610 730 C 890 682, 1110 792, 1400 722 C 1580 682, 1715 733, 1870 705 L 1870 822 L -260 822 Z', opacity: 0.22, speed: 0.01, y: 0 }
      ];
      paths.forEach((item, index) => {
        const path = Util.svg('path', {
          d: item.d,
          fill: index === 0 ? '#746ca3' : '#385465',
          opacity: item.opacity,
          filter: 'url(#gff-fog-blur)'
        });
        mistGroup.appendChild(path);
        this.mist.push({ element: path, speed: item.speed, y: item.y, phase: index * 2.3 });
      });
      this.group.appendChild(mistGroup);
    }

    /**
     * Creates distant hills and foreground ground glow bands.
     * @returns {void}
     */
    createHills() {
      this.group.appendChild(Util.svg('path', {
        d: 'M 0 735 C 190 665, 300 718, 475 650 C 700 565, 835 720, 1015 645 C 1235 555, 1390 670, 1600 604 L 1600 900 L 0 900 Z',
        fill: '#0d211c',
        opacity: 0.74
      }));
      this.group.appendChild(Util.svg('path', {
        d: 'M 0 792 C 245 740, 360 812, 575 750 C 815 682, 1000 824, 1222 745 C 1392 685, 1498 745, 1600 710 L 1600 900 L 0 900 Z',
        fill: '#071811',
        opacity: 0.94
      }));
      this.group.appendChild(Util.svg('rect', {
        x: 0,
        y: 792,
        width: CONFIG.viewBoxWidth,
        height: 108,
        fill: 'url(#gff-ground-gradient)',
        opacity: 0.82
      }));
    }

    /**
     * Updates twinkling stars, drifting fog, and moon breathing.
     * @param {number} loopTime Time inside the current loop.
     * @param {number} elapsed Absolute animation time.
     * @returns {void}
     */
    update(loopTime, elapsed) {
      this.stars.forEach((star) => {
        const twinkle = 0.55 + Math.sin(elapsed * star.speed + star.phase) * 0.45;
        star.element.setAttribute('opacity', (star.base * (0.55 + twinkle * 0.7)).toFixed(3));
      });

      this.mist.forEach((mist) => {
        const drift = Math.sin(elapsed * 0.00013 + mist.phase) * 18 + loopTime * mist.speed;
        mist.element.setAttribute('transform', `translate(${drift.toFixed(2)} ${mist.y})`);
      });

      const moonBreath = 1 + Math.sin(elapsed * 0.00055) * 0.012;
      this.moon.setAttribute('transform', `translate(1265 142) scale(${moonBreath.toFixed(4)}) translate(-1265 -142)`);
    }
  }

  class Leaf {
    constructor(flower, index, options) {
      this.flower = flower;
      this.index = index;
      this.anchor = options.anchor;
      this.side = options.side;
      this.angle = options.angle;
      this.width = options.width;
      this.length = options.length;
      this.delay = options.delay;
      this.duration = options.duration;
      this.group = Util.svg('g', { class: 'gff-leaf' });
      this.path = Util.svg('path', {
        d: Util.leafPath(this.width, this.length, this.side),
        fill: 'url(#gff-leaf-gradient)',
        stroke: '#d0b85c',
        'stroke-width': 0.8,
        opacity: 0
      });
      this.vein = Util.svg('path', {
        d: `M 0 0 C ${this.side * this.length * 0.32} ${-this.width * 0.15}, ${this.side * this.length * 0.66} ${-this.width * 0.08}, ${this.side * this.length} 0`,
        fill: 'none',
        stroke: '#ffe386',
        'stroke-width': 0.7,
        opacity: 0.36
      });
      this.group.append(this.path, this.vein);
    }

    /**
     * Appends the leaf to the supplied group.
     * @param {SVGGElement} parent Parent group.
     * @returns {void}
     */
    mount(parent) {
      parent.appendChild(this.group);
    }

    /**
     * Animates leaf emergence while the parent stem is still growing.
     * @param {number} stemProgress Current normalized stem progress.
     * @param {number} swayAngle Current parent sway in degrees.
     * @returns {void}
     */
    update(stemProgress, swayAngle) {
      const point = this.flower.pointAt(this.anchor);
      const raw = (stemProgress - this.delay) / this.duration;
      const progress = Util.easeOutBack(Util.clamp(raw, 0, 1));
      const opacity = stemProgress >= this.delay ? Util.clamp((raw + 0.16) / 0.7, 0, 1) : 0;
      const unfold = Util.lerp(this.angle * 0.28, this.angle, Util.clamp(progress, 0, 1));
      this.group.setAttribute(
        'transform',
        `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${(unfold + swayAngle * 0.28).toFixed(2)}) scale(${Math.max(0, progress).toFixed(3)})`
      );
      this.path.setAttribute('opacity', (opacity * this.flower.depthOpacity).toFixed(3));
      this.vein.setAttribute('opacity', (opacity * 0.36).toFixed(3));
    }
  }

  class Particle {
    constructor(parent, flower, index) {
      this.flower = flower;
      this.index = index;
      this.element = Util.svg('circle', {
        r: 1,
        fill: '#fff0a8',
        opacity: 0,
        filter: 'url(#gff-particle-glow)'
      });
      parent.appendChild(this.element);
      this.seed = index * 19.37 + flower.index * 31.11;
      this.delay = (index / CONFIG.particlesPerFlower) * 0.58;
      this.lifetime = 0.55 + (index % 5) * 0.08;
      this.angle = -Math.PI / 2 + Math.sin(this.seed) * 0.92;
      this.distance = 44 + (index % 7) * 10 + flower.bloomRadius * 0.45;
      this.size = 1.8 + (index % 4) * 0.8;
    }

    /**
     * Moves one reusable bloom particle through its emission arc.
     * @param {number} bloomProgress Normalized global bloom progress.
     * @param {number} sceneFade Current scene fade multiplier.
     * @returns {void}
     */
    update(bloomProgress, sceneFade) {
      const local = Util.clamp((bloomProgress - this.delay) / this.lifetime, 0, 1);
      const wave = Math.sin(local * Math.PI);
      const tip = this.flower.tip;
      const driftX = Math.cos(this.angle) * this.distance * local + Math.sin(this.seed + local * 7) * 12;
      const driftY = Math.sin(this.angle) * this.distance * local - local * local * 64;
      const radius = this.size * (1 - local * 0.65);
      const opacity = wave * sceneFade * this.flower.depthOpacity;
      this.element.setAttribute('cx', (tip.x + driftX).toFixed(2));
      this.element.setAttribute('cy', (tip.y + driftY).toFixed(2));
      this.element.setAttribute('r', Math.max(0.1, radius).toFixed(2));
      this.element.setAttribute('opacity', opacity.toFixed(3));
    }
  }

  class Firefly {
    constructor(parent, index) {
      this.index = index;
      this.baseX = 55 + ((index * 117.7) % 1490);
      this.baseY = 205 + ((index * 73.4) % 540);
      this.radius = 1.4 + (index % 7) * 0.34;
      this.speedX = 0.00015 + (index % 11) * 0.000025;
      this.speedY = 0.00022 + (index % 9) * 0.000032;
      this.phase = index * 1.913;
      this.element = Util.svg('circle', {
        cx: this.baseX,
        cy: this.baseY,
        r: this.radius,
        fill: index % 3 === 0 ? '#ffe06e' : '#fff1a8',
        opacity: 0,
        filter: 'url(#gff-firefly-glow)'
      });
      parent.appendChild(this.element);
    }

    /**
     * Updates firefly position and fade using looping trigonometric motion.
     * @param {number} elapsed Absolute scene time in milliseconds.
     * @param {number} sceneFade Current scene fade multiplier.
     * @returns {void}
     */
    update(elapsed, sceneFade) {
      const x = this.baseX + Math.sin(elapsed * this.speedX + this.phase) * (45 + (this.index % 5) * 11) + Math.sin(elapsed * 0.00047 + this.phase * 0.4) * 18;
      const y = this.baseY + Math.cos(elapsed * this.speedY + this.phase * 0.8) * (26 + (this.index % 6) * 8) + Math.sin(elapsed * 0.00031 + this.phase) * 15;
      const fade = 0.2 + Math.pow(0.5 + Math.sin(elapsed * (0.001 + (this.index % 4) * 0.00012) + this.phase) * 0.5, 1.7) * 0.76;
      this.element.setAttribute('cx', x.toFixed(2));
      this.element.setAttribute('cy', y.toFixed(2));
      this.element.setAttribute('opacity', (fade * sceneFade).toFixed(3));
      this.element.setAttribute('r', (this.radius * (0.8 + fade * 0.45)).toFixed(2));
    }
  }

  class Flower {
    constructor(field, blueprint, index) {
      this.field = field;
      this.index = index;
      this.blueprint = blueprint;
      this.x = blueprint.x;
      this.y = blueprint.y;
      this.height = blueprint.height;
      this.scale = blueprint.scale;
      this.rotation = blueprint.rotation;
      this.curve = blueprint.curve;
      this.thickness = blueprint.thickness;
      this.petalCount = blueprint.petals;
      this.bloomRadius = blueprint.bloom;
      this.depth = blueprint.depth;
      this.depthOpacity = Util.clamp(0.48 + this.depth * 0.5, 0.45, 1);
      this.startTime = CONFIG.growEnd * START_FRACTIONS[index % START_FRACTIONS.length];
      this.growDuration = CONFIG.growEnd - this.startTime;
      this.bloomStart = CONFIG.growEnd + CONFIG.budHold;
      this.phase = index * 0.83;
      this.swayAmplitude = 1.4 + this.depth * 2.1 + (index % 3) * 0.34;
      this.swaySpeed = 0.00062 + (index % 5) * 0.00007;
      this.tip = { x: this.curve * 0.18, y: -this.height };
      this.c1 = { x: this.curve * -0.14, y: -this.height * 0.32 };
      this.c2 = { x: this.curve * 0.94, y: -this.height * 0.72 };
      this.c3 = { x: this.tip.x, y: this.tip.y };
      this.root = Util.svg('g', { class: 'gff-flower' });
      this.flowerMotionGroup = Util.svg('g', { class: 'gff-flower-motion' });
      this.root.appendChild(this.flowerMotionGroup);
      this.leaves = [];
      this.petals = [];
      this.createElements();
    }

    /**
     * Creates all reusable SVG elements for one flower.
     * @returns {void}
     */
    createElements() {
      this.groundGlow = Util.svg('ellipse', {
        cx: 0,
        cy: 10,
        rx: 36 * this.scale,
        ry: 9 * this.scale,
        fill: 'url(#gff-ground-glow)',
        opacity: 0
      });

      this.stem = Util.svg('path', {
        d: this.stemPath(),
        fill: 'none',
        stroke: 'url(#gff-stem-gradient)',
        'stroke-width': this.thickness,
        'stroke-linecap': 'round',
        filter: this.depth > 0.8 ? 'url(#gff-stem-glow)' : 'url(#gff-background-soften)',
        opacity: this.depthOpacity
      });

      this.leafGroup = Util.svg('g', { class: 'gff-leaves' });
      this.createLeaves();

      this.budGroup = Util.svg('g', { class: 'gff-bud' });
      this.budGlow = Util.svg('ellipse', {
        cx: 0,
        cy: -6,
        rx: 22,
        ry: 28,
        fill: '#f7c95e',
        opacity: 0,
        filter: 'url(#gff-bloom-glow)'
      });
      this.budCore = Util.svg('path', {
        d: 'M 0 -34 C -18 -24, -20 -4, 0 12 C 20 -4, 18 -24, 0 -34 Z',
        fill: 'url(#gff-bud-gradient)',
        stroke: '#ffe59b',
        'stroke-width': 1,
        opacity: 0
      });
      this.budGroup.append(this.budGlow, this.budCore);

      this.bloomGroup = Util.svg('g', { class: 'gff-bloom' });
      this.outerGlow = Util.svg('circle', {
        cx: 0,
        cy: 0,
        r: this.bloomRadius * 1.62,
        fill: 'url(#gff-bloom-radial)',
        opacity: 0,
        filter: 'url(#gff-bloom-glow)'
      });
      this.bloomGroup.appendChild(this.outerGlow);
      this.createPetals();
      this.centerGlow = Util.svg('circle', {
        cx: 0,
        cy: 0,
        r: this.bloomRadius * 0.34,
        fill: '#fff7ca',
        opacity: 0,
        filter: 'url(#gff-center-glow)'
      });
      this.center = Util.svg('circle', {
        cx: 0,
        cy: 0,
        r: this.bloomRadius * 0.2,
        fill: 'url(#gff-center-gradient)',
        stroke: '#fff1a7',
        'stroke-width': 1,
        opacity: 0
      });
      this.bloomGroup.append(this.centerGlow, this.center);

      this.flowerMotionGroup.append(this.groundGlow, this.stem, this.leafGroup, this.budGroup, this.bloomGroup);
    }

    /**
     * Creates varied leaves that emerge at different stem heights.
     * @returns {void}
     */
    createLeaves() {
      const count = 2 + (this.index % 5);
      for (let i = 0; i < count; i += 1) {
        const side = (i + this.index) % 2 === 0 ? -1 : 1;
        const anchor = Util.clamp(0.22 + i * (0.58 / Math.max(1, count - 1)) + Math.sin(this.index + i) * 0.035, 0.18, 0.79);
        const leaf = new Leaf(this, i, {
          anchor,
          side,
          angle: side * (20 + (i % 3) * 13 + this.index % 4),
          width: 13 + (i % 3) * 3 + this.depth * 2,
          length: 42 + (this.index % 4) * 8 + i * 5,
          delay: Math.max(0.06, anchor - 0.14),
          duration: 0.22 + (i % 3) * 0.04
        });
        leaf.mount(this.leafGroup);
        this.leaves.push(leaf);
      }
    }

    /**
     * Creates rounded glowing petals around the flower center.
     * @returns {void}
     */
    createPetals() {
      for (let i = 0; i < this.petalCount; i += 1) {
        const petalWidth = this.bloomRadius * (0.28 + (i % 3) * 0.025);
        const petalLength = this.bloomRadius * (0.92 + (i % 4) * 0.055);
        const petal = Util.svg('path', {
          d: Util.petalPath(petalWidth, petalLength),
          fill: i % 2 === 0 ? 'url(#gff-petal-gradient-a)' : 'url(#gff-petal-gradient-b)',
          stroke: '#fff0a3',
          'stroke-width': 0.8,
          opacity: 0,
          filter: 'url(#gff-petal-glow)'
        });
        this.bloomGroup.appendChild(petal);
        this.petals.push({
          element: petal,
          angle: (360 / this.petalCount) * i,
          startAngle: (360 / this.petalCount) * i * 0.32,
          restScale: 0.9 + (i % 4) * 0.035,
          length: petalLength
        });
      }
    }

    /**
     * Returns the curved stem path in local flower coordinates.
     * @returns {string} SVG path data.
     */
    stemPath() {
      return `M 0 0 C ${this.c1.x.toFixed(2)} ${this.c1.y.toFixed(2)}, ${this.c2.x.toFixed(2)} ${this.c2.y.toFixed(2)}, ${this.c3.x.toFixed(2)} ${this.c3.y.toFixed(2)}`;
    }

    /**
     * Mounts the flower and measures the stem path length for dash animation.
     * @param {SVGGElement} parent Parent group.
     * @returns {void}
     */
    mount(parent) {
      parent.appendChild(this.root);
      let length = 1;
      try {
        length = this.stem.getTotalLength();
      } catch (error) {
        length = this.height * 1.08;
      }
      this.stemLength = length;
      this.stem.setAttribute('stroke-dasharray', length.toFixed(2));
      this.stem.setAttribute('stroke-dashoffset', length.toFixed(2));
    }

    /**
     * Samples a point along this flower's curved stem.
     * @param {number} t Normalized path location.
     * @returns {{x:number,y:number}} Local point on the stem.
     */
    pointAt(t) {
      return Util.cubicPoint({ x: 0, y: 0 }, this.c1, this.c2, this.c3, t);
    }

    /**
     * Calculates visible scene progress for this flower.
     * @param {number} loopTime Time inside the current loop.
     * @returns {{stem:number,bud:number,bloom:number,fade:number}} Phase data.
      */
    progress(loopTime) {
      const stemRaw = (loopTime - this.startTime) / this.growDuration;
      const stem = Util.stemGrowth(stemRaw);
      const budRaw = (loopTime - CONFIG.growEnd + 480) / (CONFIG.budHold + 480);
      const bloomRaw = (loopTime - this.bloomStart) / CONFIG.bloomDuration;
      const fade = loopTime < CONFIG.fadeStart ? 1 : 1 - Util.clamp((loopTime - CONFIG.fadeStart) / CONFIG.fadeDuration, 0, 1);
      return {
        stem,
        bud: Util.clamp(budRaw, 0, 1),
        bloom: Util.clamp(bloomRaw, 0, 1),
        fade
      };
    }

    /**
     * Updates stem growth, leaves, bud, synchronized bloom, glow, and wind.
     * @param {number} loopTime Time inside the current loop.
     * @param {number} elapsed Absolute animation time.
     * @returns {void}
     */
    update(loopTime, elapsed) {
      const state = this.progress(loopTime);
      const sway = this.field.wind.sway(elapsed, this.phase, this.swayAmplitude, this.swaySpeed);
      const bloomEase = Util.easeOutBack(state.bloom);
      const bloomSettled = Util.clamp(bloomEase, 0, 1.08);
      const pulse = 0.7 + Math.sin(elapsed * 0.0021 + this.phase) * 0.18 + Math.sin(elapsed * 0.0009 + this.phase * 2) * 0.12;
      const sceneOpacity = state.fade;
      const rootScale = this.scale * (0.88 + this.depth * 0.12);

      this.root.setAttribute('opacity', sceneOpacity.toFixed(3));
      this.root.setAttribute('transform', `translate(${this.x} ${this.y}) scale(${rootScale.toFixed(3)})`);
      this.flowerMotionGroup.setAttribute('transform', `rotate(${(this.rotation + sway).toFixed(2)} 0 0)`);

      this.stem.setAttribute('stroke-dashoffset', (this.stemLength * (1 - state.stem)).toFixed(2));
      this.stem.setAttribute('opacity', (this.depthOpacity * sceneOpacity).toFixed(3));
      this.groundGlow.setAttribute('opacity', (state.stem * 0.5 * sceneOpacity * pulse * this.depth).toFixed(3));
      this.groundGlow.setAttribute('rx', (Util.lerp(18, 52 * this.depth, state.stem) * this.scale).toFixed(2));

      this.leaves.forEach((leaf) => leaf.update(state.stem, sway));

      const stemTip = this.pointAt(Util.clamp(state.stem, 0.03, 1));
      const budScale = state.stem >= 0.95 ? Util.easeOutBack(state.bud) : Math.min(state.stem, 0.9) * 0.45;
      const budOpacity = state.stem > 0.78 && state.bloom < 0.75 ? (1 - Util.clamp(state.bloom * 1.25, 0, 1)) * sceneOpacity : 0;
      this.budGroup.setAttribute('transform', `translate(${stemTip.x.toFixed(2)} ${stemTip.y.toFixed(2)}) rotate(${(-sway * 0.6).toFixed(2)}) scale(${Math.max(0.01, budScale).toFixed(3)})`);
      this.budGlow.setAttribute('opacity', (budOpacity * 0.4 * pulse).toFixed(3));
      this.budCore.setAttribute('opacity', (budOpacity * this.depthOpacity).toFixed(3));

      this.bloomGroup.setAttribute('transform', `translate(${this.tip.x.toFixed(2)} ${this.tip.y.toFixed(2)}) rotate(${(-sway * 0.45).toFixed(2)})`);
      this.updateBloom(state.bloom, bloomSettled, pulse, sceneOpacity);
    }

    /**
     * Animates petals and center glow after the synchronized bloom trigger.
     * @param {number} bloomProgress Raw normalized bloom progress.
     * @param {number} bloomEase Eased bloom amount with slight overshoot.
     * @param {number} pulse Continuous glow pulse.
     * @param {number} sceneOpacity Current loop fade multiplier.
     * @returns {void}
     */
    updateBloom(bloomProgress, bloomEase, pulse, sceneOpacity) {
      const visible = bloomProgress > 0 ? 1 : 0;
      const settle = bloomProgress >= 1 ? 1 : bloomEase;
      const glowPower = Util.clamp(bloomProgress * 1.25, 0, 1) * sceneOpacity;
      this.outerGlow.setAttribute('opacity', (visible * glowPower * 0.45 * pulse * this.depth).toFixed(3));
      this.outerGlow.setAttribute('r', (this.bloomRadius * Util.lerp(0.55, 1.95, Util.clamp(settle, 0, 1))).toFixed(2));
      this.centerGlow.setAttribute('opacity', (visible * glowPower * 0.88 * pulse).toFixed(3));
      this.centerGlow.setAttribute('r', (this.bloomRadius * Util.lerp(0.06, 0.45, Util.clamp(settle, 0, 1))).toFixed(2));
      this.center.setAttribute('opacity', (visible * glowPower).toFixed(3));
      this.center.setAttribute('r', (this.bloomRadius * Util.lerp(0.05, 0.2, Util.clamp(settle, 0, 1))).toFixed(2));

      this.petals.forEach((petal, i) => {
        const localDelay = (i % 3) * 0.03;
        const local = Util.clamp((bloomProgress - localDelay) / 0.72, 0, 1);
        const unfold = Util.easeOutBack(local);
        const openAngle = Util.lerp(petal.startAngle, petal.angle, Util.clamp(unfold, 0, 1));
        const openScale = Math.max(0.01, Util.lerp(0.04, petal.restScale, unfold));
        const outward = Util.lerp(3, this.bloomRadius * 0.18, Util.clamp(unfold, 0, 1));
        const opacity = Util.clamp(local * 1.35, 0, 1) * sceneOpacity * this.depthOpacity;
        petal.element.setAttribute('opacity', opacity.toFixed(3));
        petal.element.setAttribute(
          'transform',
          `rotate(${openAngle.toFixed(2)}) translate(0 ${(-outward).toFixed(2)}) scale(${openScale.toFixed(3)})`
        );
      });
    }
  }

  class FlowerField {
    constructor(options = {}) {
      this.options = options;
      this.container = this.resolveContainer(options.container);
      this.wind = new Wind();
      this.flowers = [];
      this.fireflies = [];
      this.particles = [];
      this.controller = new AnimationController(this);
      this.scene = null;
      this.background = null;
      this.flowerLayer = null;
      this.fireflyLayer = null;
      this.particleLayer = null;
      this.build();
    }

    /**
     * Finds or creates the host container.
     * @param {string|Element|undefined} target Optional selector or element.
     * @returns {Element} Container element.
     */
    resolveContainer(target) {
      if (target instanceof Element) {
        return target;
      }
      if (typeof target === 'string') {
        const found = document.querySelector(target);
        if (found) {
          return found;
        }
      }
      const existing = document.getElementById('glowing-flower-field');
      if (existing) {
        return existing;
      }
      const created = document.createElement('div');
      created.id = 'glowing-flower-field';
      document.body.appendChild(created);
      return created;
    }

    /**
     * Builds styles, SVG definitions, and all persistent scene nodes.
     * @returns {void}
     */
    build() {
      this.injectStyles();
      this.container.classList.add('gff-stage');
      this.container.innerHTML = '';
      this.scene = Util.svg('svg', {
        class: 'gff-scene',
        viewBox: `0 0 ${CONFIG.viewBoxWidth} ${CONFIG.viewBoxHeight}`,
        preserveAspectRatio: 'xMidYMid slice',
        role: 'img',
        'aria-label': 'Animated glowing flower field at night'
      });
      this.container.appendChild(this.scene);
      this.createDefinitions();
      this.background = new Background(this.scene);
      this.flowerLayer = Util.svg('g', { class: 'gff-flower-layer' });
      this.particleLayer = Util.svg('g', { class: 'gff-particle-layer' });
      this.fireflyLayer = Util.svg('g', { class: 'gff-firefly-layer' });
      this.scene.append(this.flowerLayer, this.particleLayer, this.fireflyLayer);
      this.createFlowers();
      this.createParticles();
      this.createFireflies();
    }

    /**
     * Adds scoped CSS needed by the generated SVG and default full-screen host.
     * @returns {void}
     */
    injectStyles() {
      if (document.getElementById('gff-runtime-style')) {
        return;
      }
      const style = document.createElement('style');
      style.id = 'gff-runtime-style';
      style.textContent = `
        .gff-stage {
          position: relative;
          width: 100%;
          min-height: 100vh;
          overflow: hidden;
          background: #02040f;
          isolation: isolate;
        }
        .gff-scene {
          display: block;
          width: 100%;
          height: 100%;
          min-height: 100vh;
          overflow: hidden;
          transform: translateZ(0);
          contain: layout paint style;
        }
        .gff-flower,
        .gff-firefly-layer circle,
        .gff-particle-layer circle,
        .gff-stars circle,
        .gff-mist path {
          will-change: transform, opacity;
        }
        @media (max-width: 720px) {
          .gff-scene {
            min-height: 100svh;
          }
        }
      `;
      document.head.appendChild(style);
    }

    /**
     * Creates all gradients and filters used by the scene.
     * @returns {void}
     */
    createDefinitions() {
      const defs = Util.svg('defs');
      defs.innerHTML = `
        <linearGradient id="gff-sky-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#07051c"/>
          <stop offset="42%" stop-color="#111742"/>
          <stop offset="72%" stop-color="#111026"/>
          <stop offset="100%" stop-color="#020509"/>
        </linearGradient>
        <radialGradient id="gff-vignette-gradient" cx="50%" cy="45%" r="72%">
          <stop offset="0%" stop-color="#1b2b58" stop-opacity="0.12"/>
          <stop offset="58%" stop-color="#070a18" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.82"/>
        </radialGradient>
        <linearGradient id="gff-ground-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#17301f" stop-opacity="0.92"/>
          <stop offset="65%" stop-color="#07130d" stop-opacity="0.98"/>
          <stop offset="100%" stop-color="#020604"/>
        </linearGradient>
        <linearGradient id="gff-stem-gradient" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#4c6228"/>
          <stop offset="38%" stop-color="#8f8e39"/>
          <stop offset="72%" stop-color="#dbb653"/>
          <stop offset="100%" stop-color="#ffe17d"/>
        </linearGradient>
        <linearGradient id="gff-leaf-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#365d27"/>
          <stop offset="54%" stop-color="#9c9738"/>
          <stop offset="100%" stop-color="#ffbf58"/>
        </linearGradient>
        <linearGradient id="gff-bud-gradient" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#b87324"/>
          <stop offset="54%" stop-color="#f6bb4e"/>
          <stop offset="100%" stop-color="#fff1a0"/>
        </linearGradient>
        <linearGradient id="gff-petal-gradient-a" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#d8671c"/>
          <stop offset="48%" stop-color="#ffb331"/>
          <stop offset="100%" stop-color="#fff0a3"/>
        </linearGradient>
        <linearGradient id="gff-petal-gradient-b" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#f18625"/>
          <stop offset="55%" stop-color="#ffd15a"/>
          <stop offset="100%" stop-color="#fff7ca"/>
        </linearGradient>
        <radialGradient id="gff-bloom-radial" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fff7c8" stop-opacity="0.95"/>
          <stop offset="30%" stop-color="#ffd45d" stop-opacity="0.52"/>
          <stop offset="70%" stop-color="#ff861f" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#ff861f" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="gff-center-gradient" cx="50%" cy="43%" r="62%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="48%" stop-color="#fff2a5"/>
          <stop offset="100%" stop-color="#ff9d2f"/>
        </radialGradient>
        <radialGradient id="gff-ground-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffd86b" stop-opacity="0.55"/>
          <stop offset="65%" stop-color="#dd842a" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="#dd842a" stop-opacity="0"/>
        </radialGradient>
        <filter id="gff-soft-blur" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="18"/>
        </filter>
        <filter id="gff-fog-blur" x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation="22"/>
        </filter>
        <filter id="gff-background-soften" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="0.45"/>
        </filter>
        <filter id="gff-stem-glow" x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="2.6" result="blur"/>
          <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0.95 0 0.72 0 0 0.45 0 0 0.2 0 0.05 0 0 0 0.72 0" result="glow"/>
          <feMerge>
            <feMergeNode in="glow"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <filter id="gff-petal-glow" x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="3.2" result="blur"/>
          <feColorMatrix in="blur" type="matrix" values="1 0 0 0 1 0 0.66 0 0 0.38 0 0 0.12 0 0.02 0 0 0 0.82 0" result="glow"/>
          <feMerge>
            <feMergeNode in="glow"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <filter id="gff-bloom-glow" x="-140%" y="-140%" width="380%" height="380%">
          <feGaussianBlur stdDeviation="9"/>
        </filter>
        <filter id="gff-center-glow" x="-160%" y="-160%" width="420%" height="420%">
          <feGaussianBlur stdDeviation="6"/>
        </filter>
        <filter id="gff-firefly-glow" x="-450%" y="-450%" width="1000%" height="1000%">
          <feGaussianBlur stdDeviation="4" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <filter id="gff-particle-glow" x="-350%" y="-350%" width="800%" height="800%">
          <feGaussianBlur stdDeviation="2.4" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      `;
      this.scene.appendChild(defs);
    }

    /**
     * Instantiates and mounts all flowers.
     * @returns {void}
     */
    createFlowers() {
      FLOWERS.slice(0, CONFIG.flowerCount)
        .sort((a, b) => a.depth - b.depth)
        .forEach((blueprint, sortedIndex) => {
          const originalIndex = FLOWERS.indexOf(blueprint);
          const flower = new Flower(this, blueprint, originalIndex);
          flower.mount(this.flowerLayer);
          this.flowers.push(flower);
          if (blueprint.depth < 0.8) {
            flower.root.setAttribute('filter', 'url(#gff-background-soften)');
          }
          flower.root.dataset.layer = String(sortedIndex);
        });
    }

    /**
     * Pre-creates all bloom particles so the loop never allocates them.
     * @returns {void}
     */
    createParticles() {
      this.flowers.forEach((flower) => {
        for (let index = 0; index < CONFIG.particlesPerFlower; index += 1) {
          this.particles.push(new Particle(this.particleLayer, flower, index));
        }
      });
    }

    /**
     * Pre-creates fireflies with deterministic varied motion.
     * @returns {void}
     */
    createFireflies() {
      for (let index = 0; index < CONFIG.fireflyCount; index += 1) {
        this.fireflies.push(new Firefly(this.fireflyLayer, index));
      }
    }

    /**
     * Starts the animation loop.
     * @returns {FlowerField} This instance.
     */
    start() {
      this.controller.start();
      return this;
    }

    /**
     * Stops the animation loop.
     * @returns {FlowerField} This instance.
     */
    stop() {
      this.controller.stop();
      return this;
    }

    /**
     * Removes generated nodes and active animation callbacks.
     * @returns {void}
     */
    destroy() {
      this.stop();
      if (this.scene && this.scene.parentNode) {
        this.scene.parentNode.removeChild(this.scene);
      }
      this.flowers = [];
      this.fireflies = [];
      this.particles = [];
    }

    /**
     * Updates every visual system from a single frame callback.
     * @param {number} loopTime Time inside the current animation loop.
     * @param {number} elapsed Absolute scene time.
     * @returns {void}
     */
    update(loopTime, elapsed) {
      const fade = loopTime < CONFIG.fadeStart ? 1 : 1 - Util.clamp((loopTime - CONFIG.fadeStart) / CONFIG.fadeDuration, 0, 1);
      this.background.update(loopTime, elapsed);
      this.flowers.forEach((flower) => flower.update(loopTime, elapsed));
      const bloomProgress = Util.clamp((loopTime - (CONFIG.growEnd + CONFIG.budHold)) / CONFIG.bloomDuration, 0, 1);
      this.particles.forEach((particle) => particle.update(bloomProgress, fade));
      this.fireflies.forEach((firefly) => firefly.update(elapsed, fade));
    }
  }

  /**
   * Creates and starts the flower field once the document is ready.
   * @returns {void}
   */
  function boot() {
    if (window.__glowingFlowerFieldInstance) {
      window.__glowingFlowerFieldInstance.destroy();
    }
    window.__glowingFlowerFieldInstance = new FlowerField().start();
  }

  window.GlowingFlowerField = FlowerField;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
