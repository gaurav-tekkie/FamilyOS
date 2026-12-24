import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#07111F",
          900: "#0C1C33",
          800: "#14304F",
          700: "#1E446C",
          100: "#E7EEF6",
          50: "#F4F7FB",
        },
        emerald: {
          700: "#0B6E56",
          600: "#0E8F6E",
          500: "#14A37F",
          400: "#3EC9A0",
          100: "#E5F7F1",
        },
        paper: "#F6F3EE",
        ink: "#122033",
      },
      fontFamily: {
        sans: ["var(--font-outfit)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-fraunces)", "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 24px 60px -28px rgba(12, 28, 51, 0.38)",
        soft: "0 12px 32px -20px rgba(12, 28, 51, 0.28)",
      },
      maxWidth: {
        page: "74rem",
      },
    },
  },
  plugins: [],
};

export default config;
