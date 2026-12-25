"use client";
import { useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Alert, Autocomplete, Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from "@mui/material";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import AddTaskRoundedIcon from "@mui/icons-material/AddTaskRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { api, fetchCookingHistory, fetchMeals, fetchPlans } from "@/lib/client-api";
import { useToast } from "@/components/providers";
import { SuggestionSkeleton } from "@/components/loading-skeletons";
import { useConfirmation } from "@/lib/use-confirmation";
import { dateKey } from "@/lib/date-utils";
import { selectWeightedMeals, suggestRelaxations } from "@/lib/meal-selection";
import type { CookingHistoryEntry, Difficulty, Meal, MealCategory, PlannedMeal } from "@/lib/types";

const today = dateKey(new Date());
const timeChoices = [{ value: "any", label: "Any amount of time" }, { value: "15", label: "15 minutes" }, { value: "30", label: "30 minutes" }, { value: "45", label: "45 minutes" }, { value: "60", label: "1 hour" }];

export function RandomizerPage() {
  const [category, setCategory] = useState<MealCategory | "all">("all");
  const [difficulty, setDifficulty] = useState<Difficulty | "all">("all");
  const [maxTime, setMaxTime] = useState("any");
  const [tags, setTags] = useState<string[]>([]);
  const [avoidRecent, setAvoidRecent] = useState(true);
  const [recentDays, setRecentDays] = useState(14);
  const [excludeScheduled, setExcludeScheduled] = useState(true);
  const [count, setCount] = useState(1);
  const [results, setResults] = useState<Meal[]>([]);
  const [suggestedIds, setSuggestedIds] = useState<Set<string>>(() => new Set());
  const [planDate, setPlanDate] = useState(dateKey(addDays(new Date(), 1)));
  const [errorText, setErrorText] = useState("");
  const [relaxations, setRelaxations] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState("");
  const [recipe, setRecipe] = useState<Meal | null>(null);
  const client = useQueryClient();
  const notify = useToast();
  const confirmation = useConfirmation(errorText || undefined);
  const range = { from: today, to: dateKey(addDays(new Date(), 365)) };
  const mealsQuery = useQuery({ queryKey: ["meals"], queryFn: () => fetchMeals() });
  const plansQuery = useQuery({ queryKey: ["plans", range.from, range.to], queryFn: () => fetchPlans(range.from, range.to) });
  const historyQuery = useQuery({ queryKey: ["history"], queryFn: fetchCookingHistory });
  const meals = useMemo(() => mealsQuery.data ?? [], [mealsQuery.data]);
  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const history = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const mealTags = useMemo(() => [...new Set(meals.flatMap((meal) => meal.tags))].sort((a, b) => a.localeCompare(b)), [meals]);
  const scheduledMealIds = useMemo(() => new Set(plans.filter((plan) => plan.planned_date >= today).map((plan) => plan.meal_id)), [plans]);
  const queryError = mealsQuery.error ?? plansQuery.error ?? historyQuery.error;
  const isLoading = mealsQuery.isLoading || plansQuery.isLoading || historyQuery.isLoading;

  const selectionOptions = (selectionCount: number) => ({
    category,
    difficulty,
    maxPrepTimeMinutes: maxTime === "any" ? null : Number(maxTime),
    tags,
    excludeRecentlyPreparedDays: avoidRecent ? recentDays : null,
    excludeScheduledIds: excludeScheduled ? scheduledMealIds : new Set<string>(),
    previouslySuggestedIds: suggestedIds,
    count: selectionCount,
    today,
  });

  const createSuggestions = () => {
    setErrorText(""); setRelaxations([]);
    const options = selectionOptions(count);
    const picks = selectWeightedMeals(meals, history, options);
    if (!picks.length) {
      setResults([]);
      setErrorText("Nothing in your collection matches every filter just now.");
      setRelaxations(suggestRelaxations(meals, history, options));
      return;
    }
    setResults(picks);
    setSuggestedIds((previous) => new Set([...previous, ...picks.map((meal) => meal.id)]));
    if (picks.length < count) {
      setErrorText(`Only ${picks.length} ${picks.length === 1 ? "meal matches" : "meals match"} every filter. Try relaxing a filter for more variety.`);
      setRelaxations(suggestRelaxations(meals, history, options));
    }
  };

  const addToPlanner = async (meal: Meal, confirmed = false): Promise<boolean> => {
    const slot = meal.category;
    const existing = plans.find((plan) => plan.planned_date === planDate && plan.slot === slot);
    if (existing && !confirmed) {
      confirmation.ask({ title: "Replace this planned meal?", description: `${existing.meal?.name ?? "The current meal"} will be replaced on ${format(new Date(`${planDate}T12:00:00`), "EEEE, MMM d")}.`, confirmLabel: "Replace meal", action: () => addToPlanner(meal, true) });
      return false;
    }
    setIsBusy(`plan:${meal.id}`); setErrorText("");
    try {
      await api<PlannedMeal>("/api/plans", { method: "POST", body: JSON.stringify({ planned_date: planDate, slot, meal_id: meal.id }) });
      await Promise.all([client.invalidateQueries({ queryKey: ["plans"] }), client.invalidateQueries({ queryKey: ["shopping"] })]);
      notify(`${meal.name} added to your planner`);
      return true;
    } catch (error) { setErrorText(error instanceof Error ? error.message : "Couldn’t add that meal to your planner."); return false; }
    finally { setIsBusy(""); }
  };

  const markPrepared = async (meal: Meal) => {
    setIsBusy(`cooked:${meal.id}`); setErrorText("");
    try {
      await api<CookingHistoryEntry>("/api/history", { method: "POST", body: JSON.stringify({ meal_id: meal.id, cooked_on: today, slot: meal.category }) });
      await client.invalidateQueries({ queryKey: ["history"] });
      notify(`${meal.name} marked as prepared`);
    } catch (error) { setErrorText(error instanceof Error ? error.message : "Couldn’t save this cooking history entry."); }
    finally { setIsBusy(""); }
  };

  return <Stack spacing={3}>
    <Card sx={{ background: "linear-gradient(120deg,#eff2e9,#f8f0e7)" }}><CardContent sx={{ p: { xs: 2.5, sm: 4 } }}><Stack direction={{ xs: "column", sm: "row" }} gap={2} alignItems={{ sm: "center" }}><Box className="brand-mark" sx={{ width: 54, height: 54, flexShrink: 0 }}><AutoAwesomeRoundedIcon /></Box><Box><Typography variant="h5" mb={.5}>Let’s find something lovely to eat.</Typography><Typography color="text.secondary">Weighted picks learn from what you have cooked and avoid repeats while you explore.</Typography></Box></Stack></CardContent></Card>
    {queryError && <Alert severity="warning">{queryError.message}</Alert>}{errorText && <Alert severity={results.length ? "info" : "warning"}>{errorText}{relaxations.length > 0 && <Box component="ul" sx={{ mb: 0, pl: 2 }}>{relaxations.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}</Box>}</Alert>}
    <Box className="page-grid">
      <Card><CardContent sx={{ p: { xs: 2.3, sm: 3 } }}><Typography className="eyebrow" color="text.secondary">SET THE MOOD</Typography><Typography variant="h6" fontWeight={750} mb={2.5}>What sounds good?</Typography><Stack spacing={2.1}>
        <TextField select label="Meal category" value={category} onChange={(event) => setCategory(event.target.value as MealCategory | "all")}>{[{ value: "all", label: "Anything goes" }, ...["breakfast", "lunch", "dinner", "snack"].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))].map((option) => <MenuItem value={option.value} key={option.value}>{option.label}</MenuItem>)}</TextField>
        <TextField select label="Maximum preparation time" value={maxTime} onChange={(event) => setMaxTime(event.target.value)}>{timeChoices.map((item) => <MenuItem value={item.value} key={item.value}>{item.label}</MenuItem>)}</TextField>
        <TextField select label="Difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | "all")}>{[{ value: "all", label: "Any difficulty" }, ...["easy", "medium", "hard"].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))].map((item) => <MenuItem value={item.value} key={item.value}>{item.label}</MenuItem>)}</TextField>
        <Autocomplete multiple freeSolo options={mealTags} value={tags} onChange={(_event, value) => setTags(value)} renderInput={(params) => <TextField {...params} label="Tags (optional)" placeholder="Add a tag" />} />
        <TextField select label="How many suggestions?" value={count} onChange={(event) => setCount(Number(event.target.value))}>{[1, 3].map((number) => <MenuItem value={number} key={number}>{number} {number === 1 ? "suggestion" : "suggestions"}</MenuItem>)}</TextField>
        <Stack spacing={.2}><FormControlLabel control={<Checkbox checked={avoidRecent} onChange={(event) => setAvoidRecent(event.target.checked)} />} label={<Typography variant="body2">Exclude recently prepared</Typography>} />{avoidRecent && <TextField size="small" type="number" label="Days to avoid" value={recentDays} onChange={(event) => setRecentDays(Math.min(365, Math.max(1, Number(event.target.value) || 1)))} slotProps={{ htmlInput: { min: 1, max: 365 } }} />}</Stack>
        <FormControlLabel control={<Checkbox checked={excludeScheduled} onChange={(event) => setExcludeScheduled(event.target.checked)} />} label={<Typography variant="body2">Exclude meals already planned</Typography>} />
        <Button onClick={createSuggestions} size="large" variant="contained" startIcon={isLoading ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeRoundedIcon />} disabled={isLoading || meals.length === 0}>{isLoading ? "Gathering your meals…" : results.length ? "Generate again" : "Find me something"}</Button>
      </Stack></CardContent></Card>
      <Stack spacing={2}><Box display="flex" alignItems="flex-end" justifyContent="space-between" gap={1}><Box><Typography className="eyebrow" color="text.secondary">YOUR LITTLE SHORTLIST</Typography><Typography variant="h6" fontWeight={750}>Fresh from your kitchen</Typography></Box>{suggestedIds.size > 0 && <Button size="small" onClick={() => setSuggestedIds(new Set())}>Reset session</Button>}</Box>
        {isLoading ? <SuggestionSkeleton /> : results.length === 0 ? <Card><CardContent className="empty-state"><AutoAwesomeRoundedIcon color="primary" sx={{ fontSize: 36, mb: 1 }} /><Typography fontWeight={700}>{meals.length ? "Ready when you are" : "Add a few favourites first"}</Typography><Typography variant="body2" color="text.secondary">{meals.length ? "Pick your filters and generate a weighted suggestion." : "The randomizer chooses from your shared collection—never from sample recipes."}</Typography></CardContent></Card> : results.map((meal, index) => <Card key={meal.id} className="suggestion-card">
          {meal.image_url ? <Box className="suggestion-photo" role="img" aria-label={`${meal.name} photo`} style={{ backgroundImage: `url("${meal.image_url.replaceAll('"', "")}")` }} /> : <Box className="suggestion-photo suggestion-photo-empty"><span aria-hidden>🥗</span></Box>}
          <CardContent sx={{ p: 2.4 }}><Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}><Box><Typography className="eyebrow" color="primary.main">IDEA {index + 1}</Typography><Typography variant="h6" fontWeight={750}>{meal.name}</Typography></Box><Chip size="small" label={meal.category} /></Stack>
            <Typography color="text.secondary" variant="body2" mt={.8}>{meal.description || "One of your own tried-and-loved meals."}</Typography>
            <Stack direction="row" spacing={.8} mt={1.4} flexWrap="wrap"><Chip size="small" variant="outlined" label={meal.difficulty} />{meal.prep_time !== null && <Chip size="small" variant="outlined" icon={<ScheduleRoundedIcon />} label={`${meal.prep_time} min`} />}{meal.tags.slice(0, 2).map((tag) => <Chip key={tag} size="small" label={tag} />)}</Stack>
            {meal.ingredients.length > 0 && <Box mt={1.7}><Typography variant="caption" fontWeight={750} color="text.secondary">YOU’LL NEED</Typography><Typography variant="body2" color="text.secondary" mt={.3}>{meal.ingredients.slice(0, 3).map((ingredient) => `${ingredient.amount ? `${ingredient.amount} ` : ""}${ingredient.name}`).join(" · ")}{meal.ingredients.length > 3 ? ` · +${meal.ingredients.length - 3} more` : ""}</Typography></Box>}
            <Box display="flex" gap={.8} flexWrap="wrap" mt={2}><Button size="small" variant="outlined" startIcon={<VisibilityRoundedIcon />} onClick={() => setRecipe(meal)}>View recipe</Button><TextField type="date" size="small" label="Plan for" value={planDate} onChange={(event) => setPlanDate(event.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today } }} sx={{ width: 154 }} /><Button size="small" variant="contained" startIcon={<AddTaskRoundedIcon />} onClick={() => void addToPlanner(meal)} disabled={isBusy === `plan:${meal.id}`}>Add to plan</Button><Button size="small" color="success" startIcon={<CheckCircleRoundedIcon />} onClick={() => void markPrepared(meal)} disabled={isBusy === `cooked:${meal.id}`}>Prepared</Button></Box>
          </CardContent></Card>)}
        {results.length > 0 && <Button variant="outlined" onClick={createSuggestions} startIcon={<ReplayRoundedIcon />} disabled={isLoading}>Generate a fresh set</Button>}
        <Card sx={{ bgcolor: "#f2eee2" }}><CardContent sx={{ p: 2.2 }}><Typography fontWeight={700}>Want a whole week planned?</Typography><Typography variant="body2" color="text.secondary" mt={.4}>The weekly planner fills open breakfast and lunch slots without disturbing meals you have already chosen.</Typography><Button component={Link} href="/planner" size="small" sx={{ pl: 0, mt: .8 }}>Open weekly planner</Button></CardContent></Card>
      </Stack>
    </Box>
    <Dialog open={Boolean(recipe)} onClose={() => setRecipe(null)} fullWidth maxWidth="sm"><DialogTitle>{recipe?.name}</DialogTitle><DialogContent dividers>{recipe && <Stack spacing={2}><Box display="flex" gap={1}><Chip label={recipe.category} /><Chip label={recipe.difficulty} variant="outlined" />{recipe.prep_time !== null && <Chip label={`${recipe.prep_time} min`} variant="outlined" />}</Box>{recipe.description && <Typography>{recipe.description}</Typography>}<Typography variant="subtitle1" fontWeight={750}>Ingredients</Typography>{recipe.ingredients.length ? recipe.ingredients.map((ingredient, ingredientIndex) => <Typography key={`${ingredient.name}-${ingredientIndex}`} variant="body2">• {ingredient.amount ? `${ingredient.amount} ` : ""}{ingredient.name}</Typography>) : <Typography variant="body2" color="text.secondary">No ingredients added yet.</Typography>}<Typography variant="subtitle1" fontWeight={750}>Cooking instructions</Typography><Typography variant="body2" whiteSpace="pre-wrap">{recipe.instructions || "No instructions added yet."}</Typography>{recipe.notes && <><Typography variant="subtitle1" fontWeight={750}>Notes</Typography><Typography variant="body2">{recipe.notes}</Typography></>}</Stack>}</DialogContent><DialogActions><Button onClick={() => setRecipe(null)}>Close</Button></DialogActions></Dialog>
    {confirmation.dialog}
  </Stack>;
}
