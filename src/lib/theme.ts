"use client";
import { createTheme } from "@mui/material/styles";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#71856a", dark: "#51634b", light: "#e4ecdf", contrastText: "#fffdf8" },
    secondary: { main: "#d48c68" },
    background: { default: "#f8f7f2", paper: "#fffefa" },
    text: { primary: "#28352d", secondary: "#798078" },
    success: { main: "#71856a" },
    divider: "#e9e8df",
  },
  shape: { borderRadius: 16 },
  typography: {
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    h1: { fontWeight: 700, letterSpacing: "-0.045em" },
    h2: { fontWeight: 700, letterSpacing: "-0.04em" },
    h3: { fontWeight: 700, letterSpacing: "-0.035em" },
    h4: { fontWeight: 700, letterSpacing: "-0.025em" },
    h5: { fontWeight: 700, letterSpacing: "-0.02em" },
    button: { textTransform: "none", fontWeight: 650 },
  },
  components: {
    MuiButton: { styleOverrides: { root: { borderRadius: 12, paddingInline: 18, minHeight: 42, boxShadow: "none" }, contained: { boxShadow: "none" } } },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 20 } } },
    MuiCard: { styleOverrides: { root: { borderRadius: 20, boxShadow: "0 4px 20px rgba(48, 55, 45, 0.055)" } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
  },
});

export default theme;
