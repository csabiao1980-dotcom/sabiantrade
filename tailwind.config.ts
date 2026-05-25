import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#fef9ee',
          100: '#fdf0d0',
          200: '#faddaa',
          300: '#f6c063',
          400: '#f2a030',
          500: '#ee8418',
          600: '#d4640e',
          700: '#b0470f',
          800: '#8d3813',
          900: '#742f12',
        },
      },
    },
  },
  plugins: [],
}
export default config
