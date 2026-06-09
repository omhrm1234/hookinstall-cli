import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { parseArgs } from "../src/cli.ts";
import {
  applyPlan,
  formatReport,
  hooksDir,
  isKnownHook,
  listSourceHooks,
  planInstall,
} from "../src/hooks.ts";

function workspace(): string {
  return mkdtempSync(join(tmpdir(), "hookinstall-"));
}

function seed(dir: string, name: string, body: string): string {
  mkdirSync(dir, { recursive: true });
  const full = join(dir, name);
  writeFileSync(full, body, "utf8");
  return full;
}

test("recognises documented hook names", () => {
  assert.equal(isKnownHook("pre-commit"), true);
  assert.equal(isKnownHook("post-merge"), true);
  assert.equal(isKnownHook("notes.txt"), false);
});

test("lists regular files and ignores dotfiles", () => {
  const root = workspace();
  const source = join(root, "hooks");
  seed(source, "pre-commit", "#!/bin/sh\nexit 0\n");
  seed(source, ".keep", "");
  seed(source, "commit-msg", "#!/bin/sh\nexit 0\n");

  assert.deepEqual(listSourceHooks(source), ["commit-msg", "pre-commit"]);
  assert.deepEqual(listSourceHooks(join(root, "missing")), []);
});

test("plans installs for new hooks", () => {
  const root = workspace();
  const source = join(root, "hooks");
  const gitDir = join(root, "repo", ".git");
  seed(source, "pre-push", "#!/bin/sh\nexit 0\n");

  const plan = planInstall({ sourceDir: source, gitDir, force: false });

  assert.equal(plan.length, 1);
  assert.equal(plan[0].action, "install");
  assert.equal(plan[0].reason, "new");
  assert.equal(plan[0].target, join(hooksDir(gitDir), "pre-push"));
});

test("skips existing hooks unless forced", () => {
  const root = workspace();
  const source = join(root, "hooks");
  const gitDir = join(root, ".git");
  seed(source, "pre-commit", "#!/bin/sh\nexit 0\n");
  seed(hooksDir(gitDir), "pre-commit", "#!/bin/sh\nexit 1\n");

  const quiet = planInstall({ sourceDir: source, gitDir, force: false });
  assert.equal(quiet[0].action, "skip");
  assert.equal(quiet[0].reason, "already present");

  const loud = planInstall({ sourceDir: source, gitDir, force: true });
  assert.equal(loud[0].action, "install");
  assert.equal(loud[0].reason, "forced");
});

test("skips unknown names and unselected hooks", () => {
  const root = workspace();
  const source = join(root, "hooks");
  const gitDir = join(root, ".git");
  seed(source, "README.md", "notes\n");
  seed(source, "pre-commit", "#!/bin/sh\nexit 0\n");
  seed(source, "pre-push", "#!/bin/sh\nexit 0\n");

  const plan = planInstall({
    sourceDir: source,
    gitDir,
    force: false,
    only: ["pre-commit"],
  });
  const reasons = plan.map((entry) => `${entry.name}:${entry.reason}`);

  assert.deepEqual(reasons, [
    "README.md:not selected",
    "pre-commit:new",
    "pre-push:not selected",
  ]);

  const unfiltered = planInstall({ sourceDir: source, gitDir, force: false });
  const unknown = unfiltered.find((entry) => entry.name === "README.md");
  assert.equal(unknown?.reason, "unknown hook");
});

test("applyPlan copies files and sets the executable bit", () => {
  const root = workspace();
  const source = join(root, "hooks");
  const gitDir = join(root, ".git");
  seed(source, "pre-commit", "#!/bin/sh\nexit 0\n");

  const plan = planInstall({ sourceDir: source, gitDir, force: false });
  const installed = applyPlan(plan, gitDir);
  const target = join(hooksDir(gitDir), "pre-commit");

  assert.equal(installed, 1);
  assert.equal(readFileSync(target, "utf8"), "#!/bin/sh\nexit 0\n");
  assert.equal(statSync(target).mode & 0o777, 0o755);
});

test("formatReport prints one line per entry", () => {
  const root = workspace();
  const source = join(root, "hooks");
  const gitDir = join(root, ".git");
  seed(source, "pre-commit", "#!/bin/sh\nexit 0\n");

  const plan = planInstall({ sourceDir: source, gitDir, force: false });
  const report = formatReport(plan);

  assert.match(report, /install pre-commit \(new\)/);
  assert.equal(formatReport([]), "no hook scripts found");
});

test("parseArgs reads flags and the positional source directory", () => {
  const options = parseArgs(["hooks/", "--force", "--only", "pre-commit, commit-msg"]);

  assert.equal(options.sourceDir, "hooks/");
  assert.equal(options.gitDir, ".git");
  assert.equal(options.force, true);
  assert.deepEqual(options.only, ["pre-commit", "commit-msg"]);
});

test("parseArgs rejects unknown flags", () => {
  assert.throws(() => parseArgs(["--nope"]), /unknown flag/);
});
