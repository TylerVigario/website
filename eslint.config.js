import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import astro from "eslint-plugin-astro";
import css from "@eslint/css";
import { tailwind4 } from "tailwind-csstree";
import baselineJs from "eslint-plugin-baseline-js";
import prettier from "eslint-config-prettier";
import pkg from "./package.json" with { type: "json" };

// The Baseline year package.json's browserslist names, so the CSS and
// the browser code are checked against the browsers the build serves.
const BASELINE_YEAR = Number(/\bbaseline (\d{4})\b/.exec(pkg.browserslist.join(","))?.[1]);
if (!BASELINE_YEAR) throw new Error("eslint.config.js: the browserslist names no Baseline year");

// What Astro itself puts in import.meta.env, from its config and the
// command, the same on every machine: the only reads the rule below allows.
const ASTRO_ENV_FLAGS = ["PROD", "DEV", "MODE", "SSR", "BASE_URL", "SITE", "ASSETS_PREFIX"];

export default defineConfig([
  globalIgnores(["dist/**", "dist-release/**", ".astro/**"]),

  // Type-aware rules across the TS surface. `projectService` picks up
  // tsconfig, which now includes .astro files. Scoped to code: applied to
  // the CSS file, a rule that needs type information stops ESLint.
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts,astro}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },

  // A setting is read from process.env when the server runs, never through
  // import.meta.env. Vite replaces `import.meta.env.X` with X's value at
  // build, and the release publishes the server bundle, so a secret read
  // that way would ship in a public release, and any setting would make
  // the tarball depend on the machine that built it. Astro's own flags
  // do not come from the environment, and stay allowed. Reading the
  // object whole is refused as well, since what it holds is decided at
  // build too.
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts,astro}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.type='MetaProperty'][property.name='env']:not(MemberExpression > MemberExpression.object)",
          message:
            "Read import.meta.env only by the name of one of Astro's flags; a setting comes from process.env when the server runs (eslint.config.js says why).",
        },
        {
          selector: `MemberExpression[object.object.type='MetaProperty'][object.property.name='env']:matches([computed=true], :not([property.name=/^(${ASTRO_ENV_FLAGS.join("|")})$/]))`,
          message: `import.meta.env.* is written into the build; read a setting from process.env when the server runs. Allowed: ${ASTRO_ENV_FLAGS.join(", ")} (eslint.config.js says why).`,
        },
      ],
    },
  },

  // .astro needs its own parser — without it every component file is a
  // parse error, which is what "Parsing error" meant across 17 files
  // during the port.
  ...astro.configs.recommended,
  {
    files: ["**/*.astro"],
    // astro-eslint-parser has no projectService and said so on every
    // .astro file, then used project: true instead. Asking for that
    // directly gives the same type information without the warning.
    languageOptions: {
      parserOptions: { projectService: false, project: true },
    },
    rules: {
      // The frontmatter is typechecked by `astro check`. Through the
      // .astro parser, these two report what astro check types fine as
      // error-typed (53 returns and 4 assignments when last measured);
      // the other no-unsafe-* rules report nothing there and stay on.
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },

  // Each <script> in an .astro file reaches ESLint as a virtual file,
  // `Component.astro/1_1.ts`, which no tsconfig can contain. Left under
  // the projectService above, it failed to parse, and eslint-plugin-astro
  // drops a message with no line, so every script went unlinted and
  // unreported. They get the rules that need no type information;
  // `astro check` typechecks them, as it does the frontmatter. So the
  // code lives in src/scripts, where it has types, and a component's
  // script only imports it. The project service's default project can
  // type a virtual file, but takes no `**` glob and eight files at most,
  // and a script past either is skipped as silently as before.
  {
    files: ["**/*.astro/*.ts", "**/*.astro/*.js"],
    ...tseslint.configs.disableTypeChecked,
  },

  // The two JavaScript configs, which are in no tsconfig. Everything
  // else, scripts/ and astro.config.ts included, is TypeScript in the
  // project and linted with types.
  {
    files: ["*.js", ".*.js"],
    ...tseslint.configs.disableTypeChecked,
  },

  // The code that runs in the browser, against the browsers the site is
  // built for. The rest runs on Node, which no Baseline year describes;
  // a module the browser gets from anywhere else belongs in this list.
  // With types, a method is checked by what it is called on, which is
  // how `set.difference()` or `array.toSorted()` is found.
  {
    files: ["src/scripts/**/*.ts", "src/lib/forms/**/*.ts", "src/lib/retention.ts"],
    plugins: { "baseline-js": baselineJs },
    extends: [baselineJs.configs["recommended-ts"]({ available: BASELINE_YEAR })],
  },
  // The scripts in .astro files have no types, so they get the checks
  // that need none: a global or a static such as `Object.groupBy()`, not
  // a method. The plugin's preset for that applies only to .js files, and
  // these arrive as .ts, so the rule is set here instead.
  {
    files: ["**/*.astro/*.ts", "**/*.astro/*.js"],
    plugins: { "baseline-js": baselineJs },
    rules: {
      "baseline-js/use-baseline": [
        "error",
        {
          available: BASELINE_YEAR,
          includeWebApis: { preset: "auto" },
          includeJsBuiltins: { preset: "auto" },
        },
      ],
    },
  },

  // The CSS the site writes, against the browsers it is built for. Only
  // the source: in Tailwind's output, use-baseline cannot tell a feature
  // with a fallback or an @supports guard from a bare one, so it reports
  // a colour the build gave a fallback exactly as one it did not.
  {
    files: ["**/*.css"],
    plugins: { css },
    language: "css/css",
    languageOptions: { customSyntax: tailwind4 },
    extends: ["css/recommended"],
    rules: {
      "css/use-baseline": ["error", { available: BASELINE_YEAR }],
      // The variables are declared in @theme, which this rule does not
      // read, so every one of them was reported as unknown.
      "css/no-invalid-properties": ["error", { allowUnknownVariables: true }],
    },
  },

  prettier,
]);
