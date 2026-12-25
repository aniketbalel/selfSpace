/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        tc: {
          emerald: '#10b981',
          accent: '#00a884',
          dark: '#0b141a',
          sidebar: '#111b21',
          header: '#202c33',
          bubble: '#1f2c34',
        },
      },
    },
  },
  plugins: [],
};
