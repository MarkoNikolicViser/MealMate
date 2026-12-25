"use client";
import { useMemo, useState } from "react";
import { addWeeks, format, isToday, subWeeks } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardRowsSkeleton, PlannerWeekSkeleton } from "@/components/loading-skeletons";
import { Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from "@mui/material";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import ArrowForwardIosRoundedIcon from "@mui/icons-material/ArrowForwardIosRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ShuffleRoundedIcon from "@mui/icons-material/ShuffleRounded";
import { api, fetchCookingHistory, fetchMeals, fetchPlans } from "@/lib/client-api";
import { useToast } from "@/components/providers";
import { dateKey, mondayOf, weekDates } from "@/lib/date-utils";
import { selectWeightedMeals } from "@/lib/meal-selection";
import { useConfirmation } from "@/lib/use-confirmation";
import type { Meal, MealSlot, PlannedMeal } from "@/lib/types";

const slots: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
interface DraftEntry { planned_date: string; slot: MealSlot; meal_id: string; meal: Meal }

export function PlannerPage() {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [picker, setPicker] = useState<{ date: string; slot: MealSlot; planned?: PlannedMeal } | null>(null);
  const [preview, setPreview] = useState<DraftEntry[] | null>(null);
  const [includeExtras, setIncludeExtras] = useState(false);
  const [maxPrepTime, setMaxPrepTime] = useState("any");
  const [recentDays, setRecentDays] = useState(14);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const client = useQueryClient();
  const notify = useToast();
  const confirmation = useConfirmation(errorText || undefined);
  const week = useMemo(() => weekDates(weekStart), [weekStart]);
  const from = dateKey(week[0]);
  const to = dateKey(week[6]);
  const selectedDay = week.find((date) => dateKey(date) === selectedDate) ?? week[0];
  const plansQuery = useQuery({ queryKey: ["plans", from, to], queryFn: () => fetchPlans(from, to) });
  const mealsQuery = useQuery({ queryKey: ["meals"], queryFn: () => fetchMeals() });
  const historyQuery = useQuery({ queryKey: ["history"], queryFn: fetchCookingHistory });
  const plans = plansQuery.data ?? [];
  const meals = mealsQuery.data ?? [];
  const history = historyQuery.data ?? [];
  const getPlan = (date: string, slot: MealSlot) => plans.find((plan) => plan.planned_date === date && plan.slot === slot);
  const goToWeek = (start: Date) => { setWeekStart(start); setSelectedDate(dateKey(start)); };
  const goToCurrentWeek = () => { const current = new Date(); goToWeek(mondayOf(current)); setSelectedDate(dateKey(current)); };
  const invalidate = async () => Promise.all([client.invalidateQueries({ queryKey: ["plans"] }), client.invalidateQueries({ queryKey: ["shopping"] })]);

  const saveEntry = async (date: string, slot: MealSlot, mealId: string | null): Promise<boolean> => {
    setBusy(true); setErrorText("");
    try {
      await api("/api/plans", { method: "POST", body: JSON.stringify({ planned_date: date, slot, meal_id: mealId }) });
      await invalidate();
      notify(mealId ? "Weekly plan updated" : "Meal removed from the plan");
      return true;
    } catch (error) { setErrorText(error instanceof Error ? error.message : "Could not update your planner."); return false; }
    finally { setBusy(false); }
  };

  const randomMeal = (slot: MealSlot, used: ReadonlySet<string>) => {
    return selectWeightedMeals(meals, history, {
      category: slot,
      maxPrepTimeMinutes: maxPrepTime === "any" ? null : Number(maxPrepTime),
      excludeRecentlyPreparedDays: recentDays > 0 ? recentDays : null,
      excludeMealIds: used,
      count: 1,
      today: dateKey(new Date()),
    })[0];
  };

  const generateWeek = () => {
    setErrorText("");
    const used = new Set(plans.map((plan) => plan.meal_id));
    const entries: DraftEntry[] = [];
    const includedSlots = includeExtras ? slots : ["breakfast", "lunch"] as MealSlot[];
    for (const date of week) for (const slot of includedSlots) {
      if (getPlan(dateKey(date), slot)) continue;
      const meal = randomMeal(slot, used);
      if (meal) { used.add(meal.id); entries.push({ planned_date: dateKey(date), slot, meal_id: meal.id, meal }); }
    }
    if (!entries.length) { setErrorText("There are no empty slots with a meal that fits the current time and recent-cooking filters. Raise the time limit, shorten the recent window, add favourites, or enable dinner and snacks."); return; }
    const openSlots = week.reduce((total, date) => total + includedSlots.filter((slot) => !getPlan(dateKey(date), slot)).length, 0);
    if (entries.length < openSlots) setErrorText(`${openSlots - entries.length} open slots could not be filled without repeating meals. Raise the time limit, shorten the recent window, or add more recipes.`);
    setPreview(entries);
  };

  const regenerateSlot = async (date: string, slot: MealSlot, confirmed = false): Promise<boolean> => {
    const existing = getPlan(date, slot);
    if (existing && !confirmed) {
      confirmation.ask({ title: "Replace this planned meal?", description: `${existing.meal?.name ?? "The current meal"} will be replaced with a new ${slot} idea.`, confirmLabel: "Choose another meal", action: () => regenerateSlot(date, slot, true) });
      return false;
    }
    const used = new Set(plans.map((plan) => plan.meal_id));
    const meal = randomMeal(slot, used);
    if (!meal) { setErrorText(`No unused ${slot} meal fits the current time and recent-cooking filters. Try relaxing those filters.`); return false; }
    return saveEntry(date, slot, meal.id);
  };

  const regenerateDay = async (date: string, confirmed = false): Promise<boolean> => {
    const daySlots = includeExtras ? slots : ["breakfast", "lunch"] as MealSlot[];
    const populated = daySlots.filter((slot) => getPlan(date, slot));
    if (populated.length && !confirmed) {
      confirmation.ask({ title: "Regenerate this day?", description: "Meals already selected in the included slots will be replaced. Meals in other slots will stay as they are.", confirmLabel: "Regenerate day", action: () => regenerateDay(date, true) });
      return false;
    }
    setBusy(true); setErrorText("");
    try {
      const used = new Set(plans.map((plan) => plan.meal_id));
      const entries = daySlots.flatMap((slot) => {
        const meal = randomMeal(slot, used);
        if (!meal) return [];
        used.add(meal.id);
        return [{ planned_date: date, slot, meal_id: meal.id, household_id: "", meal }];
      });
      if (!entries.length) { setErrorText("No distinct meal fits the current time and recent-cooking filters for this day."); return false; }
      await api("/api/plans/bulk", { method: "POST", body: JSON.stringify({ entries: entries.map(({ planned_date, slot, meal_id }) => ({ planned_date, slot, meal_id })), replaceExisting: populated.length > 0 }) });
      await invalidate();
      notify("Fresh meals added to your planner");
      if (entries.length < daySlots.length) setErrorText("Some slots were left unchanged because no distinct meal matched the current filters.");
      return true;
    } catch (error) { setErrorText(error instanceof Error ? error.message : "Could not regenerate the day."); return false; }
    finally { setBusy(false); }
  };

  const confirmRemove = (date: string, slot: MealSlot, mealName: string) => confirmation.ask({
    title: "Remove this planned meal?",
    description: `${mealName} will be removed from ${format(new Date(`${date}T12:00:00`), "EEEE, MMM d")} · ${slot}.`,
    confirmLabel: "Remove meal",
    destructive: true,
    action: () => saveEntry(date, slot, null),
  });

  const regeneratePreviewSlot = (date: string, slot: MealSlot) => {
    if (!preview) return;
    const used = new Set([...plans.map((plan) => plan.meal_id), ...preview.filter((entry) => entry.planned_date !== date || entry.slot !== slot).map((entry) => entry.meal_id)]);
    const meal = randomMeal(slot, used);
    if (!meal) { setErrorText(`No unused ${slot} meal fits the current filters.`); return; }
    setPreview((current) => current?.map((entry) => entry.planned_date === date && entry.slot === slot ? { ...entry, meal_id: meal.id, meal } : entry) ?? null);
    setErrorText("");
  };

  const savePreview = async () => {
    if (!preview?.length) return;
    setBusy(true); setErrorText("");
    try {
      await api("/api/plans/bulk", { method: "POST", body: JSON.stringify({ entries: preview.map(({ planned_date, slot, meal_id }) => ({ planned_date, slot, meal_id })) }) });
      await invalidate(); setPreview(null);
      notify("Your generated week is saved");
    } catch (error) { setErrorText(error instanceof Error ? error.message : "Could not save the weekly plan."); }
    finally { setBusy(false); }
  };

  return <Stack spacing={2.5}>
    {(errorText || plansQuery.error || mealsQuery.error || historyQuery.error) && <Alert severity="warning" onClose={() => setErrorText("")}>{errorText || (plansQuery.error instanceof Error ? plansQuery.error.message : mealsQuery.error instanceof Error ? mealsQuery.error.message : historyQuery.error instanceof Error ? historyQuery.error.message : "Could not load the planner.")}</Alert>}
    <Card><CardContent sx={{ p: { xs: 1.8, sm: 2.5 } }}><Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={2}><Stack direction="row" alignItems="center" gap={1.4}><IconButton aria-label="Previous week" onClick={() => goToWeek(subWeeks(weekStart, 1))}><ArrowBackIosNewRoundedIcon fontSize="small" /></IconButton><Box><Typography variant="h6" fontWeight={750}>{format(week[0], "MMM d")} – {format(week[6], "MMM d, yyyy")}</Typography><Typography variant="caption" color="text.secondary">A gentle plan for the week, one meal at a time.</Typography></Box><IconButton aria-label="Next week" onClick={() => goToWeek(addWeeks(weekStart, 1))}><ArrowForwardIosRoundedIcon fontSize="small" /></IconButton><Button size="small" onClick={goToCurrentWeek}>Today</Button></Stack><Stack direction="row" gap={1} flexWrap="wrap"><Button variant="outlined" startIcon={<AutoAwesomeRoundedIcon />} onClick={generateWeek} disabled={mealsQuery.isLoading || historyQuery.isLoading || plansQuery.isLoading || busy}>Build a week</Button><Button variant="contained" startIcon={<ShuffleRoundedIcon />} onClick={() => void regenerateDay(dateKey(week.find((date) => isToday(date)) ?? week[0]))} disabled={mealsQuery.isLoading || historyQuery.isLoading || plansQuery.isLoading || busy}>Surprise a day</Button></Stack></Stack></CardContent></Card>
    <Stack direction={{ xs: "column", sm: "row" }} gap={1.5} alignItems={{ sm: "center" }}>
      <FormControlLabel control={<Checkbox checked={includeExtras} onChange={(event) => setIncludeExtras(event.target.checked)} />} label={<Typography variant="body2" color="text.secondary">Include dinner and snack slots</Typography>} />
      <TextField select size="small" label="Max prep time" value={maxPrepTime} onChange={(event) => setMaxPrepTime(event.target.value)} sx={{ minWidth: 170 }}>{[{ value: "any", label: "Any time" }, ...[15, 30, 45, 60].map((minutes) => ({ value: String(minutes), label: `${minutes} minutes` }))].map((option) => <MenuItem value={option.value} key={option.value}>{option.label}</MenuItem>)}</TextField>
      <TextField type="number" size="small" label="Skip meals cooked in last (days)" value={recentDays} onChange={(event) => setRecentDays(Math.min(365, Math.max(0, Number(event.target.value) || 0)))} slotProps={{ htmlInput: { min: 0, max: 365 } }} sx={{ width: { xs: "100%", sm: 215 } }} />
    </Stack>
    {plansQuery.isLoading || mealsQuery.isLoading || historyQuery.isLoading ? <PlannerWeekSkeleton /> : <Box className="planner-week">{week.map((date) => { const key = dateKey(date); return <Card className="planner-day" key={key} variant="outlined" sx={{ borderColor: isToday(date) ? "primary.main" : "divider", background: isToday(date) ? "#f8faf5" : "background.paper" }}><Box display="flex" justifyContent="space-between" alignItems="center"><Box><Typography variant="overline" color="text.secondary" fontWeight={800}>{format(date, "EEE")}</Typography><Typography variant="h6" fontWeight={800} lineHeight={1}>{format(date, "d")}</Typography></Box><Tooltip title="Regenerate this day"><span><IconButton size="small" aria-label={`Regenerate ${format(date, "EEEE")}`} onClick={() => void regenerateDay(key)} disabled={busy}><ShuffleRoundedIcon fontSize="small" /></IconButton></span></Tooltip></Box>{slots.map((slot) => { const planned = getPlan(key, slot); return <Box className="planner-slot" key={slot}><Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="overline" color="text.secondary" fontSize={9} fontWeight={800}>{slot}</Typography>{planned && <><Tooltip title="Regenerate meal"><IconButton size="small" aria-label={`Regenerate ${planned.meal?.name}`} onClick={() => void regenerateSlot(key, slot)} disabled={busy}><ShuffleRoundedIcon sx={{ fontSize: 15 }} /></IconButton></Tooltip><Tooltip title="Remove from planner"><IconButton size="small" aria-label={`Remove ${planned.meal?.name}`} onClick={() => confirmRemove(key, slot, planned.meal?.name ?? "This meal")} disabled={busy}><DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} /></IconButton></Tooltip></>}</Stack>{planned ? <><Typography fontWeight={700} fontSize={12.5} lineHeight={1.3} mb={.6}>{planned.meal?.name}</Typography><Button size="small" onClick={() => setPicker({ date: key, slot, planned })} sx={{ minHeight: 25, px: .5, fontSize: 11 }}>Replace</Button></> : <Stack direction="row" justifyContent="space-between" alignItems="center"><Button size="small" startIcon={<AddRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => setPicker({ date: key, slot })} sx={{ minHeight: 26, px: .3, fontSize: 11 }}>Add</Button><Tooltip title="Random meal"><IconButton size="small" aria-label={`Random ${slot}`} onClick={() => void regenerateSlot(key, slot)} disabled={busy}><AutoAwesomeRoundedIcon sx={{ fontSize: 15 }} /></IconButton></Tooltip></Stack>}</Box>; })}</Card>; })}</Box>}
    <Box className="planner-mobile">
      {plansQuery.isLoading || mealsQuery.isLoading || historyQuery.isLoading ? <DashboardRowsSkeleton rows={4} /> : <>
        <ToggleButtonGroup exclusive value={dateKey(selectedDay)} onChange={(_event, value: string | null) => value && setSelectedDate(value)} className="planner-day-selector" aria-label="Choose a day in this week">
          {week.map((date) => <ToggleButton key={dateKey(date)} value={dateKey(date)} aria-label={format(date, "EEEE, MMMM d")}><Box><Typography variant="caption" display="block" fontWeight={700}>{format(date, "EEE")}</Typography><Typography variant="subtitle2">{format(date, "d")}</Typography></Box></ToggleButton>)}
        </ToggleButtonGroup>
        <Typography variant="h6" fontWeight={750} mt={2} mb={1.2}>{format(selectedDay, "EEEE, MMMM d")}</Typography>
        <Stack spacing={1.2}>{slots.map((slot) => {
          const date = dateKey(selectedDay);
          const planned = getPlan(date, slot);
          return <Card key={slot} className="mobile-planner-meal"><CardContent sx={{ p: 2.1 }}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={.8}><Typography className="eyebrow" color="text.secondary">{slot}</Typography>{planned && <Chip size="small" variant="outlined" label={planned.meal?.difficulty ?? slot} />}</Box>
            {planned ? <><Typography variant="h6" fontWeight={750}>{planned.meal?.name}</Typography><Typography variant="body2" color="text.secondary" mt={.4}>{planned.meal?.prep_time ? `${planned.meal.prep_time} minutes · ` : ""}{planned.meal?.description || "A good one for the week."}</Typography><Stack direction="row" spacing={.7} flexWrap="wrap" mt={1.6}><Button size="small" variant="outlined" onClick={() => setPicker({ date, slot, planned })}>Replace</Button><Button size="small" startIcon={<ShuffleRoundedIcon />} onClick={() => void regenerateSlot(date, slot)}>Regenerate</Button><Button size="small" color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => confirmRemove(date, slot, planned.meal?.name ?? "This meal")}>Remove</Button></Stack></> : <><Typography variant="body2" color="text.secondary">Nothing planned for {slot} yet.</Typography><Stack direction="row" spacing={.7} mt={1.3}><Button size="small" startIcon={<AddRoundedIcon />} onClick={() => setPicker({ date, slot })}>Choose a meal</Button><Button size="small" startIcon={<AutoAwesomeRoundedIcon />} onClick={() => void regenerateSlot(date, slot)}>Surprise me</Button></Stack></>}
          </CardContent></Card>;
        })}</Stack>
      </>}
    </Box>
    {confirmation.dialog}
    <MealPicker key={picker ? `${picker.date}-${picker.slot}` : "closed"} open={Boolean(picker)} picker={picker} meals={meals} onClose={() => setPicker(null)} onSave={async (date, slot, mealId) => {
      if (picker?.planned) {
        confirmation.ask({ title: "Replace this planned meal?", description: `${picker.planned.meal?.name ?? "The current meal"} will be replaced with your selection.`, confirmLabel: "Replace meal", action: async () => { const saved = await saveEntry(date, slot, mealId); if (saved) setPicker(null); return saved; } });
        return;
      }
      if (await saveEntry(date, slot, mealId)) setPicker(null);
    }} />
    <Dialog open={Boolean(preview)} onClose={() => !busy && setPreview(null)} fullWidth maxWidth="md"><DialogTitle>Your week, before it’s set</DialogTitle><DialogContent dividers><Typography color="text.secondary" variant="body2" mb={2}>We’ve filled open slots only. Anything you already chose stays put.</Typography>{preview && <Box className="planner-week" sx={{ gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", overflow: "visible" }}>{week.map((date) => { const key = dateKey(date); const entries = preview.filter((entry) => entry.planned_date === key); return <Card key={key} variant="outlined" sx={{ p: 1.5 }}><Typography fontWeight={800} mb={1}>{format(date, "EEEE")}</Typography>{slots.map((slot) => { const entry = entries.find((item) => item.slot === slot); const current = getPlan(key, slot); if (!entry && !current) return null; return <Box key={slot} display="flex" alignItems="center" gap={.3} mb={.6}><Typography variant="caption" color={entry ? "text.primary" : "text.secondary"} flex={1}><strong>{slot[0].toUpperCase() + slot.slice(1)}:</strong> {entry?.meal.name ?? `${current?.meal?.name} · kept`}</Typography>{entry && <Tooltip title="Choose a different suggestion"><IconButton size="small" aria-label={`Regenerate ${slot} on ${format(date, "EEEE")}`} onClick={() => regeneratePreviewSlot(key, slot)}><ShuffleRoundedIcon sx={{ fontSize: 14 }} /></IconButton></Tooltip>}</Box>; })}</Card>; })}</Box>}{!preview?.length && <Typography>No available meal slots found.</Typography>}</DialogContent><DialogActions sx={{ p: 2 }}><Button onClick={() => setPreview(null)} disabled={busy}>Keep planning</Button><Button variant="contained" onClick={() => void savePreview()} disabled={busy}>{busy ? "Saving…" : `Save ${preview?.length ?? 0} new meals`}</Button></DialogActions></Dialog>
  </Stack>;
}

function MealPicker({ open, picker, meals, onClose, onSave }: { open: boolean; picker: { date: string; slot: MealSlot; planned?: PlannedMeal } | null; meals: Meal[]; onClose: () => void; onSave: (date: string, slot: MealSlot, id: string) => Promise<void | boolean> }) {
  const [mealId, setMealId] = useState("");
  const options = meals.filter((meal) => meal.category === picker?.slot);
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs"><DialogTitle>{picker?.planned ? "Choose a replacement" : "Add a meal"}</DialogTitle><DialogContent><Typography variant="body2" color="text.secondary" mb={2}>{picker && format(new Date(`${picker.date}T12:00:00`), "EEEE, MMMM d")} · {picker?.slot}</Typography>{options.length ? <TextField select fullWidth label="Choose from your meals" value={mealId} onChange={(event) => setMealId(event.target.value)}>{options.map((meal) => <MenuItem key={meal.id} value={meal.id}>{meal.name}{meal.prep_time !== null ? ` · ${meal.prep_time} min` : ""}</MenuItem>)}</TextField> : <Alert severity="info">There aren’t any {picker?.slot} meals in your collection yet.</Alert>}</DialogContent><DialogActions><Button onClick={onClose}>Cancel</Button><Button variant="contained" disabled={!mealId} onClick={() => picker && void onSave(picker.date, picker.slot, mealId)}>Add to week</Button></DialogActions></Dialog>;
}
