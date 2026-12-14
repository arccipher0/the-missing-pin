const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const poses = require("../src/poses.json");
const files = new Map();
for (const [key, [reel, index]] of Object.entries(poses)) {
  assert.match(reel, /^(full|gap|lift|fit)\d{3}$/);
  if (!files.has(reel)) files.set(reel, []);
  assert.equal(files.get(reel).length, index);
  files.get(reel).push(key);
}
assert.equal(files.size, 32);
assert.equal(Object.keys(poses).length, 536);
const folder = path.resolve(__dirname, "../reels");
for (const [name, keys] of files) {
  const source = fs
    .readFileSync(path.join(folder, name + ".js"), "utf8")
    .trim();
  const prefix = "window.reel(";
  assert(source.startsWith(prefix) && source.endsWith(");"));
  const [id, cfg, frames, payload] = JSON.parse(
    source.slice(prefix.length, -2),
  );
  assert.equal(id, name);
  assert.equal(frames.length, keys.length);
  assert.equal(cfg[0], 1);
  const bytes = Buffer.from(payload, "base64");
  assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
  let end = 0;
  for (const [start, length] of frames) {
    assert(start >= end && length > 0 && start + length <= bytes.length, name);
    end = start + length;
  }
}
assert(fs.statSync(path.join(folder, "../Opening.jpg")).size > 0);
console.log("Verified 32 reels, 536 indexed poses and the opening still.");
