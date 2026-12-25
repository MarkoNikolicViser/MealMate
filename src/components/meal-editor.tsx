"use client";
import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Stack, TextField } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client-api";
import { useToast } from "@/components/providers";
import { formatIngredients, parseIngredientText, type Meal, type MealCategory } from "@/lib/types";

const editorSchema = z.object({
  name: z.string().trim().min(1, "A meal needs a name.").max(120),
  description: z.string().max(1000),
  category: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  prep_time: z.string().refine((value) => value === "" || (Number(value) >= 0 && Number(value) <= 1440), "Enter a time from 0 to 1440 minutes."),
  difficulty: z.enum(["easy", "medium", "hard"]),
  ingredients: z.string().max(6000),
  instructions: z.string().max(8000),
  notes: z.string().max(2000),
  image_url: z.union([z.literal(""), z.string().url("Enter a complete image URL.").refine((value) => {
    try { return ["http:", "https:"].includes(new URL(value).protocol); }
    catch { return false; }
  }, "Use an HTTP or HTTPS image URL.")]),
  tags: z.string().max(500),
});
type EditorForm = z.infer<typeof editorSchema>;
const emptyValues: EditorForm = { name: "", description: "", category: "lunch", prep_time: "", difficulty: "easy", ingredients: "", instructions: "", notes: "", image_url: "", tags: "" };

export function MealEditor({ open, onClose, meal }: { open: boolean; onClose: () => void; meal?: Meal | null }) {
  const [serverError, setServerError] = useState("");
  const notify = useToast();
  const client = useQueryClient();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<EditorForm>({ resolver: zodResolver(editorSchema), defaultValues: emptyValues });
  useEffect(() => {
    reset(meal ? {
      name: meal.name, description: meal.description ?? "", category: meal.category,
      prep_time: meal.prep_time === null ? "" : String(meal.prep_time), difficulty: meal.difficulty,
      ingredients: formatIngredients(meal.ingredients), instructions: meal.instructions ?? "", notes: meal.notes ?? "",
      image_url: meal.image_url ?? "", tags: meal.tags.join(", "),
    } : emptyValues);
  }, [meal, open, reset]);

  const closeEditor = () => { setServerError(""); onClose(); };

  const onSubmit = async (values: EditorForm) => {
    setServerError("");
    const payload = {
      ...values,
      prep_time: values.prep_time === "" ? null : Number(values.prep_time),
      ingredients: parseIngredientText(values.ingredients),
      tags: values.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    };
    try {
      await api<Meal>(meal ? `/api/meals/${meal.id}` : "/api/meals", { method: meal ? "PATCH" : "POST", body: JSON.stringify(payload) });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["meals"] }),
        client.invalidateQueries({ queryKey: ["plans"] }),
        client.invalidateQueries({ queryKey: ["shopping"] }),
      ]);
      notify(meal ? "Recipe updated" : "Recipe added to your collection");
      closeEditor();
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Could not save the meal.");
    }
  };

  const field = (name: keyof EditorForm, label: string, multiline = false, rows = 3) => <TextField {...register(name)} label={label} fullWidth multiline={multiline} minRows={multiline ? rows : undefined} error={Boolean(errors[name])} helperText={errors[name]?.message} />;
  return <Dialog open={open} onClose={closeEditor} fullWidth maxWidth="md" scroll="paper"><DialogTitle>{meal ? "Edit meal" : "Add a meal"}</DialogTitle>
    <form onSubmit={handleSubmit(onSubmit)}><DialogContent dividers><Stack spacing={2.2}>
      {serverError && <Alert severity="error">{serverError}</Alert>}
      <Grid container spacing={2}><Grid size={{ xs: 12, sm: 7 }}>{field("name", "Meal name *")}</Grid><Grid size={{ xs: 12, sm: 5 }}><TextField {...register("category")} select fullWidth label="Category">{(["breakfast", "lunch", "dinner", "snack"] as MealCategory[]).map((category) => <MenuItem value={category} key={category}>{category[0].toUpperCase() + category.slice(1)}</MenuItem>)}</TextField></Grid></Grid>
      {field("description", "A short description", true, 2)}
      <Grid container spacing={2}><Grid size={{ xs: 12, sm: 4 }}><TextField {...register("prep_time")} type="number" label="Prep time (minutes)" fullWidth error={Boolean(errors.prep_time)} helperText={errors.prep_time?.message ?? "Leave blank if you’re not sure"} slotProps={{ htmlInput: { min: 0, max: 1440 } }} /></Grid><Grid size={{ xs: 12, sm: 4 }}><TextField {...register("difficulty")} select fullWidth label="Difficulty">{["easy", "medium", "hard"].map((level) => <MenuItem value={level} key={level}>{level[0].toUpperCase() + level.slice(1)}</MenuItem>)}</TextField></Grid><Grid size={{ xs: 12, sm: 4 }}>{field("image_url", "Image URL")}</Grid></Grid>
      {field("ingredients", "Ingredients", true, 5)}
      {field("instructions", "Cooking instructions", true, 5)}
      {field("notes", "Notes for next time", true, 2)}
      {field("tags", "Tags (comma separated)")}
    </Stack></DialogContent><DialogActions sx={{ p: 2.5 }}><Button onClick={closeEditor} color="inherit">Cancel</Button><Button type="submit" variant="contained" disabled={isSubmitting}>{isSubmitting ? "Saving…" : meal ? "Save changes" : "Add to my meals"}</Button></DialogActions></form>
  </Dialog>;
}
