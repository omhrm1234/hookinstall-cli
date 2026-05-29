import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

import { applyPlan, formatReport, planInstall } from "./hooks.ts";

export type CliOptions = {
  sourceDir: string;
  gitDir: string;
  force: boolean;
  only: string[];
};

export function parseArgs(argv: string[]): CliOptions {
  let sourceDir = "hooks";
  let gitDir = ".git";
  let force = false;
  const only: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--force") {
      force = true;
      continue;
    }
    if (arg === "--git-dir") {
      gitDir = argv[index + 1] ?? gitDir;
      index += 1;
      continue;
    }
    if (arg === "--only") {
      const value = argv[index + 1] ?? "";
      index += 1;
      for (const part of value.split(",")) {
        const name = part.trim();
        if (name.length > 0) {
          only.push(name);
        }
      }
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`unknown flag: ${arg}`);
    }
    sourceDir = arg;
  }

  return { sourceDir, gitDir, force, only };
}

export function main(argv: string[]): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }

  const source = resolve(options.sourceDir);
  const gitDir = resolve(options.gitDir);

  if (!existsSync(source) || !statSync(source).isDirectory()) {
    console.error(`hook source directory not found: ${source}`);
    return 2;
  }
  if (!existsSync(gitDir)) {
    console.error(`git directory not found: ${gitDir}`);
    return 2;
  }

  const plan = planInstall({
    sourceDir: source,
    gitDir,
    force: options.force,
    only: options.only,
  });
  const installed = applyPlan(plan, gitDir);
  console.log(formatReport(plan));
  console.log(`${installed} hook(s) installed into ${gitDir}`);
  return 0;
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("cli.ts")) {
  process.exitCode = main(process.argv.slice(2));
}
