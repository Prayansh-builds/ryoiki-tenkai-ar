/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Noto Serif JP"', 'serif'],
        sans: ['"Space Grotesk"', 'sans-serif'],
      },
      colors: {
        obsidian: '#050508',
      },
    },
  },
  plugins: [],
}
