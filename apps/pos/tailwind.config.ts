import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#F4F7FB',
          100: '#E8EEF7',
          700: '#1D4170',
          800: '#132C4E',
          900: '#0B1D36',
          950: '#071324',
        },
        gold: {
          50: '#FDF8E6',
          100: '#FAF0CA',
          400: '#E6C65C',
          500: '#D4AF37',
          600: '#B08415',
          700: '#8A6508',
        },
      },
    },
  },
  plugins: [],
};

export default config;
