/** @type {import('tailwindcss').Config} */
module.exports = {
  prefix: "tw-",
  content: ["./app/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: { lime: "#dafa9c", ink: "#0f0f0f", paper: "#ffffff" },
      fontFamily: {
        display: ["var(--font-familjen)", "Familjen Grotesk", "system-ui", "sans-serif"],
        text: ["var(--font-familjen)", "Familjen Grotesk", "system-ui", "sans-serif"],
        mono: ["var(--font-plex-mono)", "IBM Plex Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
