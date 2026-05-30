const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const elements = {
  score: document.getElementById("score"),
  highScore: document.getElementById("highScore"),
  speed: document.getElementById("speed"),
  restartButton: document.getElementById("restartButton"),
  pauseButton: document.getElementById("pauseButton"),
  soundButton: document.getElementById("soundButton"),
  overlay: document.getElementById("overlay"),
  overlayKicker: document.getElementById("overlayKicker"),
  overlayTitle: document.getElementById("overlayTitle"),
  overlayText: document.getElementById("overlayText"),
  overlayButton: document.getElementById("overlayButton")
};

const config = {
  gridSize: 24,
  baseStepMs: 150,
  minStepMs: 55,
  speedStep: 6,
  highScoreKey: "neon-snake-high-score"
};

const directions = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 }
};

const tileCount = canvas.width / config.gridSize;
let audioContext;
let soundEnabled = true;
let highScore = Number(localStorage.getItem(config.highScoreKey)) || 0;

let state;

function createInitialState() {
  const snake = [
    { x: 8, y: 12 },
    { x: 7, y: 12 },
    { x: 6, y: 12 }
  ];

  return {
    snake,
    previousSnake: snake.map(copyCell),
    food: null,
    direction: { x: 1, y: 0 },
    queuedDirection: { x: 1, y: 0 },
    score: 0,
    stepMs: config.baseStepMs,
    status: "ready",
    lastFrameTime: performance.now(),
    stepAccumulator: 0,
    touchStart: null
  };
}

function copyCell(cell) {
  return { x: cell.x, y: cell.y };
}

function bootGame() {
  state = createInitialState();
  state.food = createFood();
  updateHud();
  showOverlay("Ready", "Press Start", "Use arrow keys or swipe to move. Space pauses and resumes.", "Start Game");
  requestAnimationFrame(gameLoop);
}

function startGame() {
  state = createInitialState();
  state.status = "running";
  state.food = createFood();
  updateHud();
  hideOverlay();
  playTone(740, 0.08, "triangle");
}

function restartGame() {
  startGame();
}

function createFood() {
  let food;

  do {
    food = {
      x: Math.floor(Math.random() * tileCount),
      y: Math.floor(Math.random() * tileCount)
    };
  } while (state.snake.some(part => sameCell(part, food)));

  return food;
}

function sameCell(a, b) {
  return a.x === b.x && a.y === b.y;
}

function updateHud() {
  elements.score.textContent = state.score;
  elements.highScore.textContent = highScore;
  elements.speed.textContent = `${(config.baseStepMs / state.stepMs).toFixed(1)}x`;
  elements.pauseButton.textContent = state.status === "paused" ? "Resume" : "Pause";
  elements.soundButton.textContent = soundEnabled ? "Sound On" : "Sound Off";
  elements.soundButton.setAttribute("aria-pressed", String(soundEnabled));
}

function showOverlay(kicker, title, text, buttonText) {
  elements.overlayKicker.textContent = kicker;
  elements.overlayTitle.textContent = title;
  elements.overlayText.textContent = text;
  elements.overlayButton.textContent = buttonText;
  elements.overlay.classList.remove("hidden");
}

function hideOverlay() {
  elements.overlay.classList.add("hidden");
}

function setDirection(nextDirection) {
  if (state.status === "ready") {
    startGame();
  }

  if (state.status !== "running") {
    return;
  }

  const isReversal =
    nextDirection.x + state.direction.x === 0 &&
    nextDirection.y + state.direction.y === 0;

  if (!isReversal) {
    state.queuedDirection = nextDirection;
  }
}

function togglePause() {
  if (state.status === "ready") {
    startGame();
    return;
  }

  if (state.status === "gameover") {
    restartGame();
    return;
  }

  if (state.status === "paused") {
    state.status = "running";
    state.lastFrameTime = performance.now();
    hideOverlay();
  } else {
    state.status = "paused";
    showOverlay("Paused", "Hold Tight", "Resume when you are ready.", "Resume");
  }

  updateHud();
}

function updateGame() {
  state.previousSnake = state.snake.map(copyCell);
  state.direction = state.queuedDirection;

  const head = state.snake[0];
  const nextHead = {
    x: head.x + state.direction.x,
    y: head.y + state.direction.y
  };

  const ateFood = sameCell(nextHead, state.food);
  const hitWall =
    nextHead.x < 0 ||
    nextHead.x >= tileCount ||
    nextHead.y < 0 ||
    nextHead.y >= tileCount;

  const bodyToCheck = ateFood ? state.snake : state.snake.slice(0, -1);
  const hitSelf = bodyToCheck.some(part => sameCell(part, nextHead));

  if (hitWall || hitSelf) {
    endGame();
    return;
  }

  state.snake.unshift(nextHead);

  if (ateFood) {
    state.score += 10;
    state.stepMs = Math.max(
      config.minStepMs,
      config.baseStepMs - Math.floor(state.score / 10) * config.speedStep
    );
    state.food = createFood();
    playTone(920, 0.055, "sine");
    updateHud();
  } else {
    state.snake.pop();
  }
}

function endGame() {
  state.status = "gameover";
  highScore = Math.max(highScore, state.score);
  localStorage.setItem(config.highScoreKey, String(highScore));
  updateHud();
  playTone(180, 0.22, "sawtooth");
  showOverlay("Game Over", `${state.score} Points`, "Press Enter, Space, or Restart to play again.", "Play Again");
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#08111d");
  gradient.addColorStop(0.52, "#090d17");
  gradient.addColorStop(1, "#0d1220");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = getCssColor("--grid");
  ctx.lineWidth = 1;

  for (let i = 1; i < tileCount; i += 1) {
    const position = i * config.gridSize;
    ctx.beginPath();
    ctx.moveTo(position, 0);
    ctx.lineTo(position, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, position);
    ctx.lineTo(canvas.width, position);
    ctx.stroke();
  }
}

function getCssColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function roundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawFood() {
  const pulse = 0.82 + Math.sin(performance.now() / 120) * 0.12;
  const size = config.gridSize * pulse;
  const offset = (config.gridSize - size) / 2;
  const x = state.food.x * config.gridSize + offset;
  const y = state.food.y * config.gridSize + offset;

  ctx.shadowBlur = 22;
  ctx.shadowColor = getCssColor("--pink");
  ctx.fillStyle = getCssColor("--pink");
  roundedRect(x, y, size, size, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawSnake(progress) {
  state.snake.forEach((part, index) => {
    const previous = state.previousSnake[index] || part;
    const x = (previous.x + (part.x - previous.x) * progress) * config.gridSize;
    const y = (previous.y + (part.y - previous.y) * progress) * config.gridSize;
    const inset = index === 0 ? 2.5 : 4;
    const size = config.gridSize - inset * 2;

    ctx.shadowBlur = index === 0 ? 20 : 12;
    ctx.shadowColor = index === 0 ? getCssColor("--cyan") : getCssColor("--green");
    ctx.fillStyle = index === 0 ? getCssColor("--cyan") : getCssColor("--green");
    roundedRect(x + inset, y + inset, size, size, 7);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (index === 0) {
      drawEyes(x, y);
    }
  });
}

function drawEyes(x, y) {
  const eyeSize = 3.5;
  const center = config.gridSize / 2;
  const forwardX = state.direction.x * 4;
  const forwardY = state.direction.y * 4;
  const sideX = state.direction.y === 0 ? 0 : 4;
  const sideY = state.direction.x === 0 ? 0 : 4;

  ctx.fillStyle = "#031018";
  ctx.fillRect(x + center + forwardX - sideX - eyeSize / 2, y + center + forwardY - sideY - eyeSize / 2, eyeSize, eyeSize);
  ctx.fillRect(x + center + forwardX + sideX - eyeSize / 2, y + center + forwardY + sideY - eyeSize / 2, eyeSize, eyeSize);
}

function draw(progress) {
  drawBackground();
  drawFood();
  drawSnake(progress);
}

function gameLoop(currentTime) {
  const deltaTime = currentTime - state.lastFrameTime;
  state.lastFrameTime = currentTime;

  if (state.status === "running") {
    state.stepAccumulator += deltaTime;

    while (state.stepAccumulator >= state.stepMs) {
      updateGame();
      state.stepAccumulator -= state.stepMs;
    }
  }

  const progress = state.status === "running"
    ? Math.min(state.stepAccumulator / state.stepMs, 1)
    : 1;

  draw(progress);
  requestAnimationFrame(gameLoop);
}

function playTone(frequency, duration, type) {
  if (!soundEnabled) {
    return;
  }

  audioContext ||= new AudioContext();

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.07, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function handleKeydown(event) {
  if (directions[event.code]) {
    event.preventDefault();
    setDirection(directions[event.code]);
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    togglePause();
  }

  if (event.code === "Enter") {
    event.preventDefault();
    restartGame();
  }
}

function handleTouchStart(event) {
  const touch = event.changedTouches[0];
  state.touchStart = { x: touch.clientX, y: touch.clientY };
}

function handleTouchEnd(event) {
  if (!state.touchStart) {
    return;
  }

  const touch = event.changedTouches[0];
  const deltaX = touch.clientX - state.touchStart.x;
  const deltaY = touch.clientY - state.touchStart.y;

  if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 24) {
    return;
  }

  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    setDirection(deltaX > 0 ? directions.ArrowRight : directions.ArrowLeft);
  } else {
    setDirection(deltaY > 0 ? directions.ArrowDown : directions.ArrowUp);
  }

  state.touchStart = null;
}

document.addEventListener("keydown", handleKeydown);
canvas.addEventListener("touchstart", handleTouchStart, { passive: true });
canvas.addEventListener("touchend", handleTouchEnd, { passive: true });

elements.restartButton.addEventListener("click", restartGame);
elements.pauseButton.addEventListener("click", togglePause);
elements.overlayButton.addEventListener("click", () => {
  if (state.status === "paused") {
    togglePause();
  } else {
    restartGame();
  }
});
elements.soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  updateHud();
  playTone(620, 0.05, "square");
});

document.querySelectorAll("[data-direction]").forEach(button => {
  button.addEventListener("click", () => {
    setDirection(directions[`Arrow${button.dataset.direction[0].toUpperCase()}${button.dataset.direction.slice(1)}`]);
  });
});

bootGame();
