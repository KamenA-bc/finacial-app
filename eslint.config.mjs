import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const DATE_SLICE_RULE = {
  selector: "CallExpression[callee.property.name='slice'][callee.object.callee.property.name='toISOString']",
  message: "Do not use .toISOString().slice(0, 10). Use toISODateString() from @/lib/dateUtils for timezone safety.",
};

const SRC_RESTRICTED_SYNTAX = [
  DATE_SLICE_RULE,
  {
    selector: "Literal[value=/(?:^|[\\s\"'`])dark:[a-z0-9-]/]",
    message: "This app is light-theme only (AGENTS.md §0 & §3.7). Do not use Tailwind dark: classes.",
  },
  {
    selector: "TemplateElement[value.raw=/(?:^|[\\s\"'`])dark:[a-z0-9-]/]",
    message: "This app is light-theme only (AGENTS.md §0 & §3.7). Do not use Tailwind dark: classes.",
  },
  {
    selector: "CallExpression[callee.property.name='then'][arguments.0.raw='null']",
    message: "Do not swallow promise rejections with .then(null, ...). Handle and log errors explicitly via logError (AGENTS.md §3.9).",
  },
  {
    selector: "CallExpression[callee.property.name='then'][arguments.1.type='ArrowFunctionExpression'][arguments.1.body.type='BlockStatement'][arguments.1.body.body.length=0]",
    message: "Do not swallow promise rejections with an empty rejection handler. Handle and log errors explicitly via logError (AGENTS.md §3.9).",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    rules: {
      "no-restricted-syntax": ["error", DATE_SLICE_RULE],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-react",
              message: "Hugeicons via @/components/ui/AppIcon is the required standard. Do not import from lucide-react.",
            },
          ],
        },
      ],
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...SRC_RESTRICTED_SYNTAX],
    },
  },
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/**/*.test.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...SRC_RESTRICTED_SYNTAX,
        {
          selector: "JSXText[value=/лв\\.|€/]",
          message: "Do not hardcode currency symbols in JSX. Use getCurrencySymbol(date) from @/lib/constants (AGENTS.md §3.5).",
        },
      ],
    },
  },
]);

export default eslintConfig;
