// Conventional Commits as @tylervigario/commitlint-config defines them: the
// conventional parser, feat and fix always and the nine starter types beside
// them, in any case, GitHub's `Revert "…"` title refused, and no style rules.
// Which types bump and reach the changelog is cliff.toml's question, and its
// parsers ignore case as well.
export default {
  extends: ["@tylervigario/commitlint-config"],
};
