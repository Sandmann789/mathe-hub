const COLORS = ["#ff5fa8", "#ffb36b", "#fff08a", "#7ff0b0", "#6ac8ff", "#c58bff", "#ffffff"];

let canvas = null;
let context = null;
let particles = [];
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
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(window.innerWidth * ratio);
  const height = Math.round(window.innerHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function createParticle({ x, y, angle, speed, delay = 0 }) {
  const unit = getUnit();
  return {
    x,
    y,
    vx: Math.cos(angle) * speed * unit,
    vy: Math.sin(angle) * speed * unit,
    width: (0.9 + Math.random() * 1.1) * unit,
    height: (0.5 + Math.random() * 0.6) * unit,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 12,
    tilt: Math.random() * Math.PI * 2,
    tiltSpeed: 4 + Math.random() * 6,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    delay,
    age: 0,
    lifetime: 3 + Math.random() * 1.5,
  };
}

function update(deltaTime) {
  const gravity = 90 * getUnit();
  const horizontalDrag = 0.3 ** deltaTime;
  const verticalDrag = 0.55 ** deltaTime;
  for (const particle of particles) {
    if (particle.delay > 0) {
      particle.delay -= deltaTime;
      continue;
    }
    particle.age += deltaTime;
    particle.vy = (particle.vy + gravity * deltaTime) * verticalDrag;
    particle.vx *= horizontalDrag;
    particle.x += particle.vx * deltaTime;
    particle.y += particle.vy * deltaTime;
    particle.rotation += particle.spin * deltaTime;
    particle.tilt += particle.tiltSpeed * deltaTime;
  }
}

function draw() {
  context.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (const particle of particles) {
    if (particle.delay > 0) continue;
    context.save();
    context.globalAlpha = Math.max(Math.min((particle.lifetime - particle.age) * 2, 1), 0);
    context.translate(particle.x, particle.y);
    context.rotate(particle.rotation);
    context.scale(1, Math.cos(particle.tilt));
    context.fillStyle = particle.color;
    context.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height);
    context.restore();
  }
}

function frame(now) {
  const deltaTime = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  update(deltaTime);
  draw();
  particles = particles.filter(
    (particle) => particle.age < particle.lifetime && particle.y < window.innerHeight + 40,
  );
  if (particles.length > 0) {
    requestAnimationFrame(frame);
  } else {
    isRunning = false;
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function start() {
  if (isRunning) return;
  isRunning = true;
  lastTime = performance.now();
  requestAnimationFrame(frame);
}

export function fireConfetti({ x, y, count = 80, power = 1 }) {
  ensureCanvas();
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (25 + Math.random() * 65) * power;
    particles.push(createParticle({ x, y, angle, speed }));
  }
  start();
}

export function rainConfetti({ count = 120, duration = 2.5 }) {
  ensureCanvas();
  for (let index = 0; index < count; index += 1) {
    particles.push(
      createParticle({
        x: Math.random() * window.innerWidth,
        y: -Math.random() * 60,
        angle: Math.PI / 2 + (Math.random() - 0.5) * 0.6,
        speed: 12 + Math.random() * 20,
        delay: Math.random() * duration,
      }),
    );
  }
  start();
}