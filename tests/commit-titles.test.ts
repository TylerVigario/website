import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * A pull request's title becomes the commit on main, so it is held to more
 * than a commit on a branch is: the hook's config lets through what git
 * writes there (`Merge branch …`, `fixup! …`), and commitlint.title.js lets
 * through nothing. That difference is one `ignores: []` laid over a shared
 * config, so a new version of either could undo it with every check green.
 * Each title here goes through the real command line.
 */

function passes(title: string, ...args: string[]): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.execPath,
      ["node_modules/@commitlint/cli/cli.js", ...args],
      (error, _stdout, stderr) => {
        // 0 passes and 1 refuses. Anything else, or a complaint on stderr,
        // means the config did not load, which is neither.
        if (!stderr && !error) resolve(true);
        else if (!stderr && error?.code === 1) resolve(false);
        else reject(new Error(stderr || "commitlint did not run", { cause: error }));
      },
    );
    child.stdin?.end(`${title}\n`);
  });
}

const onMain = (title: string) => passes(title, "--config", "commitlint.title.js");
const onABranch = (message: string) => passes(message);

describe("a title that becomes a commit on main", () => {
  it.concurrent.each([
    "fixup! feat: x",
    "squash! fix: x",
    "Merge branch 'main' into feat/x",
    "Merge branch handling into one job",
    'Revert "feat: x"',
    "update the contact page",
  ])("is refused: %s", async (title) => {
    expect(await onMain(title)).toBe(false);
  });

  it.concurrent.each(["feat: x", "Fix(forms)!: x", "revert: feat: x", "chore(release): v1.2.3"])(
    "passes: %s",
    async (title) => {
      expect(await onMain(title)).toBe(true);
    },
  );
});

describe("a commit on a branch", () => {
  it.concurrent.each(["fixup! feat: x", "Merge branch 'main' into feat/x"])(
    "may be what git writes: %s",
    async (message) => {
      expect(await onABranch(message)).toBe(true);
    },
  );
});

describe("the workflow", () => {
  it("names the title config each time it runs commitlint", () => {
    const workflow = readFileSync(".github/workflows/commit-convention.yml", "utf8");
    const runs = workflow.match(/npx --no-install commitlint.*/g) ?? [];
    expect(runs).toHaveLength(3);
    for (const run of runs) expect(run).toContain("--config commitlint.title.js");
  });
});
