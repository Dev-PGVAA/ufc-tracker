/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#070708",
          900: "#0b0b0e",
          800: "#121217",
          700: "#1a1a22",
          600: "#26262f",
        },
        // Accent palette is driven by CSS variables (see global.css) so the
        // active league's `data-theme` recolors every `blood`/`gold` class at
        // once. `blood` = primary accent, `gold` = secondary accent.
        blood: {
          DEFAULT: "rgb(var(--c-primary) / <alpha-value>)",
          bright: "rgb(var(--c-primary-bright) / <alpha-value>)",
          deep: "rgb(var(--c-primary-deep) / <alpha-value>)",
        },
        gold: "rgb(var(--c-secondary) / <alpha-value>)",
      },
      fontFamily: {
        display: ["'Barlow Condensed'", "'Oswald'", "system-ui", "sans-serif"],
        sans: ["'Inter'", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 40px -8px rgb(var(--c-primary) / 0.55)",
        "glow-gold": "0 0 38px -10px rgb(var(--c-secondary) / 0.55)",
        card: "0 24px 60px -24px rgba(0,0,0,0.85)",
      },
      backgroundImage: {
        "radial-fade":
          "radial-gradient(60% 60% at 50% 0%, rgb(var(--c-primary) / 0.16) 0%, rgba(7,7,8,0) 70%)",
        grid: "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(0.9)", opacity: "0.7" },
          "100%": { transform: "scale(1.8)", opacity: "0" },
        },
        "float-slow": {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-12px)" },
        },
      },
      animation: {
        marquee: "marquee 40s linear infinite",
        "pulse-ring": "pulse-ring 2.4s ease-out infinite",
        "float-slow": "float-slow 7s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
