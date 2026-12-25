"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Box, Button, Card, CardContent, CircularProgress, Container, Stack, TextField, Typography } from "@mui/material";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import LocalDiningRoundedIcon from "@mui/icons-material/LocalDiningRounded";
import { api } from "@/lib/client-api";

const accessSchema = z.object({ password: z.string().min(1, "Enter your shared household password.") });
type AccessFormValues = z.infer<typeof accessSchema>;

export function AccessForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<AccessFormValues>({ resolver: zodResolver(accessSchema) });
  const onSubmit = async (values: AccessFormValues) => {
    setServerError("");
    try {
      await api<{ ok: boolean }>("/api/auth/login", { method: "POST", body: JSON.stringify(values) });
      router.replace(nextPath);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Couldn’t unlock MealMate.");
    }
  };

  return <Box className="access-page"><Container maxWidth="sm"><Card className="access-card"><CardContent sx={{ p: { xs: 3, sm: 5 } }}>
    <Stack alignItems="center" spacing={2.2}>
      <Box className="brand-mark"><LocalDiningRoundedIcon /></Box>
      <Typography variant="overline" color="primary.main" fontWeight={800} letterSpacing=".18em">MEALMATE</Typography>
      <Box textAlign="center"><Typography variant="h4" mb={1}>A little more ease at mealtime.</Typography><Typography color="text.secondary">Your shared space for the meals you love and the week ahead.</Typography></Box>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} width="100%" mt={1}>
        <Stack spacing={2}><TextField {...register("password")} type="password" label="Household password" autoComplete="current-password" autoFocus error={Boolean(errors.password)} helperText={errors.password?.message} fullWidth />
          {serverError && <Typography color="error" role="alert" variant="body2">{serverError}</Typography>}
          <Button type="submit" variant="contained" size="large" fullWidth disabled={isSubmitting} startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : <LockRoundedIcon />}>{isSubmitting ? "Opening your kitchen…" : "Open our kitchen"}</Button>
        </Stack>
      </Box>
      <Typography variant="caption" color="text.secondary" textAlign="center">A private space, shared by your household.</Typography>
    </Stack>
  </CardContent></Card></Container></Box>;
}
