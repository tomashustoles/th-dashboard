import js from "@eslint/js";
import globals from "globals";

const rules = { ...js.configs.recommended.rules, "no-empty": ["error", { allowEmptyCatch: true }], "no-unused-vars": ["error", { caughtErrors: "none", ignoreRestSiblings: true }] };

export default [
  { files: ["lib/**/*.mjs", "netlify/**/*.mjs", "test/**/*.mjs", "*.mjs"], rules, languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: globals.node } },
  // The page runs in Safari from 2011.
  { files: ["public/**/*.js"], rules, languageOptions: { ecmaVersion: 5, sourceType: "script", globals: globals.browser } },
];
