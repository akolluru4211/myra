import type { Config } from "tailwindcss";

// Legacy color names remain available while screens move to semantic tokens.
const accent = {
  50: "#effbf5", 100: "#cff5ea", 200: "#a5ecda", 300: "#7fe0c7",
  400: "#1ca88a", 500: "#0f6b5b", 600: "#0f6b5b", 700: "#10574b",
  800: "#0f3d36", 900: "#0b2c25", 950: "#0b1d17",
};
const accentFamilies = [
  "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal",
  "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose",
];
const neutralFamilies = ["slate", "gray", "zinc", "neutral", "stone"];
const neutral = {
  50: "#fbfdf8", 100: "#e7f4ed", 200: "#b8cfc5", 300: "#91b1a3",
  400: "#648e7d", 500: "#47645b", 600: "#35584a", 700: "#244839",
  800: "#173b2e", 900: "#0f3d36", 950: "#0b1d17",
};

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        black: "#0b1d17",
        white: "#fbfdf8",
        background: "rgb(var(--background-rgb) / <alpha-value>)",
        foreground: "rgb(var(--foreground-rgb) / <alpha-value>)",
        ...Object.fromEntries(accentFamilies.map(name => [name, accent])),
        ...Object.fromEntries(neutralFamilies.map(name => [name, neutral])),
        canvas: { DEFAULT: "var(--background)", subtle: "var(--surface-muted)" },
        periwinkle: { DEFAULT: accent[600], hover: accent[800], light: accent[50], subtle: accent[100], dark: accent[800] },
        card: "rgb(var(--card-rgb) / <alpha-value>)",
        surface: { DEFAULT: "var(--card)", muted: "var(--surface-muted)", hover: "var(--surface-hover)" },
        paper: { DEFAULT: "var(--card)", raised: "var(--card)", soft: "var(--surface-muted)" },
        ink: { DEFAULT: "var(--foreground)", soft: "var(--text-muted)", muted: "var(--text-muted)" },
        line: { DEFAULT: "var(--border)", dark: "var(--input-border)" },
        status: {
          error: accent[800], success: accent[600], mint: accent[600], "mint-bg": accent[50],
          coral: accent[800], "coral-bg": accent[100], amber: accent[700], "amber-bg": accent[100],
        },
        forest: { ...accent, DEFAULT: accent[800] },
        mint: { ...accent, DEFAULT: accent[100] },
        gold: { ...accent, DEFAULT: accent[600], dark: accent[800], light: accent[100] },
        teal: { ...accent, DEFAULT: accent[600], dark: accent[800], light: accent[100] },
        amber: { ...accent, DEFAULT: accent[600] },
        brand: { ...accent, DEFAULT: "rgb(var(--brand-rgb) / <alpha-value>)", wash: "rgb(var(--brand-wash-rgb) / <alpha-value>)", deep: "rgb(var(--brand-deep-rgb) / <alpha-value>)" },
        tablet: {
          bg: "#f3f1e8", frame: "#fbfdf8", dock: "#fbfdf8", canvas: "#f3f1e8",
          "card-yellow": accent[50], "card-purple": accent[100], "card-blue": "#e7f4ed",
          "card-dark": "#fbfdf8", coral: accent[500], "coral-hover": accent[700], gold: accent[500],
        },
        quixel: {
          dark: "#fbfdf8", darker: "#f3f1e8", bg: "#f3f1e8", card: "#fbfdf8",
          lime: accent[500], limeLight: accent[100], cyan: accent[500], cyanLight: accent[50],
          purple: accent[500], purpleLight: accent[100], gold: accent[500], goldLight: accent[50],
          orange: accent[400], orangeLight: accent[100], lavender: accent[100],
          border: "#b8cfc5", borderSoft: "#cff5ea", textMuted: "#47645b", textDark: "#0b1d17",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-sans)",
          "var(--font-inter)",
          "var(--font-plus-jakarta)",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
        display: [
          "var(--font-display)",
          "var(--font-sans)",
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
        mono: [
          "var(--font-mono)",
          "JetBrains Mono",
          "monospace",
        ],
      },
      boxShadow: {
        'ambient-card': '0 10px 30px rgba(15, 107, 91, 0.06)',
        'ambient-elevated': '0 15px 35px rgba(15, 107, 91, 0.08)',
        'ambient-float': '0 20px 40px rgba(15, 107, 91, 0.09)',
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'sm': '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px -1px rgba(0, 0, 0, 0.08)',
        'md': '0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.08)',
        'lg': '0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.08)',
        'blue-glow': '0 10px 25px -3px rgba(15, 107, 91, 0.25), 0 4px 6px -4px rgba(15, 107, 91, 0.15)',
        'card-subtle': '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 12px 30px -10px rgba(15, 107, 91, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.04)',
        'tablet': '0 8px 30px -8px rgba(15, 107, 91, 0.12)',
        'quixel': '0 8px 30px rgba(0, 0, 0, 0.04)',
        'quixel-hover': '0 12px 36px rgba(0, 0, 0, 0.08)',
        'quixel-card': '0 2px 10px rgba(0, 0, 0, 0.02), 0 10px 30px rgba(0, 0, 0, 0.04)',
        'quixel-streak': '0 20px 40px -15px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.05)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
        'canvas': '2.5rem',
        'tablet': '1.5rem',
      },
    },
  },
  plugins: [],
};
export default config;
