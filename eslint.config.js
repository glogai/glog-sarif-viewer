import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
    { ignores: ["dist", "demo-app"] },
    {
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        files: ["**/*.{ts,tsx}"],
        languageOptions: {
            ecmaVersion: 2020,
            globals: globals.browser,
        },
        plugins: {
            "react-hooks": reactHooks,
            "react-refresh": reactRefresh,
        },
        rules: {
            ...reactHooks.configs.recommended.rules,
            "react-refresh/only-export-components": [
                "warn",
                { allowConstantExport: true },
            ],
            "@typescript-eslint/no-unused-vars": "off",
            // Debug logging flooded the console (one line per finding per filter); keep warnings and errors only.
            "no-console": ["warn", { allow: ["warn", "error"] }],
        },
    },
    {
        // shadcn/ui components as generated: they export variants and hooks next to the
        // component, which only costs a full reload instead of a hot update in development.
        files: ["src/components/ui/**/*.{ts,tsx}"],
        rules: { "react-refresh/only-export-components": "off" },
    }
);
