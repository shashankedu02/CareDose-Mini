import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

// The browser has read-only table access; every write is an RPC (NFR-06).
const noDirectTableWrites = {
  selector:
    "CallExpression[callee.property.name=/^(insert|update|upsert|delete)$/][callee.object.callee.property.name='from']",
  message:
    "No direct table writes from the browser. Call a database function through src/shared/supabase/rpc.ts.",
};

export default defineConfig(
  globalIgnores([
    "dist",
    "coverage",
    "playwright-report",
    "test-results",
    "blob-report",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    rules: {
      "no-restricted-syntax": ["error", noDirectTableWrites],
    },
  },
  {
    // Round screens stay light (D-013).
    files: ["src/features/doses/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "motion",
                "motion/*",
                "framer-motion",
                "framer-motion/*",
                "@react-spring/*",
                "react-spring",
                "gsap",
                "gsap/*",
                "lottie-*",
                "recharts",
                "recharts/*",
                "chart.js",
                "chart.js/*",
                "react-chartjs-2",
                "d3",
                "d3-*",
                "victory",
                "echarts",
                "echarts/*",
                "@nivo/*",
              ],
              message: "No animation or chart libraries on round screens.",
            },
          ],
        },
      ],
    },
  },
);
