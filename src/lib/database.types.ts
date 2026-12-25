import type { MealCategory, Difficulty, MealSlot } from "@/lib/types";

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
type Table<Row, Insert, Update> = { Row: Row; Insert: Insert; Update: Update; Relationships: [] };

export interface Database {
  public: {
    Tables: {
      households: Table<
        { id: string; name: string; is_default: boolean; created_at: string; updated_at: string },
        { id?: string; name: string; is_default?: boolean; created_at?: string; updated_at?: string },
        { name?: string; is_default?: boolean; updated_at?: string }
      >;
      meals: Table<
        { id: string; household_id: string; name: string; description: string | null; category: MealCategory; prep_time: number | null; difficulty: Difficulty; is_favorite: boolean; instructions: string | null; notes: string | null; image_url: string | null; created_at: string; updated_at: string },
        { id?: string; household_id: string; name: string; description?: string | null; category: MealCategory; prep_time?: number | null; difficulty?: Difficulty; is_favorite?: boolean; instructions?: string | null; notes?: string | null; image_url?: string | null; created_at?: string; updated_at?: string },
        { name?: string; description?: string | null; category?: MealCategory; prep_time?: number | null; difficulty?: Difficulty; is_favorite?: boolean; instructions?: string | null; notes?: string | null; image_url?: string | null; updated_at?: string }
      >;
      meal_ingredients: Table<
        { id: string; household_id: string; meal_id: string; name: string; quantity: number | null; unit: string | null; category: string | null; position: number; created_at: string; updated_at: string },
        { id?: string; household_id: string; meal_id: string; name: string; quantity?: number | null; unit?: string | null; category?: string | null; position?: number; created_at?: string; updated_at?: string },
        { name?: string; quantity?: number | null; unit?: string | null; category?: string | null; position?: number; updated_at?: string }
      >;
      meal_tags: Table<
        { id: string; household_id: string; meal_id: string; tag: string; created_at: string; updated_at: string },
        { id?: string; household_id: string; meal_id: string; tag: string; created_at?: string; updated_at?: string },
        { tag?: string; updated_at?: string }
      >;
      weekly_plans: Table<
        { id: string; household_id: string; week_start: string; name: string | null; created_at: string; updated_at: string },
        { id?: string; household_id: string; week_start: string; name?: string | null; created_at?: string; updated_at?: string },
        { week_start?: string; name?: string | null; updated_at?: string }
      >;
      planned_meals: Table<
        { id: string; household_id: string; weekly_plan_id: string; meal_id: string; planned_date: string; slot: MealSlot; created_at: string; updated_at: string },
        { id?: string; household_id: string; weekly_plan_id: string; meal_id: string; planned_date: string; slot: MealSlot; created_at?: string; updated_at?: string },
        { weekly_plan_id?: string; meal_id?: string; planned_date?: string; slot?: MealSlot; updated_at?: string }
      >;
      cooking_history: Table<
        { id: string; household_id: string; meal_id: string | null; cooked_on: string; slot: MealSlot | null; meal_snapshot: Json; notes: string | null; created_at: string; updated_at: string },
        { id?: string; household_id: string; meal_id?: string | null; cooked_on?: string; slot?: MealSlot | null; meal_snapshot: Json; notes?: string | null; created_at?: string; updated_at?: string },
        { meal_id?: string | null; cooked_on?: string; slot?: MealSlot | null; meal_snapshot?: Json; notes?: string | null; updated_at?: string }
      >;
      shopping_lists: Table<
        { id: string; household_id: string; weekly_plan_id: string | null; week_start: string; name: string; created_at: string; updated_at: string },
        { id?: string; household_id: string; weekly_plan_id?: string | null; week_start: string; name?: string; created_at?: string; updated_at?: string },
        { weekly_plan_id?: string | null; week_start?: string; name?: string; updated_at?: string }
      >;
      shopping_list_items: Table<
        { id: string; household_id: string; shopping_list_id: string; planned_meal_id: string | null; meal_ingredient_id: string | null; item_name: string; quantity: number | null; unit: string | null; category: string; checked: boolean; is_custom: boolean; removed: boolean; source_key: string | null; created_at: string; updated_at: string },
        { id?: string; household_id: string; shopping_list_id: string; planned_meal_id?: string | null; meal_ingredient_id?: string | null; item_name: string; quantity?: number | null; unit?: string | null; category?: string; checked?: boolean; is_custom?: boolean; removed?: boolean; source_key?: string | null; created_at?: string; updated_at?: string },
        { item_name?: string; quantity?: number | null; unit?: string | null; category?: string; checked?: boolean; is_custom?: boolean; removed?: boolean; source_key?: string | null; updated_at?: string }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      save_meal: { Args: { p_household_id: string; p_meal_id: string | null; p_meal: Json; p_ingredients: Json; p_tags: string[] }; Returns: string };
      consume_app_login_attempt: { Args: { p_client_key_hash: string; p_max_attempts?: number; p_window_seconds?: number }; Returns: boolean };
      clear_app_login_attempts: { Args: { p_client_key_hash: string }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
