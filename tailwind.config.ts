import type { Config } from "tailwindcss";

// Legacy color names remain available while screens move to semantic tokens.
const gold = {
  50: "#211b10", 100: "#2b2416", 200: "#45371e", 300: "#ae8840",
  400: "#d5a749", 500: "#e7bf61", 600: "#e7bf61", 700: "#f3d38c",
  800: "#f3d58e", 900: "#f7dfa0", 950: "#fae3a3",
};
const accentFamilies = [
  "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal",
  "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose",
];
const neutralFamilies = ["slate", "gray", "zinc", "neutral", "stone"];
const neutral = {
  50: "#151515", 100: "#202020", 200: "#39352c", 300: "#655437",
  400: "#a48b60", 500: "#c2a878", 600: "#c2a878", 700: "#e1c487",
  800: "#f3d58e", 900: "#151515", 950: "#0a0a0a",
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
        background: "var(--background)",
        foreground: "var(--foreground)",
        ...Object.fromEntries(accentFamilies.map(name => [name, gold])),
        ...Object.fromEntries(neutralFamilies.map(name => [name, neutral])),
        canvas: { DEFAULT: "#0a0a0a", subtle: "#151515" },
        periwinkle: { DEFAULT: gold[500], hover: gold[700], light: gold[50], subtle: gold[100], dark: gold[200] },
        card: "var(--card)",
        paper: { DEFAULT: "#151515", raised: "#202020", soft: "#0a0a0a" },
        ink: { DEFAULT: "#f3d58e", soft: "#e1c487", muted: "#c2a878" },
        line: { DEFAULT: "#39352c", dark: "#655437" },
        status: {
          error: gold[700], success: gold[500], mint: gold[500], "mint-bg": gold[50],
          coral: gold[700], "coral-bg": gold[100], amber: gold[400], "amber-bg": gold[100],
        },
        forest: { ...gold, DEFAULT: gold[500] },
        mint: { ...gold, DEFAULT: gold[100] },
        gold: { ...gold, DEFAULT: gold[500], dark: gold[300], light: gold[700] },
        teal: { ...gold, DEFAULT: gold[500], dark: gold[300], light: gold[100] },
        amber: { ...gold, DEFAULT: gold[500] },
        brand: { ...gold, DEFAULT: gold[500] },
        tablet: {
          bg: "#0a0a0a", frame: "#151515", dock: "#151515", canvas: "#0a0a0a",
          "card-yellow": gold[50], "card-purple": gold[100], "card-blue": "#202020",
          "card-dark": "#151515", coral: gold[500], "coral-hover": gold[700], gold: gold[500],
        },
        quixel: {
          dark: "#151515", darker: "#0a0a0a", bg: "#0a0a0a", card: "#151515",
          lime: gold[500], limeLight: gold[100], cyan: gold[500], cyanLight: gold[50],
          purple: gold[500], purpleLight: gold[100], gold: gold[500], goldLight: gold[50],
          orange: gold[400], orangeLight: gold[100], lavender: gold[100],
          border: "#39352c", borderSoft: "#29251b", textMuted: "#c2a878", textDark: "#f3d58e",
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
        'ambient-card': '0 10px 30px rgba(231, 191, 97, 0.06)',
        'ambient-elevated': '0 15px 35px rgba(231, 191, 97, 0.08)',
        'ambient-float': '0 20px 40px rgba(231, 191, 97, 0.09)',
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'sm': '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px -1px rgba(0, 0, 0, 0.08)',
        'md': '0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.08)',
        'lg': '0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.08)',
        'blue-glow': '0 10px 25px -3px rgba(231, 191, 97, 0.25), 0 4px 6px -4px rgba(231, 191, 97, 0.15)',
        'card-subtle': '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 12px 30px -10px rgba(231, 191, 97, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.04)',
        'tablet': '0 8px 30px -8px rgba(231, 191, 97, 0.12)',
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
