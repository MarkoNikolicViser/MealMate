"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { format, isToday } from "date-fns";
import { Alert, Avatar, Box, Button, Card, CardContent, Chip, Divider, Stack, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { fetchMeals, fetchPlans } from "@/lib/client-api";
import { dateKey, planningRange } from "@/lib/date-utils";
import { SLOTS } from "@/lib/types";
import type { PlannedMeal } from "@/lib/types";
import { DashboardRowsSkeleton } from "@/components/loading-skeletons";

function MealLine({ planned }: { planned?: PlannedMeal }) {
  return planned ? <Box display="flex" alignItems="center" gap={1.4} py={1.2}><Avatar sx={{ bgcolor: "primary.light", color: "primary.dark", width: 38, height: 38, fontSize: 17 }}>✦</Avatar><Box flex={1} minWidth={0}><Typography fontWeight={700} noWrap>{planned.meal?.name ?? "Meal"}</Typography><Typography variant="caption" color="text.secondary">{planned.slot} · {planned.meal?.prep_time ? `${planned.meal.prep_time} min` : "A good one"}</Typography></Box></Box> : <Box py={1.5}><Typography variant="body2" color="text.secondary">Nothing planned yet</Typography></Box>;
}

export function DashboardPage({ onAddMeal }: { onAddMeal: () => void }) {
  const [suggestionId, setSuggestionId] = useState<string | null>(null);
  const today = new Date();
  const hour = today.getHours();
  const greeting = hour < 12 ? "Good morning, kitchen duo." : hour < 17 ? "Good afternoon, kitchen duo." : "Good evening, kitchen duo.";
  const range = planningRange(today);
  const mealsQuery = useQuery({ queryKey: ["meals"], queryFn: () => fetchMeals() });
  const plansQuery = useQuery({ queryKey: ["plans", range.from, range.to], queryFn: () => fetchPlans(range.from, range.to) });
  const meals = mealsQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const todays = plans.filter((plan) => plan.planned_date === dateKey(today));
  const upcoming = plans.filter((plan) => plan.planned_date >= dateKey(today)).slice(0, 4);
  const suggestion = meals.find((meal) => meal.id === suggestionId) ?? meals[0] ?? null;
  const loading = mealsQuery.isLoading || plansQuery.isLoading;
  const error = mealsQuery.error ?? plansQuery.error;
  return <Stack spacing={3}>
    {error && <Alert severity="warning">{error.message}. Add your Supabase connection in the environment settings to load your shared meals.</Alert>}
    <Box className="page-grid">
      <Stack spacing={3}>
        <Card className="welcome-card" sx={{ color: "#fffefa", background: "linear-gradient(125deg,#657b5f 0%,#87977e 100%)", overflow: "hidden", position: "relative" }}><CardContent><Typography variant="body2" sx={{ opacity: .88, mb: 1 }}>{greeting}</Typography><Typography variant="h4" sx={{ maxWidth: 390, fontSize: { xs: 28, sm: 34 }, mb: 1.2 }}>What sounds lovely today?</Typography><Typography variant="body2" sx={{ maxWidth: 390, opacity: .88, mb: 2.5 }}>Keep your favourites close, make a little plan, and leave more room for the good part.</Typography><Stack direction="row" gap={1.2} flexWrap="wrap"><Button component={Link} href="/planner" variant="contained" color="secondary" startIcon={<ScheduleRoundedIcon />} sx={{ color: "#fff" }}>Plan this week</Button><Button component={Link} href="/randomizer" variant="outlined" startIcon={<AutoAwesomeRoundedIcon />} sx={{ color: "#fff", borderColor: "#ffffff80" }}>Surprise us</Button><Button onClick={onAddMeal} variant="outlined" startIcon={<AddRoundedIcon />} sx={{ color: "#fff", borderColor: "#ffffff80" }}>Add a meal</Button></Stack><Box className="welcome-art" aria-hidden>🥑</Box></CardContent></Card>
        <Card><CardContent sx={{ p: { xs: 2.2, sm: 3 } }}><Box className="section-heading"><Box><Typography className="eyebrow" color="text.secondary">ON THE TABLE TODAY</Typography><Typography variant="h6" fontWeight={750}>{format(today, "EEEE, MMMM d")}</Typography></Box><Button component={Link} href="/planner" endIcon={<ArrowForwardRoundedIcon />} size="small">Open planner</Button></Box>
          {loading ? <Box py={2}><DashboardRowsSkeleton rows={2} /></Box> : <><Divider /><Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr" }} gap={2} mt={1.5}>{SLOTS.slice(0, 2).map((slot) => <Box key={slot}><Typography variant="overline" color="text.secondary" fontWeight={800}>{slot}</Typography><MealLine planned={todays.find((plan) => plan.slot === slot)} /></Box>)}</Box></>}
        </CardContent></Card>
        <Card><CardContent sx={{ p: { xs: 2.2, sm: 3 } }}><Box className="section-heading"><Box><Typography className="eyebrow" color="text.secondary">FRESH FROM YOUR COLLECTION</Typography><Typography variant="h6" fontWeight={750}>Recently added</Typography></Box><Button component={Link} href="/meals" endIcon={<ArrowForwardRoundedIcon />} size="small">All meals</Button></Box>
          {loading ? <DashboardRowsSkeleton rows={3} /> : meals.length ? <Stack divider={<Divider flexItem />}>{meals.slice(0, 3).map((meal) => <Box key={meal.id} display="flex" alignItems="center" gap={1.5} py={1.2}><Avatar variant="rounded" sx={{ bgcolor: "#f1eee2", color: "#829273" }}>{meal.name.slice(0, 1).toUpperCase()}</Avatar><Box flex={1}><Typography fontWeight={700}>{meal.name}</Typography><Typography variant="caption" color="text.secondary">{meal.category} {meal.prep_time ? `· ${meal.prep_time} min` : ""}</Typography></Box><Chip size="small" label={meal.difficulty} /></Box>)}</Stack> : <Box textAlign="center" py={2}><Typography color="text.secondary" mb={1}>Your shared collection starts with a favourite.</Typography><Button onClick={onAddMeal} size="small" startIcon={<AddRoundedIcon />}>Add the first meal</Button></Box>}
        </CardContent></Card>
      </Stack>
      <Stack spacing={3}>
        <Card><CardContent sx={{ p: 3 }}><Typography className="eyebrow" color="text.secondary">COMING UP</Typography><Typography variant="h6" fontWeight={750} mb={1.4}>On the menu</Typography>{loading ? <DashboardRowsSkeleton rows={3} /> : upcoming.length ? <Stack divider={<Divider flexItem />}>{upcoming.map((plan) => <Box key={plan.id} display="flex" justifyContent="space-between" gap={1} py={1.05}><Box><Typography fontWeight={700}>{plan.meal?.name}</Typography><Typography variant="caption" color="text.secondary">{isToday(new Date(`${plan.planned_date}T12:00:00`)) ? "Today" : format(new Date(`${plan.planned_date}T12:00:00`), "EEE, MMM d")} · {plan.slot}</Typography></Box><Typography variant="caption" color="text.secondary">{plan.meal?.prep_time ? `${plan.meal.prep_time}m` : ""}</Typography></Box>)}</Stack> : <Typography variant="body2" color="text.secondary" py={1}>No meals planned yet. Your future self will thank you.</Typography>}<Button component={Link} href="/planner" fullWidth variant="outlined" sx={{ mt: 2 }}>See the whole week</Button></CardContent></Card>
        <Card sx={{ background: "#f2eee2" }}><CardContent sx={{ p: 3 }}><Box display="flex" alignItems="center" gap={1}><AutoAwesomeRoundedIcon color="secondary" /><Typography className="eyebrow" color="text.secondary">A TINY NUDGE</Typography></Box><Typography variant="h6" fontWeight={750} mt={1.3} mb={1}>Can’t decide?</Typography><Typography color="text.secondary" variant="body2" mb={2.2}>{suggestion ? <><strong>{suggestion.name}</strong> could be just the thing{suggestion.prep_time ? ` · ${suggestion.prep_time} minutes` : ""}.</> : "Let your collection inspire what’s next."}</Typography><Button onClick={() => suggestion && setSuggestionId(meals[Math.floor(Math.random() * meals.length)]?.id ?? suggestion.id)} variant="contained" fullWidth startIcon={<AutoAwesomeRoundedIcon />}>Surprise us</Button><Button component={Link} href="/randomizer" size="small" fullWidth sx={{ mt: 1 }}>Open the full randomizer</Button></CardContent></Card>
        <Card><CardContent sx={{ p: 2.5 }}><Typography variant="body2" fontWeight={700} mb={.5}>A week made easier</Typography><Typography variant="caption" color="text.secondary">Plan a few favourites, then let MealMate gather the shopping list for you.</Typography><Button component={Link} href="/shopping" size="small" endIcon={<ArrowForwardRoundedIcon />} sx={{ mt: 1, pl: 0 }}>View shopping list</Button></CardContent></Card>
      </Stack>
    </Box>
  </Stack>;
}
