/* Zombie Shooter - HTML5 Canvas
   Controls: WASD to move, Mouse to aim, Click to shoot, R to restart
*/

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const HUD = {
  hp: document.getElementById("hp"),
  ammo: document.getElementById("ammo"),
  score: document.getElementById("score"),
  wave: document.getElementById("wave"),
};
const overlay = document.getElementById("overlay");
const ovTitle = document.getElementById("ovTitle");
const ovBody = document.getElementById("ovBody");
const restartBtn = document.getElementById("restartBtn");

// Load images (sprites). If missing, code will fallback to shapes.
const playerImg = document.getElementById("img-player");
const zombieImg = document.getElementById("img-zombie");
const zombieDogImg = document.getElementById("img-zombie-dog");
const mutatedImg = document.getElementById("img-mutated");
const bossImg = document.getElementById("img-boss");
const bulletImg = document.getElementById("img-bullet");
const bgImg = document.getElementById("img-bg");
const bloodImg = document.getElementById("img-blood");

// Game constants
const WIDTH = canvas.width, HEIGHT = canvas.height;
const PLAYER_SPEED = 280; // pixels/sec (delta-time applied)
const BULLET_SPEED = 700; // px/sec
const ZOMBIE_BASE_SPEED = 120; // px/sec
const SPAWN_BASE = 1.2; // seconds
const MAX_ZOMBIES = 60;
const PLAYER_RADIUS = 18;
const ZOMBIE_RADIUS = 16;
const BULLET_RADIUS = 4;
const PLAYER_COOLDOWN = 0.12; // seconds

let keys = {};
let mouse = { x: WIDTH / 2, y: HEIGHT / 2, down: false };

canvas.addEventListener("mousemove", e => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  mouse.x = (e.clientX - rect.left) * scaleX;
  mouse.y = (e.clientY - rect.top) * scaleY;
});
canvas.addEventListener("mousedown", e => { if (e.button === 0) mouse.down = true; });
canvas.addEventListener("mouseup", e => { if (e.button === 0) mouse.down = false; });

window.addEventListener("keydown", e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === "r") restart();
});
window.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
restartBtn.addEventListener("click", restart);

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx*dx + dy*dy; }
function randRange(a, b) { return a + Math.random() * (b - a); }
function angleBetween(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

class Player {
  constructor() {
    this.x = WIDTH / 2;
    this.y = HEIGHT / 2;
    this.hp = 100;
    this.score = 0;
    this.ammo = Infinity; // set finite if using pickups
    this.cooldown = 0;
  }
  update(dt) {
    let dx = 0, dy = 0;
    if (keys["w"]) dy -= 1;
    if (keys["s"]) dy += 1;
    if (keys["a"]) dx -= 1;
    if (keys["d"]) dx += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy); dx /= len; dy /= len;
      this.x = clamp(this.x + dx * PLAYER_SPEED * dt, PLAYER_RADIUS, WIDTH - PLAYER_RADIUS);
      this.y = clamp(this.y + dy * PLAYER_SPEED * dt, PLAYER_RADIUS, HEIGHT - PLAYER_RADIUS);
    }
    if (this.cooldown > 0) this.cooldown -= dt;
    if (mouse.down && this.cooldown <= 0 && this.ammo > 0) {
      const angle = angleBetween(this.x, this.y, mouse.x, mouse.y);
      bullets.push(new Bullet(this.x, this.y, angle));
      this.cooldown = PLAYER_COOLDOWN;
    }
  }
  draw() {
    // If sprite exists, draw rotated towards mouse
    if (playerImg && playerImg.complete && playerImg.naturalWidth) {
      const ang = angleBetween(this.x, this.y, mouse.x, mouse.y);
      const w = playerImg.naturalWidth, h = playerImg.naturalHeight;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(ang);
      ctx.drawImage(playerImg, -w/2, -h/2);
      ctx.restore();
    } else {
      // Fallback circle
      ctx.fillStyle = "#36d399";
      ctx.beginPath(); ctx.arc(this.x, this.y, PLAYER_RADIUS, 0, Math.PI * 2); ctx.fill();
      // gun line
      const ang = angleBetween(this.x, this.y, mouse.x, mouse.y);
      const gx = this.x + Math.cos(ang) * (PLAYER_RADIUS + 12);
      const gy = this.y + Math.sin(ang) * (PLAYER_RADIUS + 12);
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(gx, gy); ctx.stroke();
    }
  }
}

class Bullet {
  constructor(x, y, angle) {
    this.x = x; this.y = y;
    this.dx = Math.cos(angle) * BULLET_SPEED;
    this.dy = Math.sin(angle) * BULLET_SPEED;
    this.alive = true;
  }
  update(dt) {
    this.x += this.dx * dt;
    this.y += this.dy * dt;
    if (this.x < -20 || this.x > WIDTH + 20 || this.y < -20 || this.y > HEIGHT + 20) this.alive = false;
  }
  draw() {
    if (bulletImg && bulletImg.complete && bulletImg.naturalWidth) {
      const w = bulletImg.naturalWidth, h = bulletImg.naturalHeight;
      ctx.drawImage(bulletImg, this.x - w/2, this.y - h/2);
    } else {
      ctx.fillStyle = "#fcd34d";
      ctx.beginPath(); ctx.arc(this.x, this.y, BULLET_RADIUS, 0, Math.PI * 2); ctx.fill();
    }
  }
}

class Zombie {
  constructor(img, speedMul = 1, hp = 2) {
    const side = Math.floor(Math.random() * 4);
    if (side === 0) { this.x = randRange(0, WIDTH); this.y = -40; }
    else if (side === 1) { this.x = WIDTH + 40; this.y = randRange(0, HEIGHT); }
    else if (side === 2) { this.x = randRange(0, WIDTH); this.y = HEIGHT + 40; }
    else { this.x = -40; this.y = randRange(0, HEIGHT); }
    this.speed = (ZOMBIE_BASE_SPEED + Math.random() * 50) * speedMul;
    this.hp = hp;
    this.img = img;
  }
  update(dt, target) {
    const ang = angleBetween(this.x, this.y, target.x, target.y);
    this.x += Math.cos(ang) * this.speed * dt;
    this.y += Math.sin(ang) * this.speed * dt;
  }
  draw() {
    if (this.img && this.img.complete && this.img.naturalWidth) {
      const w = this.img.naturalWidth, h = this.img.naturalHeight;
      ctx.drawImage(this.img, this.x - w/2, this.y - h/2);
    } else {
      ctx.fillStyle = "#ef4444";
      ctx.beginPath(); ctx.arc(this.x, this.y, ZOMBIE_RADIUS, 0, Math.PI * 2); ctx.fill();
      // eyes
      ctx.fillStyle = "#ff004c";
      ctx.beginPath(); ctx.arc(this.x - 5, this.y - 3, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(this.x + 5, this.y - 3, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
}

class ZombieDog extends Zombie {
  constructor() { super(zombieDogImg, 1.8, 1); }
  draw() {
    if (this.img && this.img.complete && this.img.naturalWidth) {
      const w = this.img.naturalWidth, h = this.img.naturalHeight;
      ctx.drawImage(this.img, this.x - w/2, this.y - h/2);
    } else {
      ctx.fillStyle = "#c2410c"; // brownish fast dog
      ctx.beginPath(); ctx.arc(this.x, this.y, ZOMBIE_RADIUS * 0.7, 0, Math.PI * 2); ctx.fill();
    }
  }
}

class MutatedZombie extends Zombie {
  constructor() { super(mutatedImg, 1.2, 3); }
  draw() {
    if (this.img && this.img.complete && this.img.naturalWidth) {
      const w = this.img.naturalWidth, h = this.img.naturalHeight;
      ctx.drawImage(this.img, this.x - w/2, this.y - h/2);
    } else {
      ctx.fillStyle = "#22c55e"; // toxic green
      ctx.beginPath(); ctx.arc(this.x, this.y, ZOMBIE_RADIUS * 1.2, 0, Math.PI * 2); ctx.fill();
    }
  }
}

class BossZombie extends Zombie {
  constructor() { super(bossImg, 0.8, 8); }
  draw() {
    if (this.img && this.img.complete && this.img.naturalWidth) {
      const w = this.img.naturalWidth, h = this.img.naturalHeight;
      ctx.drawImage(this.img, this.x - w/2, this.y - h/2);
    } else {
      ctx.fillStyle = "#7c3aed"; // purple boss
      ctx.beginPath(); ctx.arc(this.x, this.y, ZOMBIE_RADIUS * 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

let player, bullets, zombies, spawnTimer, wave, bloodStains;

function restart() {
  overlay.classList.add("hidden");
  player = new Player();
  bullets = [];
  zombies = [];
  bloodStains = []; // {x,y,img,ttl}
  spawnTimer = 0;
  wave = 1;
  lastTime = performance.now();
}

function updateHUD() {
  HUD.hp.textContent = `HP: ${player.hp}`;
  HUD.ammo.textContent = player.ammo === Infinity ? "Ammo: ∞" : `Ammo: ${player.ammo}`;
  HUD.score.textContent = `Score: ${player.score}`;
  HUD.wave.textContent = `Wave: ${wave}`;
}

function spawnZombies(dt) {
  spawnTimer += dt;
  const interval = Math.max(0.35, SPAWN_BASE - wave * 0.07);
  if (spawnTimer >= interval && zombies.length < MAX_ZOMBIES) {
    spawnTimer = 0;
    const r = Math.random();
    if (r < 0.62) zombies.push(new Zombie(zombieImg, 1, 2));
    else if (r < 0.80) zombies.push(new ZombieDog());
    else if (r < 0.95) zombies.push(new MutatedZombie());
    else zombies.push(new BossZombie());
  }
}

function addBlood(x, y) {
  bloodStains.push({
    x, y, ttl: 12, img: bloodImg && bloodImg.complete && bloodImg.naturalWidth ? bloodImg : null
  });
}

function handleCollisions() {
  // bullets vs zombies
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    for (let j = zombies.length - 1; j >= 0; j--) {
      const z = zombies[j];
      if (dist2(b.x, b.y, z.x, z.y) <= (BULLET_RADIUS + ZOMBIE_RADIUS) ** 2) {
        bullets.splice(i, 1);
        z.hp -= 1;
        addBlood(z.x, z.y);
        if (z.hp <= 0) {
          zombies.splice(j, 1);
          player.score += 10;
        }
        break;
      }
    }
  }
  // zombies vs player
  for (let j = zombies.length - 1; j >= 0; j--) {
    const z = zombies[j];
    if (dist2(player.x, player.y, z.x, z.y) <= (PLAYER_RADIUS + ZOMBIE_RADIUS) ** 2) {
      player.hp -= 1;
      const ang = angleBetween(z.x, z.y, player.x, player.y);
      player.x = clamp(player.x + Math.cos(ang) * 120 * dtGlobal, PLAYER_RADIUS, WIDTH - PLAYER_RADIUS);
      player.y = clamp(player.y + Math.sin(ang) * 120 * dtGlobal, PLAYER_RADIUS, HEIGHT - PLAYER_RADIUS);
      addBlood(player.x, player.y);
      if (player.hp <= 0) return gameOver();
    }
  }
}

function gameOver() {
  ovTitle.textContent = "Game Over";
  ovBody.textContent = `Score: ${player.score} · Wave: ${wave}`;
  overlay.classList.remove("hidden");
}

function renderBackground() {
  if (bgImg && bgImg.complete && bgImg.naturalWidth) {
    ctx.drawImage(bgImg, 0, 0, WIDTH, HEIGHT);
  } else {
    // Neon grid fallback
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    for (let x = 0; x < WIDTH; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); ctx.stroke();
    }
    for (let y = 0; y < HEIGHT; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); ctx.stroke();
    }
    ctx.restore();
  }
}

function renderBlood() {
  for (let i = bloodStains.length - 1; i >= 0; i--) {
    const s = bloodStains[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, s.ttl / 12);
    if (s.img) {
      const w = s.img.naturalWidth, h = s.img.naturalHeight;
      ctx.drawImage(s.img, s.x - w/2, s.y - h/2);
    } else {
      ctx.fillStyle = "rgba(200,0,0,0.6)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, 12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    s.ttl -= dtGlobal;
    if (s.ttl <= 0) bloodStains.splice(i, 1);
  }
}

function update(dt) {
  player.update(dt);
  bullets.forEach(b => b.update(dt));
  bullets = bullets.filter(b => b.alive);
  zombies.forEach(z => z.update(dt, player));
  handleCollisions();

  // wave scales by score
  const nextWave = Math.floor(player.score / 120) + 1;
  if (nextWave > wave) wave = nextWave;

  spawnZombies(dt);
  updateHUD();
}

function render() {
  renderBackground();
  renderBlood();
  zombies.forEach(z => z.draw());
  bullets.forEach(b => b.draw());
  player.draw();
}

// Main loop with delta-time
let lastTime = performance.now();
let dtGlobal = 0;
function loop() {
  const now = performance.now();
  dtGlobal = (now - lastTime) / 1000;
  lastTime = now;

  // Clamp dt to avoid huge steps on tab switch
  const dt = Math.min(dtGlobal, 0.033);

  update(dt);
  render();
  requestAnimationFrame(loop);
}

// Start
restart();
loop();