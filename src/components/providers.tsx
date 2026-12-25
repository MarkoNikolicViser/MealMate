"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { Alert, CssBaseline, Snackbar, ThemeProvider } from "@mui/material";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import theme from "@/lib/theme";

type ToastSeverity = "success" | "info" | "warning" | "error";
type Notify = (message: string, severity?: ToastSeverity) => void;
const ToastContext = createContext<Notify>(() => undefined);

export function useToast() {
  return useContext(ToastContext);
}

export function Providers({ children }: Readonly<{ children: React.ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } }));
  const [toast, setToast] = useState<{ message: string; severity: ToastSeverity } | null>(null);
  const notify = useCallback<Notify>((message, severity = "success") => setToast({ message, severity }), []);
  return <ThemeProvider theme={theme}><CssBaseline /><QueryClientProvider client={queryClient}><ToastContext.Provider value={notify}>{children}<Snackbar open={Boolean(toast)} autoHideDuration={4200} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} onClose={() => setToast(null)}><Alert onClose={() => setToast(null)} severity={toast?.severity ?? "success"} variant="filled" elevation={6} sx={{ width: "100%", borderRadius: 3 }}>{toast?.message}</Alert></Snackbar></ToastContext.Provider></QueryClientProvider></ThemeProvider>;
}
