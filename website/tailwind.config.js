/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"PingFang SC"',
          '"Microsoft YaHei UI"',
          'sans-serif',
        ],
        serif: [
          '"Instrument Serif"',
          '"Playfair Display"',
          'Georgia',
          '"Noto Serif SC"',
          '"Songti SC"',
          'serif',
        ],
      },
    },
  },
  plugins: [],
};
