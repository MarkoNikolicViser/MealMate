import { addDays, format, startOfWeek, subDays } from "date-fns";

export const dateKey = (date: Date) => format(date, "yyyy-MM-dd");
export const mondayOf = (date: Date) => startOfWeek(date, { weekStartsOn: 1 });
export const weekDates = (weekStart: Date) => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
export const dateRange = (weekStart: Date) => ({ from: dateKey(weekStart), to: dateKey(addDays(weekStart, 6)) });
export const planningRange = (weekStart: Date) => ({ from: dateKey(subDays(weekStart, 60)), to: dateKey(addDays(weekStart, 13)) });
