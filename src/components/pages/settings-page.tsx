"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Box, Button, Card, CardContent, CircularProgress, Divider, Stack, Typography } from "@mui/material";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import FavoriteRoundedIcon from "@mui/icons-material/FavoriteRounded";
import { api } from "@/lib/client-api";

interface Health { configured: boolean; database: boolean; passwordProtection: boolean }
export function SettingsPage() {
  const [errorText, setErrorText] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();
  const client = useQueryClient();
  const health = useQuery({ queryKey: ["health"], queryFn: () => api<Health>("/api/health") });
  const logout = async () => {
    setSigningOut(true); setErrorText("");
    try { await api("/api/auth/logout", { method: "POST" }); client.clear(); router.replace("/access"); }
    catch (error) { setErrorText(error instanceof Error ? error.message : "Could not lock the kitchen."); setSigningOut(false); }
  };
  const status = health.data;
  const StatusIcon = ({ ok }: { ok: boolean }) => ok ? <CheckCircleRoundedIcon color="success" /> : <ErrorOutlineRoundedIcon color="warning" />;
  return <Stack spacing={2.5}>
    {errorText && <Alert severity="error">{errorText}</Alert>}
    <Card><CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}><Box display="flex" alignItems="center" gap={1.4} mb={1}><Box className="brand-mark" sx={{ width: 44, height: 44, borderRadius: 3 }}><LockRoundedIcon /></Box><Box><Typography variant="h6" fontWeight={750}>Private to your household</Typography><Typography variant="body2" color="text.secondary">One shared space, protected with a household password.</Typography></Box></Box><Divider sx={{ my: 2.5 }} /><Typography variant="body2" color="text.secondary" maxWidth={720} lineHeight={1.8}>MealMate is designed for two people sharing a kitchen. There are no individual accounts; both of you use the same private app password. Your password and database credentials stay on the server and are never sent to the browser.</Typography><Button sx={{ mt: 2.5 }} variant="outlined" startIcon={<LockRoundedIcon />} onClick={() => void logout()} disabled={signingOut}>{signingOut ? "Locking…" : "Lock MealMate"}</Button></CardContent></Card>
    <Card><CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}><Typography className="eyebrow" color="text.secondary">A QUICK CHECK-IN</Typography><Typography variant="h6" fontWeight={750} mb={2}>App connections</Typography>{health.isLoading ? <CircularProgress size={22} /> : health.error ? <Alert severity="warning">{health.error.message}</Alert> : <Stack spacing={1.5}>{[["Shared password protection", status?.passwordProtection], ["Supabase project settings", status?.configured], ["Database connection", status?.database]].map(([label, value]) => <Box key={String(label)} display="flex" alignItems="center" gap={1}><StatusIcon ok={Boolean(value)} /><Typography variant="body2">{label}</Typography><Typography variant="caption" color={value ? "success.main" : "warning.main"} ml="auto">{value ? "Ready" : "Needs setup"}</Typography></Box>)}</Stack>}<Typography variant="caption" color="text.secondary" display="block" mt={2}>Connection status only. No secrets or credentials are displayed here.</Typography></CardContent></Card>
    <Card sx={{ background: "#f2eee2" }}><CardContent sx={{ display: "flex", alignItems: "center", gap: 1.2, p: 2.5 }}><FavoriteRoundedIcon color="secondary" /><Typography variant="body2" color="text.secondary">Your household is the first of many. MealMate keeps every recipe, plan and shopping item scoped to this home.</Typography></CardContent></Card>
  </Stack>;
}
