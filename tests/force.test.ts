import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { hooksDir, planInstall } from "../src/hooks.ts";

function workspace(): string {
  return mkdtempSync(join(tmpdir(), "hookinstall-force-"));
}

function seed(dir: string, name: string, body: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), body, "utf8");
}

test("force reinstalls a hook that is already present", () => {
  const root = workspace();
  const source = join(root, "hooks");
  const gitDir = join(root, ".git");
  seed(source, "pre-commit", "#!/bin/sh\nexit 0\n");
  seed(hooksDir(gitDir), "pre-commit", "#!/bin/sh\nexit 1\n");

  const plan = planInstall({ sourceDir: source, gitDir, force: true });

  assert.equal(plan.length, 1);
  assert.equal(plan[0].action, "install");
  assert.equal(plan[0].reason, "forced");
});
