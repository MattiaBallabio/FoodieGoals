import { format, isValid, parseISO } from 'date-fns';
import { nutrients } from './matching.ts';

type Nutrition = Record<(typeof nutrients)[number], number | null>;

export type MealToOrder = {
  id: string;
  name: string;
  restaurant: string;
  totals: Nutrition;
};

type OrderedMeal = {
  key: string;
  day: string;
  orderedAt: number;
  meal: MealToOrder;
};

export const orderKeyPrefix = 'foodie-order-v1:';

export function orderDay(date = new Date()) {
  return format(date, 'yyyy-MM-dd');
}

export function saveOrder(storage: Storage, meal: MealToOrder) {
  const now = new Date();
  const key = orderKeyPrefix + crypto.randomUUID();
  const { id, name, restaurant, totals } = meal;
  storage.setItem(key, JSON.stringify({
    day: orderDay(now),
    orderedAt: now.getTime(),
    meal: { id, name, restaurant, totals },
  }));
}

export function readOrders(storage: Storage): OrderedMeal[] {
  const entries: OrderedMeal[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(orderKeyPrefix)) continue;
    const value = storage.getItem(key);
    if (!value) continue;
    try {
      const entry = JSON.parse(value);
      if (
        typeof entry?.day !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(entry.day) ||
        !isValid(parseISO(entry.day)) ||
        !Number.isFinite(entry.orderedAt) ||
        typeof entry.meal?.id !== 'string' ||
        typeof entry.meal.name !== 'string' ||
        typeof entry.meal.restaurant !== 'string' ||
        !nutrients.every((nutrient) => {
          const amount = entry.meal.totals?.[nutrient];
          return amount === null || (Number.isFinite(amount) && amount >= 0);
        })
      ) continue;
      entries.push({ ...entry, key });
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return entries.sort((a, b) => b.orderedAt - a.orderedAt);
}

export function dailyTotals(entries: OrderedMeal[]): Nutrition {
  const totals: Nutrition = { calories: 0, protein: 0, carbs: 0, fiber: 0, fat: 0 };
  for (const nutrient of nutrients) {
    let sum = 0;
    for (const { meal } of entries) {
      const amount = meal.totals[nutrient];
      if (amount === null) {
        totals[nutrient] = null;
        break;
      }
      sum += amount;
    }
    if (totals[nutrient] !== null) totals[nutrient] = Math.round(sum * 100) / 100;
  }
  return totals;
}
