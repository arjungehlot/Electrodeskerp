export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        app: "#F3F6FB", ink: "#0F172A", muted: "#64748B", line: "#E2E8F0", navy: "#0C1433",
        primary: { DEFAULT: "#2563EB", dark: "#1D4ED8", soft: "#EFF6FF" },
        success: "#16A34A", warning: "#F59E0B", danger: "#DC2626",
      },
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'] },
      borderRadius: { DEFAULT: "8px", lg: "10px", xl: "14px" },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,.04), 0 6px 20px -8px rgba(15,23,42,.10)",
        drawer: "-24px 0 60px rgba(12,20,51,.28)",
        btn: "0 6px 14px -6px rgba(37,99,235,.65), inset 0 1px 0 rgba(255,255,255,.18)",
      },
    },
  },
  plugins: [],
};
