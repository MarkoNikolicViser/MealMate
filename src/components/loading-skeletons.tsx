"use client";
import { Box, Card, CardContent, Skeleton, Stack } from "@mui/material";

export function MealGridSkeleton({ count = 6 }: { count?: number }) {
  return <Box className="meal-grid" aria-label="Loading recipes" role="status">{Array.from({ length: count }, (_, index) => <Card key={index} className="meal-card"><Skeleton variant="rectangular" height={136} animation="wave" /><CardContent className="meal-card-body"><Skeleton width="62%" height={30} /><Skeleton width="92%" /><Skeleton width="76%" /><Stack direction="row" spacing={1} mt={1.5}><Skeleton width={72} height={28} variant="rounded" /><Skeleton width={82} height={28} variant="rounded" /></Stack></CardContent></Card>)}</Box>;
}

export function DashboardRowsSkeleton({ rows = 2 }: { rows?: number }) {
  return <Stack spacing={1.2} role="status" aria-label="Loading meals">{Array.from({ length: rows }, (_, index) => <Stack key={index} direction="row" alignItems="center" gap={1.5} py={.7}><Skeleton variant="rounded" width={40} height={40} /><Box flex={1}><Skeleton width="56%" /><Skeleton width="36%" /></Box><Skeleton width={54} height={24} variant="rounded" /></Stack>)}</Stack>;
}

export function SuggestionSkeleton() {
  return <Stack spacing={1.5} role="status" aria-label="Finding a meal"><Card><Skeleton variant="rectangular" height={145} animation="wave" /><CardContent><Skeleton width="58%" height={32} /><Skeleton width="92%" /><Skeleton width="42%" /><Stack direction="row" spacing={1} mt={1.5}><Skeleton width={78} height={28} variant="rounded" /><Skeleton width={92} height={28} variant="rounded" /></Stack></CardContent></Card></Stack>;
}

export function PlannerWeekSkeleton() {
  return <Box className="planner-week" aria-label="Loading weekly plan" role="status">{Array.from({ length: 7 }, (_, day) => <Card key={day} className="planner-day"><Skeleton width="48%" /><Skeleton width="24%" height={34} />{Array.from({ length: 2 }, (_, slot) => <Box className="planner-slot" key={slot}><Skeleton width="45%" /><Skeleton width="80%" /></Box>)}</Card>)}</Box>;
}

export function ShoppingListSkeleton() {
  return <Stack spacing={2} role="status" aria-label="Loading shopping list">{Array.from({ length: 3 }, (_, group) => <Card key={group}><CardContent><Skeleton width="25%" height={30} /><Skeleton variant="rectangular" height={1} sx={{ my: 1.5 }} />{Array.from({ length: 3 }, (_, row) => <Stack key={row} direction="row" alignItems="center" gap={1.5} py={.8}><Skeleton variant="rounded" width={22} height={22} /><Box flex={1}><Skeleton width="48%" /><Skeleton width="24%" /></Box></Stack>)}</CardContent></Card>)}</Stack>;
}
