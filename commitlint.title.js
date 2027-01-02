// The rules for what lands on main: a pull request's title, which the squash
// merge makes the commit message, and every commit on main itself.
//
// They are .commitlintrc.js's rules with nothing let through unchecked. That
// config passes what git writes on a branch (`Merge branch …`, `fixup! …`),
// because the commit-msg hook meets those every day and the squash drops them.
// As a title, the same text would reach main as a commit git-cliff skips: no
// bump and no changelog entry. So .github/workflows/commit-convention.yml
// names this file, and the hook keeps the other.
export default {
  extends: ["./.commitlintrc.js"],
  ignores: [],
};
