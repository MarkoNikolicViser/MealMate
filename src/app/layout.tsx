import type { Metadata } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { Providers } from "@/components/providers";
import "./globals.css";
import "./app.css";

export const metadata: Metadata = {
  title: "MealMate — a little more ease at mealtime",
  description: "A shared, simple space for the meals you love and the week ahead.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body><AppRouterCacheProvider><Providers>{children}</Providers></AppRouterCacheProvider></body>
    </html>
  );
}
