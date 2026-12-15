/** @type {import('tailwindcss').Config} */
// Design System tokens approved in the refined mockups (NFR4.2):
// colors, 4px spacing base (Tailwind default), Inter typography, radii,
// shadows and desktop-only breakpoints 1024/1440/1920.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Brand placeholder primary (mockups use {brand-primary}); blue-600 is
        // the concrete placeholder chosen for v1 and documented in code-summary.
        primary: {
          DEFAULT: '#2563EB',
          dark: '#1D4ED8',
          tint: '#EFF6FF',
        },
        secondary: '#475569',
        success: '#10B981',
        error: '#EF4444',
        warning: '#F59E0B',
        info: '#3B82F6',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(0,0,0,0.05)',
        md: '0 4px 6px rgba(0,0,0,0.07)',
        lg: '0 10px 15px rgba(0,0,0,0.1)',
        xl: '0 20px 25px rgba(0,0,0,0.15)',
      },
    },
    screens: {
      md: '1024px',
      lg: '1440px',
      xl: '1920px',
    },
  },
  plugins: [],
};
