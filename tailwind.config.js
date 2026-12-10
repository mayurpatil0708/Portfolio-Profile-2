export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Kanit"', 'sans-serif'],
        sans: ['"IBM Plex Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ink: '#101110',
        graphite: '#1C1E1B',
        'graphite-edge': '#2D302B',
        'warm-white': '#F2F0E9',
        'ash-muted': '#A4A29A',
        paper: '#E9E6DD',
        'paper-raised': '#F1EFE7',
        'paper-ink': '#20211D',
        'paper-muted': '#55564F',
        'paper-rule': '#C8C4B8',
        vermilion: '#FF6747',
        'vermilion-dark': '#C43E22',
        steel: '#6889A8',
        'steel-dark': '#33577A',
      },
      maxWidth: {
        atlas: '1560px',
      },
    },
  },
  plugins: [],
}
