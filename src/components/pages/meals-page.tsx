"use client";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Box, Button, Card, CardContent, Chip, IconButton, MenuItem, Stack, TextField, Typography, Dialog, DialogTitle, DialogContent, DialogActions, Divider } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import RestaurantRoundedIcon from "@mui/icons-material/RestaurantRounded";
import FavoriteRoundedIcon from "@mui/icons-material/FavoriteRounded";
import FavoriteBorderRoundedIcon from "@mui/icons-material/FavoriteBorderRounded";
import { useDebounce } from "@/lib/use-debounce";
import { api, fetchMeals, type MealFilters } from "@/lib/client-api";
import { MealEditor } from "@/components/meal-editor";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MealGridSkeleton } from "@/components/loading-skeletons";
import { useToast } from "@/components/providers";
import type { Meal } from "@/lib/types";

const categoryOptions = ["all", "breakfast", "lunch", "dinner", "snack"];
const difficultyTone = (value: string): "success" | "warning" | "error" => value === "easy" ? "success" : value === "medium" ? "warning" : "error";

export function MealsPage({ onAddMeal }: { onAddMeal: () => void }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<MealFilters["category"]>("all");
  const [difficulty, setDifficulty] = useState<MealFilters["difficulty"]>("all");
  const [sort, setSort] = useState<MealFilters["sort"]>("recent");
  const [editMeal, setEditMeal] = useState<Meal | null>(null);
  const [detailMeal, setDetailMeal] = useState<Meal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Meal | null>(null);
  const [favoriteBusy, setFavoriteBusy] = useState<Set<string>>(() => new Set());
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const client = useQueryClient();
  const notify = useToast();
  const filters = useMemo<MealFilters>(() => ({ search: debouncedSearch, category, difficulty, sort }), [debouncedSearch, category, difficulty, sort]);
  const mealsQuery = useQuery({ queryKey: ["meals", filters], queryFn: () => fetchMeals(filters) });
  const meals = mealsQuery.data ?? [];
  const deleteMeal = async (): Promise<boolean> => {
    if (!deleteTarget) return false;
    setDeleteError(""); setDeleting(true);
    try {
      await api(`/api/meals/${deleteTarget.id}`, { method: "DELETE" });
      await Promise.all([client.invalidateQueries({ queryKey: ["meals"] }), client.invalidateQueries({ queryKey: ["plans"] }), client.invalidateQueries({ queryKey: ["shopping"] }), client.invalidateQueries({ queryKey: ["history"] })]);
      notify(`${deleteTarget.name} removed from your collection`);
      setDeleteTarget(null);
      return true;
    } catch (error) { setDeleteError(error instanceof Error ? error.message : "Could not remove this meal."); return false; }
    finally { setDeleting(false); }
  };
  const toggleFavorite = async (meal: Meal) => {
    setDeleteError(""); setFavoriteBusy((current) => new Set(current).add(meal.id));
    try {
      await api(`/api/meals/${meal.id}/favorite`, { method: "PATCH", body: JSON.stringify({ is_favorite: !meal.is_favorite }) });
      await client.invalidateQueries({ queryKey: ["meals"] });
      notify(meal.is_favorite ? "Removed from favorites" : "Saved to your favorites");
    } catch (error) { setDeleteError(error instanceof Error ? error.message : "Could not update favorite."); }
    finally { setFavoriteBusy((current) => { const next = new Set(current); next.delete(meal.id); return next; }); }
  };
  return <Stack spacing={2.5}>
    <Box className="section-heading"><Box><Typography color="text.secondary">A shared collection for everyday favourites.</Typography><Typography variant="body2" color="text.secondary" mt={.5}>{mealsQuery.isLoading ? "Gathering your recipes…" : `${meals.length} ${meals.length === 1 ? "meal" : "meals"} in your collection`}</Typography></Box><Button variant="contained" startIcon={<AddRoundedIcon />} onClick={onAddMeal}>Add a meal</Button></Box>
    {deleteError && <Alert severity="error">{deleteError}</Alert>}
    <Box className="filter-bar"><TextField className="filter-search" placeholder="Search your meals…" value={search} onChange={(event) => setSearch(event.target.value)} InputProps={{ startAdornment: <SearchRoundedIcon sx={{ mr: 1, color: "text.secondary" }} /> }} size="small" />
      <TextField select size="small" label="Category" value={category} onChange={(event) => setCategory(event.target.value as MealFilters["category"])} sx={{ minWidth: 145 }}>{categoryOptions.map((option) => <MenuItem key={option} value={option}>{option === "all" ? "All categories" : option[0].toUpperCase() + option.slice(1)}</MenuItem>)}</TextField>
      <TextField select size="small" label="Difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value as MealFilters["difficulty"])} sx={{ minWidth: 130 }}>{["all", "easy", "medium", "hard"].map((option) => <MenuItem key={option} value={option}>{option === "all" ? "Any difficulty" : option[0].toUpperCase() + option.slice(1)}</MenuItem>)}</TextField>
      <TextField select size="small" label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as MealFilters["sort"])} sx={{ minWidth: 130 }}>{[{ value: "recent", label: "Recently added" }, { value: "oldest", label: "Oldest first" }, { value: "name", label: "Name A–Z" }].map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}</TextField>
    </Box>
    {mealsQuery.isLoading ? <MealGridSkeleton count={6} /> : mealsQuery.error ? <Alert severity="warning">{mealsQuery.error.message}. Add Supabase configuration to connect your shared collection.</Alert> : meals.length ? <Box className="meal-grid">{meals.map((meal) => <Card key={meal.id} className="meal-card"><Box className="meal-card-photo" style={meal.image_url ? { backgroundImage: `url("${meal.image_url.replaceAll('"', "")}")` } : undefined} onClick={() => setDetailMeal(meal)} role="button" tabIndex={0} aria-label={`View ${meal.name}`} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setDetailMeal(meal); } }}><IconButton aria-label={meal.is_favorite ? `Remove ${meal.name} from favorites` : `Add ${meal.name} to favorites`} onClick={(event) => { event.stopPropagation(); void toggleFavorite(meal); }} disabled={favoriteBusy.has(meal.id)} sx={{ position: "absolute", top: 9, right: 9, zIndex: 2, bgcolor: "#fffefaeb", color: meal.is_favorite ? "#c56e5a" : "text.secondary", "&:hover": { bgcolor: "#fffefa" } }}>{meal.is_favorite ? <FavoriteRoundedIcon /> : <FavoriteBorderRoundedIcon />}</IconButton><Box sx={{ position: "absolute", left: 12, bottom: 10, zIndex: 1 }}><Chip size="small" label={meal.category} sx={{ bgcolor: "#fffefa", color: "text.primary" }} /></Box>{!meal.image_url && <Box className="meal-photo-art" aria-hidden>{meal.category === "breakfast" ? "🍳" : meal.category === "lunch" ? "🥗" : meal.category === "dinner" ? "🍲" : "🍓"}</Box>}</Box><CardContent className="meal-card-body"><Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={1}><Box onClick={() => setDetailMeal(meal)} sx={{ cursor: "pointer", flex: 1 }}><Typography variant="h6" fontWeight={750} lineHeight={1.25}>{meal.name}</Typography><Typography variant="body2" color="text.secondary" mt={.7} sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 40 }}>{meal.description || "Ready for another day at the table."}</Typography></Box><Box><IconButton size="small" aria-label={`Edit ${meal.name}`} onClick={() => setEditMeal(meal)}><EditRoundedIcon fontSize="small" /></IconButton><IconButton size="small" aria-label={`Delete ${meal.name}`} onClick={() => setDeleteTarget(meal)}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Box></Box><Stack direction="row" spacing={1} alignItems="center" mt={2}><Chip size="small" color={difficultyTone(meal.difficulty)} variant="outlined" label={meal.difficulty} />{meal.prep_time !== null && <Typography variant="caption" color="text.secondary" display="flex" alignItems="center" gap={.4}><ScheduleRoundedIcon sx={{ fontSize: 15 }} />{meal.prep_time} min</Typography>}</Stack><Stack direction="row" spacing={.6} mt={1.3} flexWrap="wrap">{meal.tags.slice(0, 3).map((tag) => <Chip key={tag} label={tag} size="small" sx={{ bgcolor: "#f4f3ec", fontSize: 10 }} />)}</Stack></CardContent></Card>)}</Box> : <Card><CardContent className="empty-state"><RestaurantRoundedIcon color="primary" sx={{ fontSize: 38, mb: 1 }} /><Typography variant="h6" fontWeight={750} mb={.6}>{search || category !== "all" || difficulty !== "all" ? "No meals match just yet" : "A good collection starts with one"}</Typography><Typography color="text.secondary" variant="body2" mb={2}>{search || category !== "all" || difficulty !== "all" ? "Try changing your search or filters." : "Add the meals you both love, and make choosing what to cook a little easier."}</Typography>{search || category !== "all" || difficulty !== "all" ? <Button onClick={() => { setSearch(""); setCategory("all"); setDifficulty("all"); }}>Clear filters</Button> : <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={onAddMeal}>Add your first meal</Button>}</CardContent></Card>}
    <MealEditor open={Boolean(editMeal)} meal={editMeal} onClose={() => setEditMeal(null)} />
    <ConfirmDialog open={Boolean(deleteTarget)} title="Remove this recipe?" description={deleteTarget ? `“${deleteTarget.name}” will be removed from your collection and planner slots. Cooking-history snapshots are kept.` : "This recipe will be removed."} error={deleteError || undefined} confirmLabel="Remove recipe" destructive busy={deleting} onCancel={() => setDeleteTarget(null)} onConfirm={() => void deleteMeal()} />
    <Dialog open={Boolean(detailMeal)} onClose={() => setDetailMeal(null)} fullWidth maxWidth="sm"><DialogTitle>{detailMeal?.name}</DialogTitle><DialogContent dividers>{detailMeal && <Stack spacing={2}><Box display="flex" gap={1}><Chip label={detailMeal.category} /><Chip label={detailMeal.difficulty} variant="outlined" />{detailMeal.prep_time !== null && <Chip icon={<ScheduleRoundedIcon />} label={`${detailMeal.prep_time} min`} variant="outlined" />}</Box>{detailMeal.description && <Typography>{detailMeal.description}</Typography>}<Divider /><Typography variant="subtitle1" fontWeight={750}>Ingredients</Typography>{detailMeal.ingredients.length ? detailMeal.ingredients.map((ingredient, index) => <Typography key={`${ingredient.name}-${index}`} variant="body2">• {ingredient.amount ? `${ingredient.amount} ` : ""}{ingredient.name}</Typography>) : <Typography variant="body2" color="text.secondary">No ingredients added yet.</Typography>}<Typography variant="subtitle1" fontWeight={750}>Cooking instructions</Typography><Typography variant="body2" whiteSpace="pre-wrap">{detailMeal.instructions || "No instructions added yet."}</Typography>{detailMeal.notes && <><Typography variant="subtitle1" fontWeight={750}>Notes</Typography><Typography variant="body2">{detailMeal.notes}</Typography></>}</Stack>}</DialogContent><DialogActions><Button onClick={() => setDetailMeal(null)}>Close</Button>{detailMeal && <Button onClick={() => { setEditMeal(detailMeal); setDetailMeal(null); }}>Edit meal</Button>}</DialogActions></Dialog>
  </Stack>;
}
