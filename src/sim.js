const TRACK_COUNT = 8;
const TRACK_CAPACITY = 7;
const RETARDER_START = 125;
const RETARDER_END = 300;
const LADDER_END = 510;

export const WEATHER = Object.freeze({
  dry: { label: "DRY RAIL", friction: 1, retarder: 1, lamp: "#9fe870" },
  rain: { label: "WET RAIL", friction: 0.82, retarder: 0.88, lamp: "#61d8ff" },
  frost: { label: "FROST", friction: 0.68, retarder: 0.76, lamp: "#d7f2ff" },
  wind: { label: "WEST WIND", friction: 1.12, retarder: 1.04, lamp: "#ffd36a" }
});

export const CAR_TYPES = Object.freeze([
  { name: "BOX", mass: 88, color: "#d08b52", length: 52 },
  { name: "HOPPER", mass: 112, color: "#776f68", length: 47 },
  { name: "TANK", mass: 101, color: "#c8c0aa", length: 54 },
  { name: "GONDOLA", mass: 74, color: "#70856f", length: 50 },
  { name: "REEFER", mass: 92, color: "#d6c986", length: 55 },
  { name: "FLAT", mass: 48, color: "#806c59", length: 62 },
  { name: "AUTORACK", mass: 79, color: "#bba160", length: 88 }
]);

const BLOCKS = Object.freeze([
  { code: "DAY", city: "DAYTON", color: "#ffcc5c" },
  { code: "COL", city: "COLUMBUS", color: "#6ed3ff" },
  { code: "IND", city: "INDIANAPOLIS", color: "#fb7c83" },
  { code: "LOU", city: "LOUISVILLE", color: "#bfa0ff" },
  { code: "LEX", city: "LEXINGTON", color: "#72e2a4" },
  { code: "CHI", city: "CHICAGO", color: "#ff9e64" },
  { code: "STL", city: "ST. LOUIS", color: "#ff79c6" },
  { code: "TOL", city: "TOLEDO", color: "#8be9fd" }
]);

const REPORTING_MARKS = Object.freeze([
  "B&O", "C&O", "NYC", "PRR", "L&N", "SOU", "ICG", "CR", "Chessie", "QCYX"
]);

export function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(values, rng) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(rng() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function createBlockPlan(rng) {
  return shuffle(BLOCKS, rng).map((block, index) => ({ ...block, track: index + 1 }));
}

function makeTrack(index, plan) {
  return {
    number: index + 1,
    block: plan[index],
    cars: [],
    dispatchTimer: null,
    departures: 0,
    flash: 0
  };
}

function chooseWeighted(rng, values) {
  return values[Math.floor(rng() * values.length)];
}

export function generateCar(state) {
  const block = chooseWeighted(state.rng, state.blockPlan);
  const base = chooseWeighted(state.rng, CAR_TYPES);
  const loadJitter = Math.round((state.rng() - 0.5) * 26);
  const conditionRoll = state.rng();
  const rolling = conditionRoll < 0.08
    ? { label: "FREE ROLLER", factor: 1.22, flag: "FREE" }
    : conditionRoll > 0.93
      ? { label: "STIFF JOURNAL", factor: 0.76, flag: "STIFF" }
      : { label: "NORMAL", factor: 0.92 + state.rng() * 0.16, flag: "" };
  const mark = chooseWeighted(state.rng, REPORTING_MARKS);
  const number = String(10000 + Math.floor(state.rng() * 89999));
  const hazardous = base.name === "TANK" && state.rng() < 0.22;

  const car = {
    id: state.nextCarId,
    mark,
    number,
    type: base.name,
    color: base.color,
    length: base.length,
    mass: Math.max(28, base.mass + loadJitter),
    blockCode: block.code,
    destination: block.city,
    targetTrack: block.track,
    rollFactor: rolling.factor,
    rollingLabel: rolling.label,
    flag: hazardous ? "PLACARD" : rolling.flag,
    hazardous,
    position: 0,
    velocity: 2.15 + state.rng() * 0.35,
    route: null,
    status: "queue",
    stalledFor: 0,
    lockupRecovery: 0,
    retarderExposure: 0
  };
  state.nextCarId += 1;
  return car;
}

function fillQueue(state, minimum = 9) {
  while (state.queue.length < minimum) state.queue.push(generateCar(state));
}

function initialWeather(rng) {
  const options = ["dry", "dry", "dry", "rain", "wind", "frost"];
  return options[Math.floor(rng() * options.length)];
}

export function createGame({ seed = Date.now() >>> 0 } = {}) {
  const rng = mulberry32(seed);
  const blockPlan = createBlockPlan(rng);
  const state = {
    seed: seed >>> 0,
    rng,
    phase: "briefing",
    paused: false,
    elapsed: 0,
    level: 1,
    score: 0,
    reputation: 100,
    streak: 0,
    bestStreak: 0,
    carsHandled: 0,
    correctCars: 0,
    incidents: 0,
    exactCouplings: 0,
    selectedRoute: 1,
    retarder: 1,
    throttle: 1,
    releaseTimer: 2.4,
    nextCarId: 1,
    weatherKey: initialWeather(rng),
    weatherTimer: 42 + rng() * 35,
    blockPlan,
    tracks: blockPlan.map((_, index) => makeTrack(index, blockPlan)),
    queue: [],
    activeCars: [],
    events: [],
    lastImpact: null,
    announcement: "TOWER READY — REVIEW BLOCK PLAN",
    announcementTone: "ready",
    gameOverReason: ""
  };
  fillQueue(state);
  return state;
}

export function startGame(state) {
  state.phase = "running";
  state.paused = false;
  state.announcement = "HUMP SIGNAL CLEAR — BRING THEM OVER";
  state.announcementTone = "good";
  addEvent(state, "SHIFT", `Seed ${state.seed.toString(16).toUpperCase().padStart(8, "0")}`);
  return state;
}

export function setRoute(state, trackNumber) {
  if (!Number.isInteger(trackNumber) || trackNumber < 1 || trackNumber > TRACK_COUNT) return state;
  state.selectedRoute = trackNumber;
  return state;
}

export function setRetarder(state, notch) {
  state.retarder = Math.max(0, Math.min(4, Math.round(notch)));
  return state;
}

export function setThrottle(state, notch) {
  state.throttle = Math.max(0, Math.min(3, Math.round(notch)));
  if (state.throttle > 0 && !Number.isFinite(state.releaseTimer)) state.releaseTimer = 0.5;
  return state;
}

export function togglePause(state) {
  if (state.phase === "running") state.paused = !state.paused;
  return state;
}

export function targetDistance(track) {
  return 1010 - track.cars.length * 61;
}

export function speedMph(velocityFeetPerSecond) {
  return velocityFeetPerSecond * 0.681818;
}

export function couplingAssessment(mph, correctRoute = true) {
  if (!correctRoute) {
    return { key: "misroute", label: "MISROUTE", points: -250, reputation: -18, incident: true };
  }
  if (mph < 0.55) {
    return { key: "stall", label: "SHORT CAR", points: -80, reputation: -6, incident: true };
  }
  if (mph <= 1.25) {
    return { key: "soft", label: "SOFT COUPLE", points: 130, reputation: 2, incident: false };
  }
  if (mph <= 2.35) {
    return { key: "exact", label: "PERFECT COUPLE", points: 200, reputation: 3, incident: false };
  }
  if (mph <= 3.5) {
    return { key: "good", label: "GOOD COUPLE", points: 105, reputation: 1, incident: false };
  }
  if (mph <= 5) {
    return { key: "rough", label: "ROUGH COUPLE", points: 25, reputation: -5, incident: false };
  }
  return { key: "hard", label: "HARD COUPLE", points: -150, reputation: -14, incident: true };
}

export function estimatedArrivalMph(car, track, state, assumedNotch = state.retarder) {
  const destination = targetDistance(track);
  let position = car.position;
  let velocity = car.velocity;
  const massResistance = Math.max(0.7, car.mass / 90);
  const weather = WEATHER[state.weatherKey];
  const step = 0.05;
  let guard = 0;
  while (position < destination && guard < 3000) {
    let acceleration = position < LADDER_END ? 0.5 * car.rollFactor : 0;
    acceleration -= 0.04 * weather.friction / car.rollFactor;
    if (position >= RETARDER_START && position <= RETARDER_END) {
      acceleration -= assumedNotch * 0.42 * weather.retarder / massResistance;
    }
    velocity = Math.max(0, velocity + acceleration * step);
    if (velocity < 0.02) return 0;
    position += velocity * step * 19;
    guard += 1;
  }
  return speedMph(velocity);
}

export function releaseNextCar(state) {
  if (state.phase !== "running" || state.throttle === 0 || state.queue.length === 0) return null;
  const car = state.queue.shift();
  car.route = state.selectedRoute;
  car.status = "descending";
  car.position = 0;
  state.activeCars.push(car);
  fillQueue(state);
  addEvent(state, "CREST", `${car.mark} ${car.number} → T${car.route}`);
  return car;
}

function releaseInterval(state) {
  const base = [Infinity, 5.4, 3.85, 2.72][state.throttle];
  return Math.max(1.95, base - (state.level - 1) * 0.08);
}

function addEvent(state, type, text) {
  state.events.unshift({ id: `${state.elapsed}-${state.events.length}`, type, text, time: state.elapsed });
  state.events.length = Math.min(7, state.events.length);
}

function applyResult(state, car, assessment, mph, track) {
  const streakMultiplier = 1 + Math.min(1.5, state.streak * 0.08);
  const points = assessment.points > 0 ? Math.round(assessment.points * streakMultiplier) : assessment.points;
  state.score = Math.max(0, state.score + points);
  state.reputation = Math.max(0, Math.min(100, state.reputation + assessment.reputation));
  state.carsHandled += 1;
  state.lastImpact = { carId: car.id, mph, assessment, points, track: track.number };
  state.announcement = `${assessment.label} — ${mph.toFixed(1)} MPH`;
  state.announcementTone = assessment.incident ? "bad" : assessment.key === "rough" ? "warn" : "good";

  if (assessment.incident) {
    state.incidents += 1;
    state.streak = 0;
  } else if (assessment.key === "rough") {
    state.streak = 0;
  } else {
    state.correctCars += 1;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    if (assessment.key === "exact") state.exactCouplings += 1;
  }

  addEvent(state, assessment.incident ? "ALARM" : "COUPLE", `${car.mark} ${car.number}: ${assessment.label}`);
}

function coupleCar(state, car, track, forcedStall = false) {
  const mph = forcedStall ? 0 : speedMph(car.velocity);
  const correct = car.route === car.targetTrack;
  let assessment = forcedStall
    ? couplingAssessment(0, correct)
    : couplingAssessment(mph, correct);

  if (car.hazardous && correct && mph > 3.5) {
    assessment = {
      key: "placard",
      label: "PLACARDED LOAD HIT",
      points: -300,
      reputation: -24,
      incident: true
    };
  }

  applyResult(state, car, assessment, mph, track);
  track.flash = 0.8;
  track.cars.push({
    id: car.id,
    mark: car.mark,
    number: car.number,
    blockCode: car.blockCode,
    correct,
    color: car.color,
    type: car.type
  });

  if (track.cars.length >= TRACK_CAPACITY && track.dispatchTimer === null) {
    track.dispatchTimer = 5.5;
    addEvent(state, "YARD", `Track ${track.number} block called outbound`);
  }
}

function updateCar(state, car, dt) {
  const weather = WEATHER[state.weatherKey];
  const track = state.tracks[car.route - 1];
  const target = targetDistance(track);
  const massFactor = Math.max(0.62, car.mass / 92);
  const onSlope = car.position < LADDER_END;
  const inRetarder = car.position >= RETARDER_START && car.position <= RETARDER_END;

  car.lockupRecovery = Math.max(0, car.lockupRecovery - dt);
  let acceleration = onSlope ? 0.5 * car.rollFactor : 0;
  acceleration -= 0.04 * weather.friction / car.rollFactor;
  if (inRetarder && car.lockupRecovery <= 0) {
    const braking = state.retarder * 0.42 * weather.retarder / massFactor;
    acceleration -= braking;
    car.retarderExposure += dt * state.retarder;
  }

  car.velocity = Math.max(0, car.velocity + acceleration * dt);
  car.position += car.velocity * dt * 19;

  if (car.velocity < 0.12 && car.position > RETARDER_START && car.position < target) {
    car.stalledFor += dt;
    if (car.position <= RETARDER_END && car.stalledFor >= 4) {
      state.score = Math.max(0, state.score - 100);
      state.reputation = Math.max(0, state.reputation - 8);
      state.incidents += 1;
      state.streak = 0;
      state.announcement = "RETARDER LOCKUP — TRIM CREW SHOVE";
      state.announcementTone = "bad";
      addEvent(state, "ALARM", `${car.mark} ${car.number}: retarder lockup`);
      car.position = RETARDER_END + 4;
      car.velocity = 1.25;
      car.lockupRecovery = 3.5;
      car.stalledFor = 0;
    } else if (car.position > RETARDER_END && car.stalledFor >= 2.4) {
      coupleCar(state, car, track, true);
      car.status = "complete";
    }
  } else if (car.velocity > 0.35) {
    car.stalledFor = 0;
  }

  if (car.position >= target && car.status !== "complete") {
    coupleCar(state, car, track, false);
    car.status = "complete";
  }
}

function updateTracks(state, dt) {
  for (const track of state.tracks) {
    track.flash = Math.max(0, track.flash - dt);
    if (track.dispatchTimer === null) continue;
    track.dispatchTimer -= dt;
    if (track.dispatchTimer <= 0) {
      const pure = track.cars.every((car) => car.correct);
      const count = track.cars.length;
      const bonus = pure ? count * 75 : 0;
      state.score += bonus;
      state.reputation = Math.min(100, state.reputation + (pure ? 3 : -4));
      track.cars = [];
      track.dispatchTimer = null;
      track.departures += 1;
      state.announcement = pure ? `BLOCK AWAY — T${track.number} +${bonus}` : `DIRTY BLOCK — T${track.number}`;
      state.announcementTone = pure ? "good" : "warn";
      addEvent(state, "DEPART", `Track ${track.number}: ${count} cars outbound`);
    }
  }
}

function changeWeather(state) {
  const keys = Object.keys(WEATHER).filter((key) => key !== state.weatherKey);
  state.weatherKey = keys[Math.floor(state.rng() * keys.length)];
  state.weatherTimer = 48 + state.rng() * 42;
  state.announcement = `CONDITION CHANGE — ${WEATHER[state.weatherKey].label}`;
  state.announcementTone = "warn";
  addEvent(state, "WEATHER", WEATHER[state.weatherKey].label);
}

export function tick(state, dt) {
  if (state.phase !== "running" || state.paused || dt <= 0) return state;
  const step = Math.min(dt, 0.1);
  let remaining = dt;
  while (remaining > 0) {
    const slice = Math.min(step, remaining);
    state.elapsed += slice;
    state.level = Math.min(12, 1 + Math.floor(state.elapsed / 55));
    state.weatherTimer -= slice;
    if (state.weatherTimer <= 0) changeWeather(state);

    if (state.throttle > 0) {
      state.releaseTimer -= slice;
      if (state.releaseTimer <= 0) {
        releaseNextCar(state);
        state.releaseTimer += releaseInterval(state);
      }
    }

    for (const car of state.activeCars) updateCar(state, car, slice);
    state.activeCars = state.activeCars.filter((car) => car.status !== "complete");
    updateTracks(state, slice);

    if (state.reputation <= 0) {
      state.phase = "gameover";
      state.throttle = 0;
      state.gameOverReason = "YARDMASTER RELIEVED THE TOWER";
      state.announcement = state.gameOverReason;
      state.announcementTone = "bad";
      break;
    }
    remaining -= slice;
  }
  return state;
}

export const SIM_CONSTANTS = Object.freeze({
  TRACK_COUNT,
  TRACK_CAPACITY,
  RETARDER_START,
  RETARDER_END,
  LADDER_END
});
