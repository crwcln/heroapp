module.exports = Object.assign({ content: ['./index.html', './js/**/*.js'] }, {
            darkMode: 'class',
            theme: {
                extend: {
                    colors: {
                        indigo: { 50:'rgb(var(--i50) / <alpha-value>)', 100:'rgb(var(--i100) / <alpha-value>)', 200:'rgb(var(--i200) / <alpha-value>)', 300:'rgb(var(--i300) / <alpha-value>)', 400:'rgb(var(--i400) / <alpha-value>)', 500:'rgb(var(--i500) / <alpha-value>)', 600:'rgb(var(--i600) / <alpha-value>)', 700:'rgb(var(--i700) / <alpha-value>)', 800:'rgb(var(--i800) / <alpha-value>)', 900:'rgb(var(--i900) / <alpha-value>)', 950:'rgb(var(--i950) / <alpha-value>)' },
                        purple: { 50:'rgb(var(--p50) / <alpha-value>)', 100:'rgb(var(--p100) / <alpha-value>)', 200:'rgb(var(--p200) / <alpha-value>)', 300:'rgb(var(--p300) / <alpha-value>)', 400:'rgb(var(--p400) / <alpha-value>)', 500:'rgb(var(--p500) / <alpha-value>)', 600:'rgb(var(--p600) / <alpha-value>)', 700:'rgb(var(--p700) / <alpha-value>)', 800:'rgb(var(--p800) / <alpha-value>)', 900:'rgb(var(--p900) / <alpha-value>)', 950:'rgb(var(--p950) / <alpha-value>)' },
                        slate: { 50:'#f7f8f8',100:'#e6e7e9',200:'#d0d3d8',300:'#b4b8bf',400:'#9297a1',500:'#8a8f98',600:'#5c616b',700:'#2a2c31',800:'#1c1e22',900:'#161719',950:'#0f1011' }
                    },
                    fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'], serif: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], mono: ['Berkeley Mono', 'SFMono-Regular', 'Consolas', 'monospace'] },
                    // Linear Precision: radii 4/6/8/12, weights 400/500/600 (see AGENTS.md)
                    borderRadius: { md: '6px', lg: '8px', xl: '8px', '2xl': '12px', '3xl': '12px' },
                    fontWeight: { bold: '600', extrabold: '600', black: '600' },
                    animation: {
                        'spin-slow': 'spin 3s linear infinite',
                        'bounce-short': 'bounce 0.5s ease-in-out 2',
                        'slide-up': 'slideUp 0.4s ease-out forwards',
                        'toast-in': 'toastIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards',
                        'toast-out': 'toastOut 0.3s ease-in forwards',
                        'bounce-subtle': 'bounceSubtle 2s infinite'
                    },
                    keyframes: {
                        slideUp: { '0%': { opacity: '0', transform: 'translateY(15px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
                        toastIn: { '0%': { opacity: '0', transform: 'translateY(100%) scale(0.9)' }, '100%': { opacity: '1', transform: 'translateY(0) scale(1)' } },
                        toastOut: { '0%': { opacity: '1', transform: 'translateY(0) scale(1)' }, '100%': { opacity: '0', transform: 'translateY(20px) scale(0.95)' } },
                        bounceSubtle: { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-5px)' } }
                    }
                }
            }
        });
