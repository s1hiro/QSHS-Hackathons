const RECIPES = {
  "Herbal Soup": { ingredients: { greens: 1 }, image: "assets/herbal-soup.png" },
  "Bean & Corn Soup": { ingredients: { beans: 1, corn: 1 }, image: "assets/bean-and-corn-soup.png" },
  "Green Bean Soup": { ingredients: { greens: 1, beans: 1 }, image: "assets/herbal-soup.png" },
  "Green Corn Soup": { ingredients: { greens: 1, corn: 1 }, image: "assets/herbal-soup.png" },
  "Steakhouse Salad": { ingredients: { lettuce: 1, croutons: 1, "cooked-steak": 1 }, image: "assets/herbal-soup.png" },
  "Steak Rice Bowl": { ingredients: { "cooked-steak": 1, rice: 1 }, image: "assets/bean-and-corn-soup.png" },
  "Hearty Steak Stew": { ingredients: { "raw-steak": 1, greens: 1, beans: 1 }, image: "assets/bean-and-corn-soup.png" },
  "Garden Rice": { ingredients: { lettuce: 1, rice: 1 }, image: "assets/herbal-soup.png" },
  "Crunchy Rice": { ingredients: { croutons: 1, rice: 1 }, image: "assets/bean-and-corn-soup.png" }
};

const STORM_SOUPS = ["Herbal Soup", "Bean & Corn Soup", "Hearty Steak Stew"];

const GUEST_NAMES = [
  "Arthur", "Ben", "Caleb", "Daniel", "David", "Derek", "Devon", "Eddie",
  "Eli", "Felix", "Frank", "Gabriel", "Gavin", "George", "Grant", "Hector",
  "Henry", "Isaac", "Isaiah", "Jack", "Jacob", "James", "Javier", "Jesse",
  "Joel", "Jonas", "Jordan", "Jose", "Julian", "Keith", "Leo", "Liam",
  "Lucas", "Luis", "Malcolm", "Marco", "Marcus", "Martin", "Mateo", "Micah",
  "Miles", "Nathan", "Noah", "Nolan", "Omar", "Oscar", "Owen", "Paul",
  "Peter", "Rafael", "Ray", "Ruben", "Sam", "Samuel", "Simon", "Theo",
  "Thomas", "Victor", "Walter", "Wes"
];

function getRandomGuestName(activeNames = []) {
  const available = GUEST_NAMES.filter(name => !activeNames.includes(name));
  const pool = available.length > 0 ? available : GUEST_NAMES;
  return pool[Math.floor(Math.random() * pool.length)];
}

const state = {
  mode: "idle",
  time: 60,
  served: 0,
  streak: 0,
  activeEvent: "none",
  pots: [
    { status: "empty", targetRecipe: null, needed: {}, added: {}, guestIndex: null, dish: null, timer: null },
    { status: "empty", targetRecipe: null, needed: {}, added: {}, guestIndex: null, dish: null, timer: null },
    { status: "empty", targetRecipe: null, needed: {}, added: {}, guestIndex: null, dish: null, timer: null }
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
let patience = [40, 40, 40];
let guestNames = [null, null, null];
let selectedGuestIndex = null;
let refillTimers = [];
let extraPotUnlocked = false;
let fastPotUnlocked = false;
let rainFrame = null;
let rainRunning = false;
let manualEvent = false;
let manualEventTimeout = null;
let resetEventPhase = null;

function automaticEventPhase() {
  if (state.time <= 45 && state.time > 30) return "storm";
  if (state.time <= 30 && state.time > 15) return "missing_stock";
  return "none";
}

function recipeUnavailable(dish) {
  if (state.activeEvent !== "missing_stock" || !dish || !RECIPES[dish]) return false;
  return Object.keys(RECIPES[dish].ingredients).some(ingredient => ["beans", "corn"].includes(ingredient));
}

function setStatus(message) { statusEl.textContent = message; }

function updateDisplay() {
  timeEl.textContent = state.time;
  servedEl.textContent = state.served;
  streakEl.textContent = state.streak;
  updateStreakPotProgress();
}

function updateStreakPotProgress() {
  const count = Math.min(state.streak, 10);
  document.getElementById("streak-pot-count").textContent = count;
  document.querySelector(".streak-pot-fill").style.width = `${count * 10}%`;
  const servedCount = Math.min(state.served, 5);
  document.getElementById("served-pot-count").textContent = servedCount;
  document.querySelector(".served-pot-fill").style.width = `${servedCount * 20}%`;
}

function clearTimers() {
  clearInterval(clockId);
  clearInterval(patienceId);
  clearTimeout(manualEventTimeout);
  manualEventTimeout = null;
  refillTimers.forEach(clearTimeout);
  refillTimers = [];
  state.pots.forEach(pot => clearTimeout(pot.timer));
}

function resetPot(index) {
  const pot = state.pots[index];
  pot.status = "empty";
  pot.targetRecipe = null;
  pot.needed = {};
  pot.added = {};
  pot.guestIndex = null;
  pot.dish = null;
  pot.timer = null;
  renderPot(index);
}

function resetGame() {
  clearTimers();
  stopRain();
  sessionId += 1;
  state.mode = "idle";
  manualEvent = false;
  resetEventPhase = null;
  state.time = 60;
  state.served = 0;
  state.streak = 0;
  extraPotUnlocked = false;
  fastPotUnlocked = false;
  state.activeEvent = "none";
  state.pots.forEach((_, i) => resetPot(i));
  potEls[2].hidden = true;
  document.getElementById("pots").classList.remove("extra-pot-active");
  updateStreakPotProgress();
  guests = [null, null, null];
  patience = [40, 40, 40];
  guestNames = [null, null, null];
  selectedGuestIndex = null;
  guestEls.forEach((_, i) => renderGuest(i, newGuest(), true));
  endScreen.hidden = true;
  startButton.textContent = "Start";
  setEvent("none");
  setStockLock(false);
  setStatus("Press Start to open the kitchen.");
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
    if (manualEvent && resetEventPhase) {
      if (automaticEventPhase() !== resetEventPhase) {
        resetEventPhase = null;
        manualEvent = false;
      } else {
        setEvent("none");
      }
    }
    if (!manualEvent) {
      setEvent(automaticEventPhase());
    }
    if (state.time <= 0) endGame();
  }, 1000);
  patienceId = setInterval(tickPatience, 100);
}

function endGame() {
  if (state.mode !== "playing") return;
  state.mode = "ended";
  clearTimers();
  stopRain();
  state.pots.forEach((_, i) => resetPot(i));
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
  banner.className = "event-banner " + (eventName === "none" ? "calm" : eventName);
  const icon = document.getElementById("event-icon");
  const name = document.getElementById("event-name");
  const tip = document.getElementById("event-tip");
  if (eventName === "storm") {
    icon.textContent = "STORM";
    name.textContent = "Heavy Storm";
    tip.textContent = "Neighbors are cold! Warm soups are in high demand.";
    guestEls.forEach((_, i) => {
      const started = state.pots.some(pot => pot.guestIndex === i);
      if (guests[i] && !started) {
        const soup = STORM_SOUPS[Math.floor(Math.random() * STORM_SOUPS.length)];
        guests[i] = soup;
        renderGuest(i, soup, false);
      }
    });
    if (state.mode === "playing") startRain();
  } else if (eventName === "missing_stock") {
    icon.textContent = "STOCK";
    name.textContent = "Missing Stock";
    tip.textContent = "Bean & Corn Soup is temporarily unavailable.";
    stopRain();
    setStockLock(true);
    syncMissingStockGuests();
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
  if (state.activeEvent === "storm" && Math.random() < 0.85) {
    return STORM_SOUPS[Math.floor(Math.random() * STORM_SOUPS.length)];
  }
  const dishes = Object.keys(RECIPES);
  if (state.activeEvent === "missing_stock") {
    const unavailable = dishes.filter(dish => recipeUnavailable(dish));
    const available = dishes.filter(dish => !recipeUnavailable(dish));
    if (unavailable.length && available.length && Math.random() < 0.15) {
      return unavailable[Math.floor(Math.random() * unavailable.length)];
    }
    if (available.length) return available[Math.floor(Math.random() * available.length)];
  }
  return dishes[Math.floor(Math.random() * dishes.length)];
}

function renderGuest(index, dish, resetPatience) {
  guests[index] = dish;
  if (resetPatience) {
    patience[index] = 40;
    guestEls[index].classList.remove("selected");
    const activeNames = guestNames.filter(Boolean);
    guestNames[index] = getRandomGuestName(activeNames);
  }
  const guest = guestEls[index];
  guest.draggable = state.mode === "playing";
  guest.querySelector(".speech").innerHTML = `Guest ${guestNames[index] || "____"}<br>Wanting <strong>${dish}</strong>`;
  const needsResponse = recipeUnavailable(dish);
  guest.classList.toggle("needs-response", needsResponse);
  guest.style.cursor = needsResponse ? "pointer" : "default";
  renderPatience(index);
}

function renderPatience(index) {
  const guest = guestEls[index];
  const amount = Math.max(0, patience[index]);
  guest.querySelector(".patience-bar").style.width = `${amount / 40 * 100}%`;
  guest.querySelector(".patience-label").textContent = `${amount.toFixed(1)}s`;
}

function tickPatience() {
  if (state.mode !== "playing") return;
  if (state.activeEvent === "missing_stock") syncMissingStockGuests();
  for (let i = 0; i < guests.length; i++) {
    if (!guests[i]) continue;
    patience[i] = Math.max(0, patience[i] - 0.1);
    renderPatience(i);
    if (patience[i] <= 0) guestLeaves(i);
  }
}

function syncMissingStockGuests() {
  guestEls.forEach((_, i) => {
    if (guests[i]) renderGuest(i, guests[i], false);
  });
}

function guestLeaves(index) {
  if (!guests[index]) return;
  guests[index] = null;
  guestNames[index] = null;
  guestEls[index].classList.remove("selected");
  patience[index] = 0;
  state.streak = 0;
  updateDisplay();
  guestEls[index].querySelector(".speech").textContent = "Stepped out";
  guestEls[index].draggable = false;
  setStatus("A neighbor had to head out.");
  state.pots.forEach((pot, i) => {
    if (pot.guestIndex === index && pot.status === "empty") resetPot(i);
  });
  const timer = setTimeout(() => {
    if (state.mode === "playing") renderGuest(index, newGuest(), true);
  }, 2500);
  refillTimers.push(timer);
}

function apologize(index) {
  if (state.mode !== "playing" || state.activeEvent !== "missing_stock") return;
  if (!recipeUnavailable(guests[index])) return;
  setStatus("Sorry, it's unavailable — guest thanked you and stepped out.");
  guests[index] = null;
  guestNames[index] = null;
  guestEls[index].classList.remove("selected");
  guestEls[index].draggable = false;
  guestEls[index].classList.remove("needs-response");
  guestEls[index].querySelector(".speech").textContent = "Stepped out";
  const timer = setTimeout(() => {
    if (state.mode === "playing") renderGuest(index, newGuest(), true);
  }, 2500);
  refillTimers.push(timer);
}

function allowDrop(event) { event.preventDefault(); }

function dragGuest(event) {
  const card = event.currentTarget;
  const index = Number(card.dataset.guest);
  if (!guests[index]) {
    event.preventDefault();
    return;
  }
  if (state.activeEvent === "missing_stock" && recipeUnavailable(guests[index])) {
    event.preventDefault();
    setStatus("That recipe is unavailable.");
    return;
  }
  if (event.dataTransfer && card) event.dataTransfer.setDragImage(card, card.offsetWidth / 2, card.offsetHeight / 2);
  event.dataTransfer.setData("application/x-guest", String(index));
  event.dataTransfer.setData("text/plain", "guest:" + index);
}

function dragIngredient(event) {
  const ingredient = event.currentTarget.dataset.ingredient;
  if (state.activeEvent === "missing_stock" && ["beans", "corn"].includes(ingredient)) {
    event.preventDefault();
    setStatus("Bean & Corn Soup ingredients are out of stock.");
    return;
  }
  event.dataTransfer.setData("application/x-ingredient", ingredient);
  event.dataTransfer.setData("text/plain", "ingredient:" + ingredient);
}

function dropPot(event) {
  event.preventDefault();
  const potIndex = Number(event.currentTarget.dataset.pot);
  const guestIndex = event.dataTransfer.getData("application/x-guest");
  const ingredient = event.dataTransfer.getData("application/x-ingredient");
  if (guestIndex !== "") assignGuestToPot(potIndex, Number(guestIndex));
  else if (ingredient) addIngredientToPot(potIndex, ingredient);
}

function assignGuestToPot(potIndex, guestIndex) {
  const pot = state.pots[potIndex];
  if (pot.targetRecipe || pot.status !== "empty") {
    setStatus("That pot already has a recipe or is cooking.");
    return;
  }
  if (guests[guestIndex] == null) {
    setStatus("That guest is no longer waiting.");
    return;
  }
  const dish = guests[guestIndex];
  pot.targetRecipe = dish;
  pot.needed = {};
  Object.keys(RECIPES[dish].ingredients).forEach(ingredient => {
    pot.needed[ingredient] = 1 + Math.floor(Math.random() * 3);
  });
  pot.added = {};
  pot.guestIndex = guestIndex;
  pot.status = "targeted";
  renderPot(potIndex);
  setStatus(`${dish} assigned to pot ${potIndex + 1}.`);
}

function addIngredientToPot(potIndex, ingredient) {
  const pot = state.pots[potIndex];
  if (!pot.targetRecipe) {
    setStatus("Assign a guest recipe to this pot first.");
    return;
  }
  if (pot.status === "cooking" || pot.status === "full") {
    setStatus("That pot already has a dish cooking or ready.");
    return;
  }
  if (state.activeEvent === "missing_stock" && ["beans", "corn"].includes(ingredient)) {
    setStatus("Bean & Corn Soup ingredients are out of stock.");
    return;
  }
  const needed = pot.needed[ingredient] || 0;
  const added = pot.added[ingredient] || 0;
  if (!needed) {
    setStatus(`${ingredient} is not needed for ${pot.targetRecipe}.`);
    return;
  }
  if (added >= needed) {
    setStatus(`${ingredient} is already satisfied.`);
    return;
  }
  pot.added[ingredient] = added + 1;
  renderPot(potIndex);
  if (Object.keys(pot.needed).every(name => (pot.added[name] || 0) >= pot.needed[name])) beginCook(potIndex);
}

function beginCook(potIndex) {
  const pot = state.pots[potIndex];
  pot.status = "cooking";
  pot.dish = pot.targetRecipe;
  renderPot(potIndex);
  setStatus(`Cooking ${pot.dish}.`);
  const cookingSession = sessionId;
  const started = Date.now();
  const cookDuration = fastPotUnlocked && potIndex === 0 ? 1400 : 2000;
  const progressTimer = setInterval(() => {
    if (cookingSession !== sessionId || pot.status !== "cooking") {
      clearInterval(progressTimer);
      return;
    }
    renderProgress(potIndex, Math.min(100, (Date.now() - started) / cookDuration * 100));
  }, 100);
  pot.timer = setTimeout(() => {
    clearInterval(progressTimer);
    if (cookingSession !== sessionId) return;
    pot.status = "full";
    renderProgress(potIndex, 100);
    renderPot(potIndex);
    setStatus(`${pot.dish} is ready.`);
  }, cookDuration);
}

function renderProgress(potIndex, percent) {
  const potEl = potEls[potIndex];
  const clamped = Math.max(0, Math.min(100, percent));
  const bar = potEl.querySelector(".progress-bar");
  bar.style.width = `${clamped}%`;
  if (clamped < 50) {
    const amount = clamped / 50;
    bar.style.backgroundColor = `rgb(${220 + Math.round(amount * 35)}, ${60 + Math.round(amount * 160)}, 60)`;
  } else {
    const amount = (clamped - 50) / 50;
    bar.style.backgroundColor = `rgb(${255 - Math.round(amount * 155)}, ${220 + Math.round(amount * 20)}, ${60 + Math.round(amount * 36)})`;
  }
  potEl.querySelector(".progress").setAttribute("aria-valuenow", String(Math.round(percent)));
}

function renderPot(index) {
  const pot = state.pots[index];
  const potEl = potEls[index];
  const image = potEl.querySelector(".pot-image");
  const target = potEl.querySelector(".pot-target");
  const ready = potEl.querySelector(".ready-bowl");
  potEl.className = "pot";
  if (fastPotUnlocked && index === 0) potEl.classList.add("upgraded");
  if (pot.status === "cooking") potEl.classList.add("cooking");
  if (pot.status === "full") potEl.classList.add("full");
  image.hidden = false;
  image.src = pot.status === "empty" || pot.status === "targeted" ? "assets/pot-empty.png" : "assets/pot-cooking.png";
  if (!pot.targetRecipe) {
    target.textContent = "Pick a guest.";
  } else {
    const needs = Object.keys(pot.needed).map(name => {
      const labels = {
        greens: "Greens", beans: "Beans", corn: "Corn", lettuce: "Lettuce",
        croutons: "Croutons", rice: "Rice", "raw-steak": "Raw Steak", "cooked-steak": "Cooked Steak"
      };
      const label = labels[name] || name;
      return `${label} ${(pot.added[name] || 0)}/${pot.needed[name]}`;
    }).join(", ");
    target.textContent = `Target: ${pot.targetRecipe} — Needs: ${needs}`;
  }
  ready.disabled = pot.status !== "full";
  ready.hidden = pot.status === "empty";
  if (pot.status === "full") {
    ready.innerHTML = `<img class="dish-icon" src="${RECIPES[pot.dish].image}" alt=""> Serve ${pot.dish}`;
    ready.onclick = null;
  } else {
    ready.textContent = pot.status === "cooking" ? "Cooking…" : pot.status === "targeted" ? "Add ingredients" : "Empty";
    ready.onclick = null;
  }
  if (pot.status === "empty") {
    renderProgress(index, 0);
  } else if (pot.status === "targeted") {
    const neededTotal = Object.values(pot.needed).reduce((sum, count) => sum + count, 0);
    const addedTotal = Object.keys(pot.needed).reduce((sum, name) => sum + (pot.added[name] || 0), 0);
    renderProgress(index, neededTotal ? addedTotal / neededTotal * 100 : 0);
  } else if (pot.status === "cooking") {
    renderProgress(index, 0);
  }
}

function serveDish(potIndex) {
  const pot = state.pots[potIndex];
  if (pot.status !== "full") return;
  const guestIndex = pot.guestIndex;
  if (guests[guestIndex] !== pot.dish) {
    setStatus("The linked guest is no longer waiting.");
    return;
  }
  const servedDish = pot.dish;
  state.served += 1;
  state.streak += 1;
  if (state.served >= 5 && !fastPotUnlocked) {
    fastPotUnlocked = true;
    renderPot(0);
    setStatus("Pot 1 upgraded: 30% faster cooking.");
  }
  if (state.streak >= 10 && !extraPotUnlocked) {
    extraPotUnlocked = true;
    potEls[2].hidden = false;
    document.getElementById("pots").classList.add("extra-pot-active");
  }
  updateStreakPotProgress();
  guests[guestIndex] = null;
  guestNames[guestIndex] = null;
  guestEls[guestIndex].classList.remove("selected");
  guestEls[guestIndex].querySelector(".speech").textContent = "Thank you!";
  guestEls[guestIndex].draggable = false;
  resetPot(potIndex);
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
  const drops = Array.from({ length: 110 }, () => ({
    x: Math.random() * rainCanvas.width,
    y: Math.random() * rainCanvas.height,
    speed: 4 + Math.random() * 5
  }));
  function draw() {
    if (!rainRunning) return;
    rainContext.clearRect(0, 0, rainCanvas.width, rainCanvas.height);
    rainContext.fillStyle = "rgba(70,130,180,.55)";
    drops.forEach(drop => {
      rainContext.beginPath();
      rainContext.arc(drop.x, drop.y, 4, 0, Math.PI * 2);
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

window.addEventListener("resize", () => { if (rainRunning) resizeRain(); });

guestEls.forEach(guest => {
  guest.addEventListener("click", () => {
    const index = Number(guest.dataset.guest);
    if (!guests[index]) return;
    selectedGuestIndex = selectedGuestIndex === index ? null : index;
    guestEls.forEach((card, cardIndex) => {
      card.classList.toggle("selected", cardIndex === selectedGuestIndex);
    });
    if (recipeUnavailable(guests[index])) apologize(index);
  });
});

potEls.forEach(potEl => {
  potEl.addEventListener("dragover", allowDrop);
  potEl.addEventListener("drop", dropPot);
  potEl.addEventListener("click", event => {
    const potIndex = Number(potEl.dataset.pot);
    if (potEl.querySelector(".ready-bowl").contains(event.target)) return;
    if (state.pots[potIndex].status === "full") {
      serveDish(potIndex);
      return;
    }
    if (selectedGuestIndex === null) {
      setStatus("Select a guest first.");
      return;
    }
    assignGuestToPot(potIndex, selectedGuestIndex);
    if (state.pots[potIndex].guestIndex === selectedGuestIndex) {
      guestEls[selectedGuestIndex].classList.remove("selected");
      selectedGuestIndex = null;
    }
  });
  potEl.querySelector(".ready-bowl").addEventListener("click", event => {
    event.stopPropagation();
    if (state.pots[Number(potEl.dataset.pot)].status === "full") serveDish(Number(potEl.dataset.pot));
  });
});

startButton.addEventListener("click", startGame);
document.getElementById("play-again").addEventListener("click", startGame);
document.getElementById("test-storm").addEventListener("click", () => {
  if (state.mode !== "playing") state.mode = "playing";
  manualEvent = true;
  resetEventPhase = null;
  setEvent("storm");
  clearTimeout(manualEventTimeout);
  manualEventTimeout = setTimeout(() => {
    manualEvent = false;
    setEvent("none");
  }, 15000);
});
document.getElementById("test-stock").addEventListener("click", () => {
  if (state.mode !== "playing") state.mode = "playing";
  manualEvent = true;
  resetEventPhase = null;
  setEvent("missing_stock");
  clearTimeout(manualEventTimeout);
  manualEventTimeout = setTimeout(() => {
    manualEvent = false;
    setEvent("none");
  }, 15000);
});
document.getElementById("reset-event").addEventListener("click", () => {
  clearTimeout(manualEventTimeout);
  manualEventTimeout = null;
  manualEvent = true;
  resetEventPhase = automaticEventPhase();
  setEvent("none");
});
document.getElementById("test-add-pot").addEventListener("click", () => {
  extraPotUnlocked = true;
  potEls[2].hidden = false;
  document.getElementById("pots").classList.add("extra-pot-active");
});
document.getElementById("test-remove-pot").addEventListener("click", () => {
  extraPotUnlocked = false;
  potEls[2].hidden = true;
  document.getElementById("pots").classList.remove("extra-pot-active");
});
resetGame();
