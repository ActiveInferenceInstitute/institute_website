import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

function pin(filename) {
  const value = readFileSync(new URL("../" + filename, import.meta.url), "utf8").trim();
  if (!/^\d+\.\d+\.\d+$/.test(value)) {
    throw new Error(filename + " must contain an exact version");
  }
  return value;
}

function inspect(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + " runtime inspection failed");
  }
  return result.stdout.trim();
}

try {
  const node = {
    expected: pin(".node-version"),
    actual: process.versions.node,
    executable: process.execPath,
  };
  const python = {
    expected: pin(".python-version"),
    ...JSON.parse(inspect("python3", [
      "-B", "-c",
      "import json, platform, sys; print(json.dumps(dict(actual=platform.python_version(), implementation=sys.implementation.name, executable=sys.executable)))",
    ])),
  };
  const npm = inspect("npm", ["--version"]);
  const matches = node.actual === node.expected && python.actual === python.expected
    && python.implementation === "cpython";
  console.log(JSON.stringify({ node, python, npm, matches }, null, 2));
  if (!matches) {
    console.error("Select the pinned Node and CPython on PATH and re-run ./run.sh runtime.");
    process.exitCode = 1;
  }
} catch (error) {
  console.error("Local runtime check failed. " + error.message);
  process.exitCode = 1;
}
