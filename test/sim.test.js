import test from "node:test";
import assert from "node:assert/strict";
import {
  SIM_CONSTANTS,
  couplingAssessment,
  createBlockPlan,
  createGame,
  estimatedArrivalMph,
  mulberry32,
  releaseNextCar,
  setRetarder,
  setRoute,
  setThrottle,
  startGame,
  tick
} from "../src/sim.js";

test("mulberry32 is deterministic", () => {
  const first = mulberry32(0xc1ac1);
  const second = mulberry32(0xc1ac1);
  assert.deepEqual(
    Array.from({ length: 12 }, () => first()),
    Array.from({ length: 12 }, () => second())
  );
});

test("block plan assigns every destination to one unique track", () => {
  const plan = createBlockPlan(mulberry32(13));
  assert.equal(plan.length, SIM_CONSTANTS.TRACK_COUNT);
  assert.equal(new Set(plan.map((entry) => entry.track)).size, SIM_CONSTANTS.TRACK_COUNT);
  assert.equal(new Set(plan.map((entry) => entry.code)).size, SIM_CONSTANTS.TRACK_COUNT);
});

test("generated cars always refer to the active block plan", () => {
  const state = createGame({ seed: 22 });
  for (const car of state.queue) {
    const block = state.blockPlan.find((entry) => entry.code === car.blockCode);
    assert.ok(block);
    assert.equal(car.targetTrack, block.track);
  }
});

test("route is latched when a car crests", () => {
  const state = createGame({ seed: 7 });
  startGame(state);
  setThrottle(state, 1);
  setRoute(state, 6);
  const car = releaseNextCar(state);
  setRoute(state, 2);
  assert.equal(car.route, 6);
  assert.equal(state.selectedRoute, 2);
});

test("retarder pressure removes more speed inside the retarder", () => {
  const free = createGame({ seed: 31 });
  const braking = createGame({ seed: 31 });
  startGame(free);
  startGame(braking);
  setThrottle(free, 0);
  setThrottle(braking, 0);
  const carFree = releaseNextCar({ ...free, throttle: 1 });
  const carBraking = releaseNextCar({ ...braking, throttle: 1 });
  free.activeCars = [carFree];
  braking.activeCars = [carBraking];
  carFree.position = 170;
  carBraking.position = 170;
  setRetarder(free, 0);
  setRetarder(braking, 4);
  tick(free, 0.5);
  tick(braking, 0.5);
  assert.ok(carBraking.velocity < carFree.velocity);
});

test("coupling quality rewards controlled impacts and punishes hard hits", () => {
  assert.equal(couplingAssessment(1.8, true).key, "exact");
  assert.ok(couplingAssessment(1.8, true).points > 0);
  assert.equal(couplingAssessment(5.2, true).key, "hard");
  assert.ok(couplingAssessment(5.2, true).reputation < 0);
  assert.equal(couplingAssessment(1.8, false).key, "misroute");
});

test("arrival gauge responds to additional retarder pressure", () => {
  const state = createGame({ seed: 82 });
  const car = state.queue[0];
  car.position = 130;
  const track = state.tracks[car.targetTrack - 1];
  assert.ok(estimatedArrivalMph(car, track, state, 3) < estimatedArrivalMph(car, track, state, 0));
});

test("paused games do not advance", () => {
  const state = createGame({ seed: 43 });
  startGame(state);
  state.paused = true;
  tick(state, 10);
  assert.equal(state.elapsed, 0);
});

test("a car locked in the retarder is recovered with a real penalty", () => {
  const state = createGame({ seed: 63 });
  startGame(state);
  setThrottle(state, 0);
  const car = releaseNextCar({ ...state, throttle: 1 });
  state.activeCars = [car];
  car.position = 180;
  car.velocity = 0.05;
  setRetarder(state, 4);
  tick(state, 4.2);
  assert.ok(car.position > SIM_CONSTANTS.RETARDER_END);
  assert.equal(state.incidents, 1);
  assert.ok(state.reputation < 100);
});

test("simulation produces identical shifts for identical inputs", () => {
  const run = () => {
    const state = createGame({ seed: 0x51554545 });
    startGame(state);
    setRoute(state, state.queue[0].targetTrack);
    setRetarder(state, 2);
    for (let index = 0; index < 500; index += 1) tick(state, 0.02);
    return {
      score: state.score,
      reputation: state.reputation,
      cars: state.carsHandled,
      active: state.activeCars.map((car) => [car.id, car.position, car.velocity])
    };
  };
  assert.deepEqual(run(), run());
});
