/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                glass: "rgba(255, 255, 255, 0.08)",
                glassHover: "rgba(255, 255, 255, 0.14)",
                glassBorder: "rgba(255, 255, 255, 0.12)",
                glassBorderHighlight: "rgba(255, 255, 255, 0.25)",
                primary: "#6366f1", // Indigo 500
                secondary: "#06b6d4", // Cyan 500
            },
            backdropBlur: {
                xs: '2px',
                '2xl': '24px',
                '3xl': '40px',
            },
            boxShadow: {
                'glass': '0 8px 32px 0 rgba(0, 0, 0, 0.37), inset 0 1px 1px 0 rgba(255, 255, 255, 0.15)',
                'glass-lg': '0 16px 48px 0 rgba(0, 0, 0, 0.45), inset 0 1px 2px 0 rgba(255, 255, 255, 0.2)',
                'glass-glow': '0 0 25px -5px rgba(99, 102, 241, 0.35)',
            },
            animation: {
                'float': 'float 6s ease-in-out infinite',
                'float-slow': 'float 9s ease-in-out infinite',
                'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
                'shimmer': 'shimmer 2.5s linear infinite',
            },
            keyframes: {
                float: {
                    '0%, 100%': { transform: 'translateY(0px)' },
                    '50%': { transform: 'translateY(-12px)' },
                },
                shimmer: {
                    '0%': { backgroundPosition: '-200% 0' },
                    '100%': { backgroundPosition: '200% 0' }
                }
            }
        },
    },
    plugins: [],
}
