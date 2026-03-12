// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const tsParser = require("@typescript-eslint/parser");
const tsEslintPlugin = require("@typescript-eslint/eslint-plugin");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "android/*", "ios/*", "node_modules/*", ".expo/*"],
  },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    plugins: {
      "@typescript-eslint": tsEslintPlugin,
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
    },
  },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    // Custom rules for better code quality
    rules: {
      // Warn on console.log usage (use logger instead)
      "no-console": [
        "warn",
        {
          allow: [
            "warn",
            "error",
            "info",
            "debug",
            "table",
            "group",
            "groupEnd",
            "groupCollapsed",
            "count",
            "countReset",
          ],
        },
      ],

      // Prevent common React mistakes
      "react-hooks/exhaustive-deps": "warn",
      "react-hooks/rules-of-hooks": "error",

      // TypeScript best practices
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-explicit-any": "warn",

      // Code quality
      "no-duplicate-imports": "error",
      "prefer-const": "warn",
      "no-var": "error",

      // Accessibility for React Native
      // Note: These help ensure the app is accessible

      // React Native safety: prevent falsy && rendering (causes crashes)
      // e.g. {count && <Text>...</Text>} crashes if count is 0
      "react/jsx-no-leaked-render": [
        "warn",
        { validStrategies: ["ternary", "coerce"] },
      ],
    },
  },
]);
