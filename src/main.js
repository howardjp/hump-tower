import {
  WEATHER,
  createGame,
  estimatedArrivalMph,
  setRetarder,
  setRoute,
  setThrottle,
  speedMph,
  startGame,
  tick,
  togglePause
} from "./sim.js";
import { TowerAudio } from "./audio.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const audio = new TowerAudio();
let state = createGame({ seed: freshSeed() });
let lastFrame = performance.now();
let lastImpactId = null;
let lastActiveIds = new Set();
let gameOverShown = false;
let previousThrottle = 1;

const dom = Object.fromEntries([
  "annunciator", "score", "streak", "level", "clock", "next-car", "queue-list",
  "track-paths", "switch-lamps", "track-labels", "parked-cars", "moving-cars",
  "weather-overlay", "cars-on-slope", "block-plan", "event-log", "gauge-needle",
  "predicted-speed", "weather", "weather-note", "retarder-controls", "throttle-controls",
  "active-cuts-list",
  "reputation-number", "reputation-fill", "pause-button", "sound-button", "fullscreen-button",
  "shift-seed", "intro-overlay", "start-button", "pause-overlay", "gameover-overlay",
  "gameover-reason", "final-score", "final-cars", "final-streak", "final-perfect",
  "high-score-note", "restart-button"
].map((id) => [id, document.getElementById(id)]));

function freshSeed() {
  const time = Date.now() >>> 0;
  const entropy = globalThis.crypto?.getRandomValues?.(new Uint32Array(1))[0] ?? 0;
  return (time ^ entropy) >>> 0;
}

function trackY(number) {
  return 48 + (number - 1) * 49;
}

function svgElement(name, attributes = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function buildDiagram() {
  dom["track-paths"].replaceChildren();
  dom["switch-lamps"].replaceChildren();
  dom["track-labels"].replaceChildren();
  dom["block-plan"].replaceChildren();

  for (const block of state.blockPlan) {
    const y = trackY(block.track);
    const path = svgElement("path", {
      class: "rail classification-rail",
      d: `M390 217 C455 217 446 ${y} 520 ${y} L875 ${y}`,
      "data-track": block.track,
      tabindex: "0",
      role: "button",
      "aria-label": `Line route to track ${block.track}, ${block.city}`
    });
    path.addEventListener("click", () => chooseRoute(block.track));
    path.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") chooseRoute(block.track);
    });
    dom["track-paths"].append(path);

    const lamp = svgElement("circle", {
      class: "switch-lamp",
      cx: 484,
      cy: y,
      r: 4.8,
      "data-track": block.track
    });
    dom["switch-lamps"].append(lamp);

    const label = svgElement("g", { class: "track-label", "data-track": block.track });
    const number = svgElement("text", { class: "track-number", x: 886, y: y + 4 });
    number.textContent = String(block.track);
    const code = svgElement("text", { class: "block-code", x: 866, y: y - 9, "text-anchor": "end" });
    code.textContent = `${block.code} · ${block.city}`;
    code.style.fill = block.color;
    label.append(code, number);
    dom["track-labels"].append(label);

    const button = document.createElement("button");
    button.className = "block-button";
    button.dataset.track = block.track;
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", "false");
    button.setAttribute("aria-label", `Track ${block.track}, ${block.code}, ${block.city}`);
    button.innerHTML = `<span class="route-lamp">${block.track}</span><b style="color:${block.color}">${block.code}</b><span>${block.city}</span>`;
    button.addEventListener("click", () => chooseRoute(block.track));
    dom["block-plan"].append(button);
  }
  renderWeatherOverlay();
}

function renderWeatherOverlay() {
  dom["weather-overlay"].replaceChildren();
  if (state.weatherKey === "rain") {
    const group = svgElement("g", { class: "weather-rain" });
    for (let index = 0; index < 28; index += 1) {
      const x = 20 + ((index * 83) % 880);
      const y = 20 + ((index * 47) % 390);
      group.append(svgElement("line", { x1: x, y1: y, x2: x - 8, y2: y + 19 }));
    }
    dom["weather-overlay"].append(group);
  } else if (state.weatherKey === "frost") {
    dom["weather-overlay"].append(svgElement("rect", { class: "weather-frost", width: 920, height: 440 }));
  } else if (state.weatherKey === "wind") {
    const group = svgElement("g", { class: "weather-wind" });
    for (const y of [81, 185, 307]) group.append(svgElement("path", { d: `M420 ${y} C540 ${y - 26} 630 ${y + 25} 810 ${y}` }));
    dom["weather-overlay"].append(group);
  }
}

function chooseRoute(track) {
  if (state.phase !== "running" || state.paused) return;
  setRoute(state, track);
  audio.relay();
  renderControls();
}

function chooseRetarder(notch) {
  if (state.phase !== "running" || state.paused) return;
  setRetarder(state, notch);
  audio.lever();
  renderControls();
}

function chooseThrottle(notch) {
  if (state.phase !== "running" || state.paused) return;
  if (notch > 0) previousThrottle = notch;
  setThrottle(state, notch);
  audio.lever();
  renderControls();
}

function nextCardMarkup(car) {
  if (!car) return `<div class="empty">NO CUT AT CREST</div>`;
  const flag = car.hazardous ? "⚠ PLACARDED LOAD — NO HARD COUPLING" : car.flag ? `⚠ ${car.rollingLabel}` : "";
  return `
    <div class="card-mark"><strong>${car.mark} ${car.number}</strong>${car.hazardous ? "<span>HAZMAT</span>" : ""}</div>
    <div class="card-destination">BLOCK FOR <strong>${car.blockCode} / ${car.destination}</strong></div>
    <div class="card-specs">
      <div><span>EQUIPMENT</span>${car.type}</div>
      <div><span>GROSS TONS</span>${car.mass}</div>
      <div><span>ROLLING</span>${car.rollingLabel}</div>
      <div><span>LENGTH</span>${car.length} FT</div>
    </div>
    <div class="card-flag">${flag}</div>`;
}

function renderManifest() {
  const next = state.queue[0];
  dom["next-car"].classList.toggle("empty", !next);
  dom["next-car"].innerHTML = nextCardMarkup(next);
  dom["queue-list"].replaceChildren();
  for (const [index, car] of state.queue.slice(1, 6).entries()) {
    const item = document.createElement("li");
    item.innerHTML = `<b>${index + 2}</b><span>${car.mark} ${car.number} · ${car.type}</span><small>${car.blockCode}</small>`;
    dom["queue-list"].append(item);
  }
}

function carScreenPosition(car) {
  if (car.position <= 110) {
    const ratio = car.position / 110;
    return { x: 45 + ratio * 132, y: 217 - Math.sin(ratio * Math.PI) * 40, angle: -10 + ratio * 18 };
  }
  if (car.position <= 510) {
    const ratio = (car.position - 110) / 400;
    return { x: 177 + ratio * 223, y: 181 + ratio * 36, angle: 7 * (1 - ratio) };
  }
  const ratio = Math.min(1.05, (car.position - 510) / 500);
  const y = trackY(car.route);
  return { x: 400 + ratio * 405, y: 217 + (y - 217) * Math.min(1, ratio * 5), angle: 0 };
}

function renderMovingCars() {
  dom["moving-cars"].replaceChildren();
  for (const car of state.activeCars) {
    const point = carScreenPosition(car);
    const group = svgElement("g", {
      class: "moving-car",
      transform: `translate(${point.x} ${point.y}) rotate(${point.angle})`
    });
    const width = Math.max(25, Math.min(42, car.length * 0.53));
    const body = svgElement("rect", {
      class: "car-body",
      x: -width / 2,
      y: -8,
      width,
      height: 15,
      rx: car.type === "TANK" ? 7 : 1,
      fill: car.color
    });
    const shine = svgElement("rect", { x: -width / 2, y: -8, width, height: 15, rx: 1, fill: "url(#carShine)" });
    const leftWheel = svgElement("circle", { class: "wheel", cx: -width * 0.3, cy: 8, r: 2.5 });
    const rightWheel = svgElement("circle", { class: "wheel", cx: width * 0.3, cy: 8, r: 2.5 });
    const label = svgElement("text", { x: 0, y: 1.8 });
    label.textContent = `${car.mark} ${car.number.slice(-3)}`;
    const tab = svgElement("circle", { class: "route-tab", cx: width / 2 - 1, cy: -9, r: 6.5 });
    const tabText = svgElement("text", { class: "route-text", x: width / 2 - 1, y: -6.6 });
    tabText.textContent = car.route;
    group.append(body, shine, leftWheel, rightWheel, label, tab, tabText);
    dom["moving-cars"].append(group);
  }
}

function renderParkedCars() {
  dom["parked-cars"].replaceChildren();
  for (const track of state.tracks) {
    const y = trackY(track.number);
    for (const [index, car] of track.cars.entries()) {
      const group = svgElement("g", { class: `parked-car${car.correct ? "" : " wrong"}` });
      const x = 815 - index * 48;
      group.append(svgElement("rect", { x, y: y - 7, width: 39, height: 14, rx: 1, fill: car.color }));
      group.append(svgElement("circle", { cx: x + 8, cy: y + 8, r: 2, fill: "#090c0a" }));
      group.append(svgElement("circle", { cx: x + 31, cy: y + 8, r: 2, fill: "#090c0a" }));
      dom["parked-cars"].append(group);
    }
  }
}

export function isTrackCircuitOccupied(cars, minimum, maximum) {
  return cars.some((car) => car.position >= minimum && car.position < maximum);
}

function renderTrackCircuits() {
  document.querySelectorAll(".track-circuit-lamp").forEach((lamp) => {
    const occupied = isTrackCircuitOccupied(
      state.activeCars,
      Number(lamp.dataset.min),
      Number(lamp.dataset.max)
    );
    lamp.classList.toggle("occupied", occupied);
    lamp.setAttribute("aria-label", `${lamp.dataset.section}: ${occupied ? "occupied" : "clear"}`);
  });
}

function renderControls() {
  document.querySelectorAll(".block-button").forEach((button) => {
    const active = Number(button.dataset.track) === state.selectedRoute;
    button.classList.toggle("active", active);
    button.setAttribute("aria-checked", String(active));
  });
  document.querySelectorAll(".classification-rail").forEach((path) => {
    const track = state.tracks[Number(path.dataset.track) - 1];
    path.classList.toggle("route-selected", track.number === state.selectedRoute);
    path.classList.toggle("track-dispatch", track.dispatchTimer !== null);
  });
  document.querySelectorAll(".switch-lamp").forEach((lamp) => {
    lamp.classList.toggle("selected", Number(lamp.dataset.track) === state.selectedRoute);
  });
  document.querySelectorAll(".track-label").forEach((label) => {
    label.classList.toggle("selected", Number(label.dataset.track) === state.selectedRoute);
  });
  dom["retarder-controls"].querySelectorAll("button").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.retarder) === state.retarder);
  });
  dom["throttle-controls"].querySelectorAll("button").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.throttle) === state.throttle);
  });
}

function renderGauge() {
  const candidate = [...state.activeCars]
    .filter((car) => car.position < 610)
    .sort((first, second) => second.position - first.position)[0];
  let predicted = null;
  if (candidate) {
    predicted = estimatedArrivalMph(candidate, state.tracks[candidate.route - 1], state);
  }
  dom["predicted-speed"].textContent = predicted === null ? "—" : predicted.toFixed(1);
  const angle = predicted === null ? -62 : -62 + Math.min(6, predicted) / 6 * 124;
  dom["gauge-needle"].style.transform = `rotate(${angle}deg)`;
}

function renderEvents() {
  dom["event-log"].replaceChildren();
  for (const event of state.events) {
    const item = document.createElement("li");
    item.className = event.type.toLowerCase();
    item.innerHTML = `<b>${event.type}</b><span>${event.text}</span>`;
    dom["event-log"].append(item);
  }
}

function renderActiveCuts() {
  dom["active-cuts-list"].replaceChildren();
  const cars = [...state.activeCars].sort((first, second) => second.position - first.position).slice(0, 3);
  if (cars.length === 0) {
    const empty = document.createElement("li");
    empty.className = "slope-clear";
    empty.textContent = "SLOPE CLEAR";
    dom["active-cuts-list"].append(empty);
    return;
  }
  for (const car of cars) {
    const stage = car.position < 125 ? "CREST" : car.position <= 300 ? "JAW" : car.position <= 510 ? "LADDER" : "BOWL";
    const item = document.createElement("li");
    item.innerHTML = `<b>${car.mark} ${car.number}</b><span>T${car.route}</span><span class="${stage.toLowerCase()}">${stage}</span><span>${speedMph(car.velocity).toFixed(1)}</span>`;
    dom["active-cuts-list"].append(item);
  }
}

function renderStatus() {
  dom.annunciator.className = `annunciator ${state.announcementTone}`;
  dom.annunciator.querySelector("span").textContent = state.announcement;
  dom.score.textContent = String(state.score).padStart(6, "0");
  dom.streak.textContent = String(state.streak).padStart(2, "0");
  dom.level.textContent = String(state.level).padStart(2, "0");
  const minutes = Math.floor(state.elapsed / 60);
  const seconds = Math.floor(state.elapsed % 60);
  dom.clock.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  dom["cars-on-slope"].textContent = `${state.activeCars.length} ${state.activeCars.length === 1 ? "CAR" : "CARS"} ROLLING`;
  dom["reputation-number"].textContent = Math.round(state.reputation);
  dom["reputation-fill"].style.width = `${state.reputation}%`;
  const repColor = state.reputation < 30 ? "var(--red)" : state.reputation < 58 ? "var(--amber)" : "var(--green)";
  dom["reputation-fill"].style.background = repColor;
  dom["reputation-fill"].style.boxShadow = `0 0 5px ${repColor}`;
  dom["reputation-number"].style.color = repColor;

  const weather = WEATHER[state.weatherKey];
  dom.weather.textContent = weather.label;
  dom.weather.style.color = weather.lamp;
  dom["weather-note"].textContent = {
    dry: "NORMAL ADHESION",
    rain: "BRAKE EARLY — LOW BITE",
    frost: "VERY LOW RETARDER FORCE",
    wind: "EXTRA ROLLING RESISTANCE"
  }[state.weatherKey];
}

function render() {
  renderStatus();
  renderManifest();
  renderMovingCars();
  renderParkedCars();
  renderTrackCircuits();
  renderControls();
  renderGauge();
  renderEvents();
  renderActiveCuts();
}

function watchSimulationEvents() {
  if (state.lastImpact && state.lastImpact.carId !== lastImpactId) {
    lastImpactId = state.lastImpact.carId;
    audio.couple(state.lastImpact);
  }
  const currentIds = new Set(state.activeCars.map((car) => car.id));
  for (const id of currentIds) if (!lastActiveIds.has(id)) audio.crest();
  lastActiveIds = currentIds;
}

function showGameOver() {
  if (gameOverShown) return;
  gameOverShown = true;
  const previous = Number(
    localStorage.getItem("yardmasterHighScore")
      ?? localStorage.getItem("queenCityYardHighScore")
      ?? 0
  );
  const record = Math.max(previous, state.score);
  localStorage.setItem("yardmasterHighScore", String(record));
  dom["gameover-reason"].textContent = state.gameOverReason;
  dom["final-score"].textContent = state.score.toLocaleString();
  dom["final-cars"].textContent = state.carsHandled;
  dom["final-streak"].textContent = state.bestStreak;
  dom["final-perfect"].textContent = state.exactCouplings;
  dom["high-score-note"].textContent = state.score >= record
    ? `New tower record · ${record.toLocaleString()} points`
    : `Tower record · ${record.toLocaleString()} points`;
  dom["gameover-overlay"].classList.add("active");
  dom["gameover-overlay"].setAttribute("aria-hidden", "false");
  audio.alarm();
}

function frame(now) {
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.phase === "running") tick(state, dt);
  watchSimulationEvents();
  render();
  if (state.phase === "gameover") showGameOver();
  requestAnimationFrame(frame);
}

function beginShift() {
  audio.unlock();
  startGame(state);
  dom["intro-overlay"].classList.remove("active");
  dom["intro-overlay"].setAttribute("aria-hidden", "true");
  lastFrame = performance.now();
  render();
}

function restartShift() {
  state = createGame({ seed: freshSeed() });
  lastImpactId = null;
  lastActiveIds = new Set();
  gameOverShown = false;
  previousThrottle = 1;
  dom["gameover-overlay"].classList.remove("active");
  dom["gameover-overlay"].setAttribute("aria-hidden", "true");
  buildDiagram();
  dom["shift-seed"].textContent = `SHIFT ${state.seed.toString(16).toUpperCase().padStart(8, "0")}`;
  startGame(state);
  lastFrame = performance.now();
  render();
}

function toggleGamePause() {
  togglePause(state);
  dom["pause-overlay"].classList.toggle("active", state.paused);
  dom["pause-overlay"].setAttribute("aria-hidden", String(!state.paused));
  dom["pause-button"].innerHTML = state.paused ? "<kbd>P</kbd> RESUME" : "<kbd>P</kbd> PAUSE";
  audio.lever();
}

function toggleFullscreen() {
  if (globalThis.nw?.Window) {
    globalThis.nw.Window.get().toggleFullscreen();
  } else if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.();
  } else {
    document.exitFullscreen?.();
  }
}

dom["retarder-controls"].addEventListener("click", (event) => {
  const button = event.target.closest("button[data-retarder]");
  if (button) chooseRetarder(Number(button.dataset.retarder));
});
dom["throttle-controls"].addEventListener("click", (event) => {
  const button = event.target.closest("button[data-throttle]");
  if (button) chooseThrottle(Number(button.dataset.throttle));
});
dom["start-button"].addEventListener("click", beginShift);
dom["restart-button"].addEventListener("click", restartShift);
dom["pause-button"].addEventListener("click", toggleGamePause);
dom["sound-button"].addEventListener("click", () => {
  const enabled = audio.toggle();
  dom["sound-button"].classList.toggle("off", !enabled);
  dom["sound-button"].setAttribute("aria-pressed", String(enabled));
});
dom["fullscreen-button"].addEventListener("click", toggleFullscreen);

document.addEventListener("keydown", (event) => {
  if (event.repeat && ["KeyP", "KeyM", "Space"].includes(event.code)) return;
  if (/^Digit[1-8]$/.test(event.code)) {
    chooseRoute(Number(event.code.at(-1)));
    event.preventDefault();
  } else if (event.code === "KeyA") {
    chooseRetarder(state.retarder - 1);
  } else if (event.code === "KeyD") {
    chooseRetarder(state.retarder + 1);
  } else if (event.code === "KeyW") {
    chooseThrottle(state.throttle + 1);
  } else if (event.code === "KeyS") {
    chooseThrottle(state.throttle - 1);
  } else if (event.code === "Space") {
    if (state.throttle === 0) chooseThrottle(previousThrottle);
    else chooseThrottle(0);
    event.preventDefault();
  } else if (event.code === "KeyP" && state.phase === "running") {
    toggleGamePause();
  } else if (event.code === "KeyM") {
    dom["sound-button"].click();
  } else if (event.code === "F11") {
    toggleFullscreen();
    event.preventDefault();
  } else if ((event.code === "Enter" || event.code === "Space") && dom["intro-overlay"].classList.contains("active")) {
    beginShift();
  }
});

window.addEventListener("blur", () => {
  if (state.phase === "running" && !state.paused) toggleGamePause();
});

buildDiagram();
dom["shift-seed"].textContent = `SHIFT ${state.seed.toString(16).toUpperCase().padStart(8, "0")}`;
render();
requestAnimationFrame(frame);
