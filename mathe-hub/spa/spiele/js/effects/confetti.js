const COLORS = ["#ff2b4f", "#ff8a00", "#ffd000", "#19d65c", "#1f8bff", "#ff2fa0", "#00d8ff"];
const MAX_PARTICLES = 500;
const MAX_RATIO = 1.5;

let canvas = null;
let context = null;
let ratio = 1;
let particles = [];
let emitters = [];
let lastTime = 0;
let isRunning = false;

function getUnit() {
  return Math.min(window.innerWidth, window.innerHeight) / 100;
}

function ensureCanvas() {
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "confetti-canvas";
    document.body.append(canvas);
    context = canvas.getContext("2d");
  }
  ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
  const width = Math.round(window.innerWidth * ratio);
  const height = Math.round(window.innerHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function createParticle({ x, y, angle, speed, size = 1, gravity = 1, lifetime = 3 + Math.random() * 1.5 }) {
  const unit = getUnit();
  return {
    x,
    y,
    vx: Math.cos(angle) * speed * unit,
    vy: Math.sin(angle) * speed * unit,
    width: (0.9 + Math.random() * 1.1) * unit * size,
    height: (0.5 + Math.random() * 0.6) * unit * size,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 12,
    tilt: Math.random() * Math.PI * 2,
    tiltSpeed: 4 + Math.random() * 6,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    gravity,
    age: 0,
    lifetime,
  };
}

function spawnRainParticle() {
  if (particles.length >= MAX_PARTICLES) return;
  particles.push(
    createParticle({
      x: Math.random() * window.innerWidth,
      y: -2 * getUnit(),
      angle: Math.PI / 2 + (Math.random() - 0.5) * 0.6,
      speed: 6 + Math.random() * 10,
      size: 1.1,
      gravity: 0.35,
      lifetime: 8,
    }),
  );
}

function update(deltaTime) {
  const gravity = 90 * getUnit();
  const horizontalDrag = 0.3 ** deltaTime;
  const verticalDrag = 0.55 ** deltaTime;
  for (const emitter of emitters) {
    emitter.carry += emitter.rate * deltaTime;
    while (emitter.carry >= 1) {
      emitter.carry -= 1;
      spawnRainParticle();
    }
  }
  for (const particle of particles) {
    particle.age += deltaTime;
    particle.vy = (particle.vy + gravity * particle.gravity * deltaTime) * verticalDrag;
    particle.vx *= horizontalDrag;
    particle.x += particle.vx * deltaTime;
    particle.y += particle.vy * deltaTime;
    particle.rotation += particle.spin * deltaTime;
    particle.tilt += particle.tiltSpeed * deltaTime;
  }
}

function clear() {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
}

function draw() {
  clear();
  for (const particle of particles) {
    const squash = Math.cos(particle.tilt);
    const cos = Math.cos(particle.rotation) * ratio;
    const sin = Math.sin(particle.rotation) * ratio;
    context.setTransform(cos, sin, -sin * squash, cos * squash, particle.x * ratio, particle.y * ratio);
    context.globalAlpha = Math.max(Math.min((particle.lifetime - particle.age) * 2, 1), 0);
    context.fillStyle = particle.color;
    context.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height);
  }
  context.globalAlpha = 1;
}

function frame(now) {
  const deltaTime = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  emitters = emitters.filter((emitter) => !emitter.isStopped);
  update(deltaTime);
  draw();
  particles = particles.filter(
    (particle) => particle.age < particle.lifetime && particle.y < window.innerHeight + 40,
  );
  if (particles.length > 0 || emitters.length > 0) {
    requestAnimationFrame(frame);
  } else {
    isRunning = false;
    clear();
  }
}

function start() {
  if (isRunning) return;
  isRunning = true;
  lastTime = performance.now();
  requestAnimationFrame(frame);
}

export function fireConfetti({ x, y, count = 80, power = 1, size = 1.4 }) {
  ensureCanvas();
  for (let index = 0; index < count; index += 1) {
    if (particles.length >= MAX_PARTICLES) break;
    const angle = Math.random() * Math.PI * 2;
    const speed = (30 + Math.random() * 70) * power;
    particles.push(createParticle({ x, y, angle, speed, size }));
  }
  start();
}

export function startConfettiRain({ rate = 60 }) {
  ensureCanvas();
  const emitter = { rate, carry: 0, isStopped: false };
  emitters.push(emitter);
  start();
  return () => {
    emitter.isStopped = true;
  };
}