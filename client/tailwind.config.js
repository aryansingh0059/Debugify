/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper:      '#F7F7F5',
        forest:     '#1A3C2B',
        'forest-light': '#2A5C40',
        grid:       '#3A3A38',
        coral:      '#FF8C69',
        mint:       '#9EFFBF',
        gold:       '#F4D35E',
        'dark-editor': '#111512',
        'code-primary':   '#E8EDE9',
        'code-secondary': '#9AA39C',
      },
      fontFamily: {
        grotesk: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono:    ['"JetBrains Mono"', 'monospace'],
        sans:    ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '2px',
        sm: '2px',
        md: '3px',
        lg: '4px',
        xl: '4px',
        '2xl': '4px',
        '3xl': '4px',
        full: '9999px',
      },
      fontSize: {
        '2xs': ['10px', { lineHeight: '1.4', letterSpacing: '0.08em' }],
      },
      animation: {
        'pulse-slow':  'pulse 3s ease-in-out infinite',
        'spin-slow':   'spin 20s linear infinite',
        'counter':     'counter 2s ease-out forwards',
      },
      transitionDuration: {
        '150': '150ms',
        '200': '200ms',
        '250': '250ms',
      },
    },
  },
  plugins: [],
}
