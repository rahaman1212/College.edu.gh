/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        royal: '#123B75',
        navy: '#071A35',
        ink: '#080B12',
        mist: '#EAF3FF',
        glow: '#3B82F6',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(7, 26, 53, 0.25)',
        glow: '0 0 24px rgba(59, 130, 246, 0.45)',
      },
      backdropBlur: { xs: '2px' },
    },
  },
  plugins: [],
};
