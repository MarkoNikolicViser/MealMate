"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, Button, Divider, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Typography } from "@mui/material";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import RestaurantMenuRoundedIcon from "@mui/icons-material/RestaurantMenuRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ShoppingBasketRoundedIcon from "@mui/icons-material/ShoppingBasketRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LocalDiningRoundedIcon from "@mui/icons-material/LocalDiningRounded";
import { MealEditor } from "@/components/meal-editor";
import { DashboardPage } from "@/components/pages/dashboard-page";
import { MealsPage } from "@/components/pages/meals-page";
import { RandomizerPage } from "@/components/pages/randomizer-page";
import { PlannerPage } from "@/components/pages/planner-page";
import { ShoppingPage } from "@/components/pages/shopping-page";
import { SettingsPage } from "@/components/pages/settings-page";

const navigation = [
  { href: "/", label: "Home", icon: HomeRoundedIcon },
  { href: "/meals", label: "Our meals", icon: RestaurantMenuRoundedIcon },
  { href: "/randomizer", label: "Surprise us", icon: AutoAwesomeRoundedIcon },
  { href: "/planner", label: "Weekly planner", icon: CalendarMonthRoundedIcon },
  { href: "/shopping", label: "Shopping list", icon: ShoppingBasketRoundedIcon },
  { href: "/settings", label: "Settings", icon: SettingsRoundedIcon },
];
const titles: Record<string, { title: string; eyebrow: string }> = {
  "/": { title: "Good food, less fuss.", eyebrow: "YOUR LITTLE KITCHEN HUB" },
  "/meals": { title: "Our meals", eyebrow: "THE GOOD THINGS WE COOK" },
  "/randomizer": { title: "A little inspiration", eyebrow: "WHAT SOUNDS GOOD?" },
  "/planner": { title: "The week ahead", eyebrow: "MAKE ROOM FOR GOOD FOOD" },
  "/shopping": { title: "Shopping list", eyebrow: "A FEW THINGS TO PICK UP" },
  "/settings": { title: "Settings", eyebrow: "YOUR SHARED KITCHEN" },
};

export function AppShell({ pathname }: { pathname: string }) {
  const router = useRouter();
  useEffect(() => {
    const handleUnauthorized = () => router.replace("/access");
    window.addEventListener("mealmate:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("mealmate:unauthorized", handleUnauthorized);
  }, [router]);
  const section = navigation.some((item) => item.href === pathname) ? pathname : "/";
  const [addMeal, setAddMeal] = useState(false);
  const meta = titles[section] ?? titles["/"];
  return <Box className="app-frame">
    <Box component="aside" className="sidebar">
      <Link href="/" className="brand"><Box className="brand-mark brand-mark-small"><LocalDiningRoundedIcon /></Box><Box><Typography fontWeight={800} letterSpacing="-.04em" fontSize={21}>MealMate</Typography><Typography variant="caption" color="text.secondary">your home kitchen</Typography></Box></Link>
      <Typography className="side-label">MENU</Typography>
      <List className="nav-list">{navigation.map(({ href, label, icon: Icon }) => <ListItemButton key={href} component={Link} href={href} selected={section === href} className="nav-item"><ListItemIcon><Icon /></ListItemIcon><ListItemText primary={label} /></ListItemButton>)}</List>
      <Box className="sidebar-bottom"><Box className="side-note"><Typography variant="body2" fontWeight={700}>A little plan goes a long way</Typography><Typography variant="caption" color="text.secondary">Keep your favourites close and dinner decisions easy.</Typography><Button component={Link} href="/planner" variant="outlined" size="small" fullWidth sx={{ mt: 1.5 }}>Plan this week</Button></Box><Divider sx={{ my: 2 }} /><Typography variant="caption" color="text.secondary">Made for your household, with ♥</Typography></Box>
    </Box>
    <Box component="main" className="main-panel">
      <Box component="header" className="topbar"><Box><Typography variant="overline" color="primary.main" fontWeight={800} letterSpacing=".14em">{meta.eyebrow}</Typography><Typography variant="h4" className="page-title">{meta.title}</Typography></Box><Button onClick={() => setAddMeal(true)} variant="contained" startIcon={<AddRoundedIcon />} className="top-add">Add a meal</Button></Box>
      <Box className="page-content">
        {section === "/" && <DashboardPage onAddMeal={() => setAddMeal(true)} />}
        {section === "/meals" && <MealsPage onAddMeal={() => setAddMeal(true)} />}
        {section === "/randomizer" && <RandomizerPage />}
        {section === "/planner" && <PlannerPage />}
        {section === "/shopping" && <ShoppingPage />}
        {section === "/settings" && <SettingsPage />}
      </Box>
    </Box>
    <Box component="nav" className="mobile-nav" aria-label="Main navigation">{navigation.map(({ href, label, icon: Icon }) => <Link href={href} key={href} className={section === href ? "mobile-nav-item selected" : "mobile-nav-item"}><Icon /><span>{label === "Our meals" ? "Meals" : label === "Surprise us" ? "Random" : label === "Weekly planner" ? "Plan" : label === "Shopping list" ? "Shop" : label}</span></Link>)}</Box>
    <IconButton className="mobile-add" onClick={() => setAddMeal(true)} color="primary" aria-label="Add a meal"><AddRoundedIcon /></IconButton>
    <MealEditor open={addMeal} onClose={() => setAddMeal(false)} />
  </Box>;
}
