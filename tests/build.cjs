const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const mechanism = require("../src/mechanism.json");
const poses = require("../src/poses.json");
// Plain scripts work directly from file URLs without a development server.
const file = path.join(__dirname, "../src/data.js");
const source = [
  "// Generated from mechanism.json and poses.json by node tests/build.cjs",
  "const MCH = " + JSON.stringify(mechanism) + ";",
  "const DATA = " + JSON.stringify(poses) + ";",
  "",
].join("\n");
if (process.argv.includes("--check")) {
  assert.equal(
    fs.readFileSync(file, "utf8"),
    source,
    "Run node tests/build.cjs after changing the data",
  );
} else {
  fs.writeFileSync(file, source);
}
