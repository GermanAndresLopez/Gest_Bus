import animate from 'tailwindcss-animate';
import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  // Evita el «hover pegado» en pantallas táctiles (el estado hover solo aplica si el dispositivo lo soporta).
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      boxShadow: { s1: 'var(--sombra-1)', s2: 'var(--sombra-2)', s3: 'var(--sombra-3)' },
      colors: {
        acento: { azul: 'hsl(var(--ac-azul))', violeta: 'hsl(var(--ac-violeta))', ambar: 'hsl(var(--ac-ambar))', cian: 'hsl(var(--ac-cian))', rosa: 'hsl(var(--ac-rosa))' },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        success: { DEFAULT: 'hsl(var(--success))', foreground: 'hsl(var(--success-foreground))' },
        warning: { DEFAULT: 'hsl(var(--warning))', foreground: 'hsl(var(--warning-foreground))' },
        info: { DEFAULT: 'hsl(var(--info))', foreground: 'hsl(var(--info-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        sidebar: {
          DEFAULT: 'hsl(var(--sidebar-background))',
          foreground: 'hsl(var(--sidebar-foreground))',
          primary: { DEFAULT: 'hsl(var(--sidebar-primary))', foreground: 'hsl(var(--sidebar-primary-foreground))' },
          accent: { DEFAULT: 'hsl(var(--sidebar-accent))', foreground: 'hsl(var(--sidebar-accent-foreground))' },
          border: 'hsl(var(--sidebar-border))',
          ring: 'hsl(var(--sidebar-ring))',
        },
      },
      borderRadius: { lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' },
      transitionTimingFunction: { out: 'var(--ease-out)' },
      fontFamily: { sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'] },
    },
  },
  plugins: [
    animate,
    // `fine:` = puntero preciso (mouse): controles de 36 pt; sin él, 44 pt para el dedo (HIG: layout › Best practices).
    plugin(({ addVariant }) => { addVariant('fine', '@media (pointer: fine)'); }),
  ],
};
