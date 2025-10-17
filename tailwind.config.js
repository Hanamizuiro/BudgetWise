/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: [
    "./App.tsx",
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./contexts/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#4CAF50', // Primary Green
          dark: '#388E3C',
          light: '#81C784',
        },
        accent: {
          DEFAULT: '#FFC107', // Accent Yellow/Orange
          dark: '#FFA000',
          light: '#FFD54F',
        },
        background: {
          light: '#FFFFFF',
          gray: '#F5F5F5',
        },
        text: {
          primary: '#212121',
          secondary: '#757575',
          disabled: '#BDBDBD',
        },
      },
    },
  },
  plugins: [],
}