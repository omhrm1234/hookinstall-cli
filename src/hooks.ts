import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
} from "node:fs";
import { join } from "node:path";

export const KNOWN_HOOKS: string[] = [
  "applypatch-msg",
  "pre-applypatch",
  "post-applypatch",
  "pre-commit",
  "pre-merge-commit",
  "prepare-commit-msg",
  "commit-msg",
  "post-commit",
  "pre-rebase",
  "post-checkout",
  "post-merge",
  "pre-push",
  "pre-receive",
  "update",
  "post-receive",
  "post-update",
  "push-to-checkout",
  "pre-auto-gc",
  "post-rewrite",
  "sendemail-validate",
  "post-index-change",
];

export type PlanEntry = {
  name: string;
  source: string;
  target: string;
  action: "install" | "skip";
  reason: string;
};

export type PlanOptions = {
  sourceDir: string;
  gitDir: string;
  force: boolean;
  only?: string[];
};

export function hooksDir(gitDir: string): string {
  return join(gitDir, "hooks");
}

export function isKnownHook(name: string): boolean {
  return KNOWN_HOOKS.indexOf(name) !== -1;
}

export function listSourceHooks(sourceDir: string): string[] {
  if (!existsSync(sourceDir)) {
    return [];
  }
  const names: string[] = [];
  for (const entry of readdirSync(sourceDir).sort()) {
    if (entry.startsWith(".")) {
      continue;
    }
    if (statSync(join(sourceDir, entry)).isFile()) {
      names.push(entry);
    }
  }
  return names;
}

export function planInstall(options: PlanOptions): PlanEntry[] {
  const target = hooksDir(options.gitDir);
  const only = options.only ?? [];
  const plan: PlanEntry[] = [];

  for (const name of listSourceHooks(options.sourceDir)) {
    const source = join(options.sourceDir, name);
    const destination = join(target, name);

    if (only.length > 0 && only.indexOf(name) === -1) {
      plan.push({ name, source, target: destination, action: "skip", reason: "not selected" });
      continue;
    }
    if (!isKnownHook(name)) {
      plan.push({ name, source, target: destination, action: "skip", reason: "unknown hook" });
      continue;
    }
    if (existsSync(destination) && !options.force) {
      plan.push({ name, source, target: destination, action: "skip", reason: "already present" });
      continue;
    }
    plan.push({
      name,
      source,
      target: destination,
      action: "install",
      reason: options.force ? "forced" : "new",
    });
  }

  return plan;
}

export function applyPlan(plan: PlanEntry[], gitDir: string): number {
  const target = hooksDir(gitDir);
  let installed = 0;

  for (const entry of plan) {
    if (entry.action !== "install") {
      continue;
    }
    if (!existsSync(target)) {
      mkdirSync(target, { recursive: true });
    }
    copyFileSync(entry.source, entry.target);
    chmodSync(entry.target, 0o755);
    installed += 1;
  }

  return installed;
}

export function formatReport(plan: PlanEntry[]): string {
  if (plan.length === 0) {
    return "no hook scripts found";
  }
  const lines: string[] = [];
  for (const entry of plan) {
    const verb = entry.action === "install" ? "install" : "skip   ";
    lines.push(`${verb} ${entry.name} (${entry.reason})`);
  }
  return lines.join("\n");
}
