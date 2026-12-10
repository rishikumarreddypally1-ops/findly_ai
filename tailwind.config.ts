import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#050814',
          900: '#090F22',
          850: '#0E1730',
          800: '#131E3D',
          700: '#1C2B52',
          600: '#273A6B',
        },
        indigo: {
          400: '#818CF8',
          500: '#6366F1',
          600: '#4F46E5',
        },
        electric: {
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(99, 102, 241, 0.35)',
        card: '0 8px 30px -12px rgba(2, 6, 23, 0.75)',
      },
    },
  },
  plugins: [],
};

export default config;
