// Builds the Realmwalker (Susuki) browser demo into realmwalker/web/pkg/.
//   node realmwalker/build-web.js
// One-time setup:
//   rustup target add wasm32-unknown-unknown
//   cargo install wasm-bindgen-cli --version 0.2.130 --locked
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const targetDir = process.env.CARGO_TARGET_DIR || "target";
const packPath = path.join(targetDir, "realmwalker-assets.pack");
const wasmPath = path.join(targetDir, "wasm32-unknown-unknown", "release", "realmwalker.wasm");
const outDir = path.join(here, "web", "pkg");

const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: "inherit" });

fs.mkdirSync(outDir, { recursive: true });
run("cargo", ["run", "--release", "--", "--pack", packPath]);
run("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown"]);
run("wasm-bindgen", ["--target", "web", "--no-typescript", "--out-dir", outDir, wasmPath]);
console.log("built realmwalker/web/pkg/ — serve realmwalker/web/ over HTTP to test (or copy into _site/realmwalker/).");
