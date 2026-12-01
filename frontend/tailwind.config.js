/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  // Without this, `dark:` defaults to the `media` strategy and follows the OS
  // setting instead of the in-app toggle — so `dark:` variants inverted against
  // the theme whenever the two disagreed. ThemeProvider puts `.dark` on <html>
  // in OLED mode and removes it in white mode, so `class` tracks the toggle.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fdfbf7',
          100: '#f9f3e3',
          200: '#f2e4c2',
          300: '#e8cf92',
          400: '#e5c068',
          500: '#d4af37',
          600: '#b88e28',
          700: '#99701c',
          800: '#6b4d11',
          900: '#3d2b09',
          950: '#1f1503',
        },
        blue: {
          50: '#fdfbf7',
          100: '#f9f3e3',
          200: '#f2e4c2',
          300: '#e8cf92',
          400: '#e5c068',
          500: '#d4af37',
          600: '#b88e28',
          700: '#99701c',
          800: '#6b4d11',
          900: '#3d2b09',
          950: '#1f1503',
        },
        gold: {
          50: '#fdfbf7',
          100: '#f9f3e3',
          200: '#f2e4c2',
          300: '#e8cf92',
          400: '#e5c068',
          500: '#d4af37',
          600: '#b88e28',
          700: '#99701c',
          800: '#6b4d11',
          900: '#3d2b09',
          950: '#1f1503',
        },
        indigo: {
          50: '#faf8f5',
          100: '#f5eee1',
          200: '#eadbc1',
          300: '#d9c095',
          400: '#c89f5e',
          500: '#b5833c',
          600: '#9c6827',
          700: '#7e501e',
          800: '#643e1b',
          900: '#3b230f',
          950: '#211207',
        },
        emerald: {
          500: '#10b981',
          600: '#059669',
        },
        violet: {
          500: '#8b5cf6',
          600: '#7c3aed',
        }
      }
    },
  },
  plugins: [],
}
