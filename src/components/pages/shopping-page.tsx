"use client";
import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Box, Button, Card, CardContent, Checkbox, Divider, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ShoppingBasketRoundedIcon from "@mui/icons-material/ShoppingBasketRounded";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import ArrowForwardIosRoundedIcon from "@mui/icons-material/ArrowForwardIosRounded";
import { api, fetchShopping } from "@/lib/client-api";
import { useToast } from "@/components/providers";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ShoppingListSkeleton } from "@/components/loading-skeletons";
import { addDays, addWeeks, format, subWeeks } from "date-fns";
import { dateRange, mondayOf } from "@/lib/date-utils";
import type { ShoppingItem } from "@/lib/types";

const addSchema = z.object({ item_name: z.string().trim().min(1, "Add the item name.").max(160), amount: z.string().max(80), category: z.string().min(1) });
type AddItem = z.infer<typeof addSchema>;

export function ShoppingPage() {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [serverError, setServerError] = useState("");
  const [removeTarget, setRemoveTarget] = useState<ShoppingItem | null>(null);
  const [removing, setRemoving] = useState(false);
  const client = useQueryClient();
  const notify = useToast();
  const { from, to } = dateRange(weekStart);
  const query = useQuery({ queryKey: ["shopping", from, to], queryFn: () => fetchShopping(from, to) });
  const items = useMemo(() => query.data ?? [], [query.data]);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<AddItem>({ resolver: zodResolver(addSchema), defaultValues: { item_name: "", amount: "", category: "Other" } });
  const groups = useMemo(() => items.reduce<Record<string, ShoppingItem[]>>((acc, item) => { (acc[item.category || "Other"] ??= []).push(item); return acc; }, {}), [items]);
  const checkedCount = items.filter((item) => item.checked).length;
  const remaining = items.length - checkedCount;
  const invalidate = () => client.invalidateQueries({ queryKey: ["shopping"] });

  const toggle = async (item: ShoppingItem) => {
    setServerError("");
    try { await api("/api/shopping", { method: "PATCH", body: JSON.stringify({ id: item.id, shopping_list_id: item.shopping_list_id, item_name: item.item_name, amount: item.amount ?? "", category: item.category, checked: !item.checked }) }); await invalidate(); notify(item.checked ? `${item.item_name} back on the list` : `${item.item_name} checked off`); }
    catch (error) { setServerError(error instanceof Error ? error.message : "Could not update your list."); }
  };
  const remove = async (): Promise<boolean> => {
    if (!removeTarget) return false;
    setServerError(""); setRemoving(true);
    try {
      if (removeTarget.custom) await api(`/api/shopping?id=${encodeURIComponent(removeTarget.id)}`, { method: "DELETE" });
      else await api("/api/shopping", { method: "PATCH", body: JSON.stringify({ id: removeTarget.id, shopping_list_id: removeTarget.shopping_list_id, item_name: removeTarget.item_name, amount: removeTarget.amount ?? "", category: removeTarget.category, removed: true }) });
      await invalidate();
      notify(`${removeTarget.item_name} removed from the list`);
      setRemoveTarget(null);
      return true;
    } catch (error) { setServerError(error instanceof Error ? error.message : "Could not remove this item."); return false; }
    finally { setRemoving(false); }
  };
  const onAdd = async (values: AddItem) => {
    setServerError("");
    try { await api(`/api/shopping?from=${encodeURIComponent(from)}`, { method: "POST", body: JSON.stringify(values) }); reset({ item_name: "", amount: "", category: "Other" }); await invalidate(); notify(`${values.item_name} added to the list`); }
    catch (error) { setServerError(error instanceof Error ? error.message : "Could not add this item."); }
  };

  return <Stack spacing={2.5}>
    {serverError && <Alert severity="error" onClose={() => setServerError("")}>{serverError}</Alert>}
    {query.error && <Alert severity="warning">{query.error.message}. Add Supabase configuration to connect your shared shopping list.</Alert>}
    <Card><CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}><Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={2}><Box><Typography className="eyebrow" color="text.secondary">THE PLAN, ALL IN ONE PLACE</Typography><Typography variant="h5" fontWeight={750} mt={.3}>{remaining ? `${remaining} things to pick up` : "You’re all stocked up"}</Typography><Typography variant="body2" color="text.secondary" mt={.6}>{items.length ? `${checkedCount} of ${items.length} items checked off` : "Ingredients from your planned meals appear here automatically."}</Typography></Box><ShoppingBasketRoundedIcon sx={{ fontSize: 48, color: "primary.main", opacity: .85 }} /></Stack><Box display="flex" gap={1} mt={2.5} alignItems="center"><IconButton aria-label="Previous week" size="small" onClick={() => setWeekStart(subWeeks(weekStart, 1))}><ArrowBackIosNewRoundedIcon fontSize="small" /></IconButton><Typography variant="body2" fontWeight={650}>{format(weekStart, "MMM d")} – {format(addDays(weekStart, 6), "MMM d, yyyy")}</Typography><IconButton aria-label="Next week" size="small" onClick={() => setWeekStart(addWeeks(weekStart, 1))}><ArrowForwardIosRoundedIcon fontSize="small" /></IconButton><Button size="small" onClick={() => setWeekStart(mondayOf(new Date()))}>This week</Button></Box></CardContent></Card>
    <Card><CardContent sx={{ p: { xs: 2, sm: 3 } }}><Typography variant="h6" fontWeight={750} mb={2}>Add something extra</Typography><Box component="form" onSubmit={handleSubmit(onAdd)} display="grid" gridTemplateColumns={{ xs: "1fr 1fr", sm: "2fr 1fr 1fr auto" }} gap={1.2}>
      <TextField {...register("item_name")} label="Item name" placeholder="Tea bags" size="small" sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }} error={Boolean(errors.item_name)} helperText={errors.item_name?.message} />
      <TextField {...register("amount")} label="Amount" placeholder="1 box" size="small" />
      <TextField {...register("category")} select label="Category" size="small">{["Produce", "Protein", "Dairy", "Pantry", "Other"].map((category) => <MenuItem value={category} key={category}>{category}</MenuItem>)}</TextField>
      <Button type="submit" variant="contained" startIcon={<AddRoundedIcon />} disabled={isSubmitting}>Add item</Button>
    </Box></CardContent></Card>
    {query.isLoading ? <ShoppingListSkeleton /> : query.error ? <Alert severity="warning">{query.error.message}</Alert> : items.length ? <Stack spacing={2}>{Object.entries(groups).map(([category, group]) => <Card key={category}><CardContent sx={{ p: { xs: 1.7, sm: 2.4 } }}><Box display="flex" justifyContent="space-between" alignItems="center" mb={1}><Typography variant="subtitle1" fontWeight={800}>{category}</Typography><Typography variant="caption" color="text.secondary">{group.filter((item) => item.checked).length}/{group.length}</Typography></Box><Divider />{group.map((item, index) => <Box key={item.id}><Box className={`shopping-item${item.checked ? " checked" : ""}`}><Checkbox checked={item.checked} onChange={() => void toggle(item)} inputProps={{ "aria-label": `${item.checked ? "Uncheck" : "Check off"} ${item.item_name}` }} sx={{ p: .5 }} /><Box flex={1} minWidth={0}><Typography sx={{ textDecoration: item.checked ? "line-through" : "none" }} fontWeight={600}>{item.item_name}</Typography>{item.amount && <Typography variant="caption" color="text.secondary">{item.amount}</Typography>}</Box>{!item.custom && <Typography variant="caption" color="text.secondary" mr={1}>Planned meal</Typography>}<IconButton size="small" onClick={() => setRemoveTarget(item)} aria-label={`Remove ${item.item_name}`}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Box>{index < group.length - 1 && <Divider sx={{ ml: 6 }} />}</Box>)}</CardContent></Card>)}</Stack> : <Card><CardContent className="empty-state"><ShoppingBasketRoundedIcon color="primary" sx={{ fontSize: 40, mb: 1 }} /><Typography variant="h6" fontWeight={750} mb={.5}>A lighter list is a lovely thing.</Typography><Typography variant="body2" color="text.secondary">Plan a few meals for this week and the ingredients will gather here. You can add household extras, too.</Typography></CardContent></Card>}
    <Typography variant="caption" color="text.secondary" textAlign="center">Shared with everyone in your household · List reflects planned meals from {from} to {to}</Typography>
    <ConfirmDialog open={Boolean(removeTarget)} title="Remove this item?" description={removeTarget ? `“${removeTarget.item_name}” will be removed from this week’s shared shopping list.` : "This item will be removed from your list."} error={serverError || undefined} confirmLabel="Remove item" destructive busy={removing} onCancel={() => setRemoveTarget(null)} onConfirm={() => void remove()} />
  </Stack>;
}
