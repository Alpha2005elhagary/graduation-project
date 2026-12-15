import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  findChange,
  listEnvFiles,
  listRemotes,
  listRepositoryRoot,
  readCommitDiff,
  readDisk,
  readMachine,
  runCommand,
} from "changelint";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

const change = findChange();
const rootManifest = read("package.json");
const scripts = JSON.parse(rootManifest).scripts;

// The line of a package.json script, so a cited command points at the file that holds it.
const lineOf = (content: string, name: string) =>
  content.slice(0, content.indexOf(`"${name}":`)).split("\n").length;

// The pre-push hook that stops a direct push to main, if the repository has one.
const hookPath = execFileSync("git", ["rev-parse", "--git-path", "hooks/pre-push"], {
  encoding: "utf8",
}).trim();
let prePushHook: string | null = null;
try {
  prePushHook = readFileSync(hookPath, "utf8");
} catch {
  prePushHook = null;
}

// web/ is the project's JavaScript module: the React app, its typecheck and its tests.
const modulePath = "web";

export default {
  state: {
    rootEntries: listRepositoryRoot(),
    remotes: listRemotes(),
    envFiles: listEnvFiles(),
    packageManager: "npm",
    mainProtection: { prePushHook, branchProtection: null },
    machine: readMachine(),
    disk: readDisk(root),
    lintCommand: "npm run lint",
    typecheckCommand: "npm run typecheck",
    testCommand: "npm run test",
    buildCommand: "npm run build",
    commandScripts: scripts,
    commandSourceFiles: [
      { path: "package.json", content: rootManifest },
      { path: "web/package.json", content: read("web/package.json") },
    ],
    modules: [modulePath],
    moduleDependencies: [{ path: modulePath, dependsOn: [] }],
    commands: [
      { kind: "lint", command: scripts.lint, file: "package.json", line: lineOf(rootManifest, "lint"), covers: "all" },
      { kind: "typecheck", command: scripts.typecheck, file: "package.json", line: lineOf(rootManifest, "typecheck"), covers: [modulePath] },
      { kind: "test", command: scripts.test, file: "package.json", line: lineOf(rootManifest, "test"), covers: [modulePath] },
      { kind: "build", command: scripts.build, file: "package.json", line: lineOf(rootManifest, "build"), covers: [modulePath] },
    ],
    testFiles: readdirSync(join(root, modulePath, "src/utils"))
      .filter((name) => name.endsWith(".test.ts"))
      .map((name) => `${modulePath}/src/utils/${name}`),
    disabledModules: [],
    ci: [],
    lintResult: await runCommand("npm run lint", { kind: "lint" }),
    typecheckResult: await runCommand("npm run typecheck", { kind: "typecheck" }),
    testResult: await runCommand("npm run test", { kind: "test" }),
    buildResult: await runCommand("npm run build", { kind: "build" }),
    changeSource: change.source,
    commitDiff: readCommitDiff(change),
  },
};
