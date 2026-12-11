/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        command: {
          bg: '#0B132B',        // Deep command center background
          card: '#111D38',      // Card surface
          sidebar: '#070D1E',   // Sidebar dark navy
          border: '#1E2C4F',    // Subtle borders
          hover: '#1B2A52',     // Hover state
          muted: '#8A99AD',     // Secondary text
        },
        risk: {
          low: '#10B981',       // Green
          medium: '#F59E0B',    // Amber / Yellow
          high: '#F97316',      // Orange
          critical: '#EF4444',  // Red
          darkred: '#991B1B',   // Dark Red
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Menlo', 'monospace'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
