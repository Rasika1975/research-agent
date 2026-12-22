/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        ink: "#20231f",
        paper: "#f7f8f6",
        moss: "#57745e",
      },
      boxShadow: {
        soft: "0 18px 60px -34px rgba(37, 46, 37, 0.22)",
      },
    },
  },
  plugins: [],
};
