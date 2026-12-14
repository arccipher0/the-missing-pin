const roll = require("../src/mechanism.json");
const score = require("../src/tune.json");
const assert = require("node:assert/strict");
assert.equal(roll.pins.length, score.length);
let timeError = 0,
  closest = Infinity,
  jewels = 0;
roll.pins.forEach(([phase, lane, velocity, angle], i) => {
  assert(
    lane >= -15 && lane <= 15 && lane === score[i][1] && Number.isInteger(lane),
  );
  assert(velocity === score[i][2] && velocity > 0 && velocity <= 1);
  assert(phase >= 0 && phase < 1);
  const t = (12 * (phase - roll.pins[0][0] + 1)) % 12,
    beat = score[i][0];
  timeError = Math.max(timeError, Math.abs(beat * 0.375 - t));
  if (lane === 0) jewels++;
  const radius = i === 0 ? 13 + 5.45 - 3.0895 : 15.12;
  const depth = Math.abs(radius * Math.sin(angle + phase * 2 * Math.PI));
  assert(Math.abs(depth - 15.03) < 1e-7, "bad release depth " + depth);
  for (let j = 0; j < i; j++) {
    const [other, track] = score[j];
    if (track === lane)
      closest = Math.min(closest, beat - other, other - beat + 32);
  }
});
assert.equal(jewels, 1);
assert(closest >= 1);
assert(timeError < 1e-8);
console.log({
  contacts: score.length,
  jewels,
  shortestRepeatSeconds: 0.375 * closest,
  timeError,
});
