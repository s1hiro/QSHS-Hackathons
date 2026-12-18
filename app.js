const state = {
  mode: "idle",
  time: 60,
  served: 0,
  streak: 0,
  activeEvent: "none",
  pots: [
    { status: "empty", ingredients: [], dish: null, timer: null, assembleTimer: null },
    { status: "empty", ingredients: [], dish: null, timer: null, assembleTimer: null }
  ]
};

const timeEl = document.getElementById("time");
const servedEl = document.getElementById("served");
const streakEl = document.getElementById("streak");
const statusEl = document.getElementById("status");
const startButton = document.getElementById("start-button");
const endScreen = document.getElementById("end-screen");
const guestEls = [...document.querySelectorAll(".guest")];
const potEls = [...document.querySelectorAll(".pot")];
let clockId = null;
let patienceId = null;
let sessionId = 0;
let guests = [null, null, null];
let patience = [20, 20, 20];
let refillTimers = [];
let rainFrame = null;
let rainRunning = false;

function setStatus(message) {
  statusEl.textContent = message;
}

function dishIcon(dish) {
  const source = dish === "Hot Soup" ? "assets/herbal-soup.png" : "assets/bean-and-corn-soup.png";
  return `<img class="dish-icon" src="${source}" alt="">`;
}

function updateDisplay() {
  timeEl.textContent = state.time;
  servedEl.textContent = state.served;
  streakEl.textContent = state.streak;
}

function clearTimers() {
  clearInterval(clockId);
  clearInterval(patienceId);
  refillTimers.forEach(clearTimeout);
  refillTimers = [];
  state.pots.forEach(pot => {
    clearTimeout(pot.timer);
    clearTimeout(pot.assembleTimer);
  });
}

function resetGame() {
  clearTimers();
  stopRain();
  sessionId += 1;
  state.mode = "idle";
  state.time = 60;
  state.served = 0;
  state.streak = 0;
  state.activeEvent = "none";
  state.pots.forEach((pot, i) => {
    pot.status = "empty";
    pot.ingredients = [];
    pot.dish = null;
    pot.timer = null;
    pot.assembleTimer = null;
    renderPot(i);
  });
  guests = [null, null, null];
  patience = [20, 20, 20];
  guestEls.forEach((guest, i) => renderGuest(i, newGuest(), true));
  endScreen.hidden = true;
  startButton.textContent = "Start";
  setEvent("none");
  setStatus("Press Start to open the kitchen.");
  setStockLock(false);
  updateDisplay();
}

function startGame() {
  resetGame();
  sessionId += 1;
  state.mode = "playing";
  startButton.textContent = "Restart";
  setStatus("The kitchen is open.");

  clockId = setInterval(() => {
    state.time -= 1;
    updateDisplay();
    if (state.time <= 40 && state.time > 20) setEvent("storm");
    else if (state.time <= 20) setEvent("missing_stock");
    else setEvent("none");
    if (state.time <= 0) endGame();
  }, 1000);
  patienceId = setInterval(tickPatience, 100);
}

function endGame() {
  if (state.mode !== "playing") return;
  state.mode = "ended";
  clearTimers();
  stopRain();
  state.pots.forEach((pot, i) => {
    pot.status = "empty";
    pot.ingredients = [];
    pot.dish = null;
    renderPot(i);
  });
  document.getElementById("final-served").textContent = state.served;
  document.getElementById("final-streak").textContent = state.streak;
  endScreen.hidden = false;
}

function setEvent(eventName) {
  if (state.activeEvent === eventName) {
    if (eventName === "storm" && state.mode === "playing") startRain();
    return;
  }
  state.activeEvent = eventName;
  const banner = document.getElementById("event-banner");
  const icon = document.getElementById("event-icon");
  const name = document.getElementById("event-name");
  const tip = document.getElementById("event-tip");
  banner.className = "event-banner " + (eventName === "none" ? "calm" : eventName);

  if (eventName === "storm") {
    icon.textContent = "STORM";
    name.textContent = "Heavy Storm";
    tip.textContent = "Neighbors are cold! Hot Soup is in high demand.";
    if (state.mode === "playing") startRain();
  } else if (eventName === "missing_stock") {
    icon.textContent = "STOCK";
    name.textContent = "Missing Stock";
    tip.textContent = "Beans & Corn Stew is temporarily unavailable.";
    stopRain();
    setStockLock(true);
  } else {
    icon.textContent = "CALM";
    name.textContent = "Calm Shift";
    tip.textContent = "Kitchen running smoothly.";
    stopRain();
    setStockLock(false);
  }
  guestEls.forEach((_, i) => {
    if (guests[i]) renderGuest(i, guests[i], false);
  });
}

function setStockLock(locked) {
  ["beans", "corn"].forEach(ingredient => {
    const card = document.querySelector(`[data-ingredient="${ingredient}"]`);
    card.classList.toggle("out-of-stock", locked);
    card.draggable = !locked;
    card.querySelector(".stock-badge").hidden = !locked;
  });
}

function newGuest() {
  if (state.activeEvent === "storm" && Math.random() < 0.85) return "Hot Soup";
  if (state.activeEvent === "missing_stock" && Math.random() < 0.6) return "Beans & Corn Stew";
  return Math.random() < 0.5 ? "Hot Soup" : "Beans & Corn Stew";
}

function renderGuest(index, dish, resetPatience) {
  guests[index] = dish;
  if (resetPatience) patience[index] = 20;
  const guest = guestEls[index];
  guest.querySelector(".speech").innerHTML = `Wanting <strong>${dishIcon(dish)} ${dish}</strong>`;
  const needsResponse = state.activeEvent === "missing_stock" && dish === "Beans & Corn Stew";
  guest.classList.toggle("needs-response", needsResponse);
  guest.style.cursor = needsResponse ? "pointer" : "default";
  renderPatience(index);
}

function renderPatience(index) {
  const guest = guestEls[index];
  const amount = Math.max(0, patience[index]);
  guest.querySelector(".patience-bar").style.width = `${amount / 20 * 100}%`;
  guest.querySelector(".patience-label").textContent = `${amount.toFixed(1)}s`;
}

function tickPatience() {
  if (state.mode !== "playing") return;
  for (let i = 0; i < guests.length; i++) {
    if (!guests[i]) continue;
    patience[i] = Math.max(0, patience[i] - 0.1);
    renderPatience(i);
    if (patience[i] <= 0) guestLeaves(i);
  }
}

function guestLeaves(index) {
  if (!guests[index] || state.mode !== "playing") return;
  guests[index] = null;
  patience[index] = 0;
  state.streak = 0;
  updateDisplay();
  renderPatience(index);
  guestEls[index].querySelector(".speech").textContent = "Stepped out";
  setStatus("A neighbor had to head out.");
  const timer = setTimeout(() => {
    if (state.mode === "playing") renderGuest(index, newGuest(), true);
  }, 2500);
  refillTimers.push(timer);
}

function apologize(index) {
  if (state.mode !== "playing" || state.activeEvent !== "missing_stock") return;
  if (guests[index] !== "Beans & Corn Stew") return;
  setStatus("Sorry, it's unavailable — guest thanked you and stepped out.");
  guests[index] = null;
  guestEls[index].classList.remove("needs-response");
  guestEls[index].querySelector(".speech").textContent = "Stepped out";
  const timer = setTimeout(() => {
    if (state.mode === "playing") renderGuest(index, newGuest(), true);
  }, 2500);
  refillTimers.push(timer);
}

function allowDrop(event) {
  event.preventDefault();
}

function dragIngredient(event) {
  const ingredient = event.currentTarget.dataset.ingredient;
  if (state.activeEvent === "missing_stock" && ["beans", "corn"].includes(ingredient)) {
    event.preventDefault();
    setStatus("Beans & Corn Stew ingredients are out of stock.");
    return;
  }
  event.dataTransfer.setData("text/plain", ingredient);
}

function dropPot(event) {
  event.preventDefault();
  startCooking(Number(event.currentTarget.dataset.pot), event.dataTransfer.getData("text/plain"));
  event.currentTarget.classList.remove("drag-over");
}

function startCooking(potIndex, ingredient) {
  if (state.mode !== "playing") {
    setStatus("Start the kitchen before cooking.");
    return;
  }
  if (!["greens", "beans", "corn"].includes(ingredient)) {
    setStatus("Unknown ingredient.");
    return;
  }
  if (state.activeEvent === "missing_stock" && ["beans", "corn"].includes(ingredient)) {
    setStatus("Beans & Corn Stew ingredients are out of stock.");
    return;
  }
  const pot = state.pots[potIndex];
  if (!pot) return;
  if (pot.status === "cooking" || pot.status === "full") {
    setStatus("That pot already has a dish cooking or ready.");
    return;
  }

  if (ingredient === "greens") {
    if (pot.status !== "empty") {
      setStatus("That pot is already being prepared.");
      return;
    }
    beginCook(potIndex, "Hot Soup");
    return;
  }

  if (pot.status === "empty") {
    pot.status = "assembling";
    pot.ingredients = [ingredient];
    scheduleAssembly(potIndex);
  } else if (pot.status === "assembling") {
    if (pot.ingredients.includes(ingredient)) {
      setStatus("That ingredient is already in the pot.");
      return;
    }
    pot.ingredients.push(ingredient);
    scheduleAssembly(potIndex);
  } else {
    setStatus("That pot is already being prepared.");
    return;
  }
  renderPot(potIndex);
  setStatus("Preparing Beans & Corn Stew.");
}

function scheduleAssembly(potIndex) {
  const pot = state.pots[potIndex];
  clearTimeout(pot.assembleTimer);
  pot.assembleTimer = setTimeout(() => beginCook(potIndex, "Beans & Corn Stew"), 600);
}

function beginCook(potIndex, dish) {
  const pot = state.pots[potIndex];
  if (pot.status === "cooking" || pot.status === "full") return;
  pot.status = "cooking";
  pot.dish = dish;
  renderPot(potIndex);
  setStatus(`Cooking ${dish}.`);
  const cookingSession = sessionId;
  const started = Date.now();
  const progressTimer = setInterval(() => {
    if (cookingSession !== sessionId || pot.status !== "cooking") {
      clearInterval(progressTimer);
      return;
    }
    const percent = Math.min(100, (Date.now() - started) / 20);
    renderProgress(potIndex, percent);
  }, 100);
  pot.timer = setTimeout(() => {
    clearInterval(progressTimer);
    if (cookingSession !== sessionId || state.mode !== "playing") return;
    pot.status = "full";
    renderProgress(potIndex, 100);
    renderPot(potIndex);
    setStatus(`${dish} is ready.`);
  }, 2000);
}

function renderProgress(potIndex, percent) {
  const potEl = potEls[potIndex];
  potEl.querySelector(".progress-bar").style.width = `${percent}%`;
  potEl.querySelector(".progress").setAttribute("aria-valuenow", String(Math.round(percent)));
}

function renderPot(potIndex) {
  const pot = state.pots[potIndex];
  const potEl = potEls[potIndex];
  const image = potEl.querySelector(".pot-image");
  const ready = potEl.querySelector(".ready-bowl");
  potEl.className = "pot";
  if (pot.status === "cooking" || pot.status === "assembling") potEl.classList.add("cooking");
  if (pot.status === "full") potEl.classList.add("full");
  image.hidden = false;
  image.src = pot.status === "empty" ? "assets/pot-empty.png" : "assets/pot-cooking.png";
  ready.disabled = pot.status !== "full";
  if (pot.status === "full") {
    ready.innerHTML = `${dishIcon(pot.dish)} Serve ${pot.dish}`;
  } else {
    ready.textContent = pot.status === "cooking" ? "Cooking…" : pot.status === "assembling" ? "Preparing…" : "Empty";
  }
  ready.onclick = pot.status === "full" ? () => serveDish(potIndex) : null;
  if (pot.status === "empty") renderProgress(potIndex, 0);
}

function serveDish(potIndex) {
  const pot = state.pots[potIndex];
  if (pot.status !== "full") return;
  const guestIndex = guests.findIndex(dish => dish === pot.dish);
  if (guestIndex === -1) {
    setStatus(`No waiting guest wants ${pot.dish}.`);
    return;
  }
  const servedDish = pot.dish;
  pot.status = "empty";
  pot.ingredients = [];
  pot.dish = null;
  state.served += 1;
  state.streak += 1;
  renderPot(potIndex);
  guests[guestIndex] = null;
  guestEls[guestIndex].querySelector(".speech").innerHTML = "Thank you!";
  updateDisplay();
  setStatus(`Bowl shared: ${servedDish}.`);
  const timer = setTimeout(() => {
    if (state.mode === "playing") renderGuest(guestIndex, newGuest(), true);
  }, 2500);
  refillTimers.push(timer);
}

const rainCanvas = document.getElementById("rain-layer");
const rainContext = rainCanvas.getContext("2d");

function resizeRain() {
  rainCanvas.width = window.innerWidth;
  rainCanvas.height = window.innerHeight;
}

function startRain() {
  if (rainRunning) return;
  rainRunning = true;
  rainCanvas.style.display = "block";
  resizeRain();
  const drops = Array.from({ length: 55 }, () => ({
    x: Math.random() * rainCanvas.width,
    y: Math.random() * rainCanvas.height,
    speed: 2 + Math.random() * 3
  }));
  function draw() {
    if (!rainRunning) return;
    rainContext.clearRect(0, 0, rainCanvas.width, rainCanvas.height);
    rainContext.fillStyle = "rgba(70, 130, 180, .55)";
    drops.forEach(drop => {
      rainContext.beginPath();
      rainContext.arc(drop.x, drop.y, 2, 0, Math.PI * 2);
      rainContext.fill();
      drop.y += drop.speed;
      if (drop.y > rainCanvas.height) drop.y = -5;
    });
    rainFrame = requestAnimationFrame(draw);
  }
  draw();
}

function stopRain() {
  rainRunning = false;
  if (rainFrame) cancelAnimationFrame(rainFrame);
  rainFrame = null;
  rainCanvas.style.display = "none";
  rainContext.clearRect(0, 0, rainCanvas.width, rainCanvas.height);
}

window.addEventListener("resize", () => {
  if (rainRunning) resizeRain();
});

document.querySelectorAll(".ingredient").forEach(card => {
  card.addEventListener("click", () => {
    const ingredient = card.dataset.ingredient;
    if (card.classList.contains("out-of-stock")) {
      setStatus("Beans & Corn Stew ingredients are out of stock.");
      return;
    }
    const potIndex = state.pots.findIndex(pot => pot.status === "empty");
    if (potIndex === -1) {
      setStatus("No empty pot.");
      return;
    }
    startCooking(potIndex, ingredient);
  });
});

guestEls.forEach(guest => {
  guest.addEventListener("click", () => {
    const index = Number(guest.dataset.guest);
    if (state.activeEvent === "missing_stock" && guests[index] === "Beans & Corn Stew") apologize(index);
  });
});

startButton.addEventListener("click", startGame);
document.getElementById("play-again").addEventListener("click", startGame);
resetGame();
