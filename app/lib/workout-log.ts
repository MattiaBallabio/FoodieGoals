import { isValid, parseISO } from 'date-fns';

type Workout = {
  key: string;
  day: string;
  caloriesBurned: number;
  loggedAt: number;
};

export const workoutKeyPrefix = 'foodie-workout-v1:';

export function validCaloriesBurned(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
}

export function calorieSummary(caloriesEaten: number | null, workouts: Workout[]) {
  const caloriesBurned = workouts.reduce((sum, entry) => sum + entry.caloriesBurned, 0);
  const netCalories = caloriesEaten === null ? null : caloriesEaten - caloriesBurned;
  return { caloriesBurned, netCalories };
}

export function saveWorkout(storage: Storage, day: string, caloriesBurned: number): Workout {
  const key = workoutKeyPrefix + crypto.randomUUID();
  const entry = { day, caloriesBurned, loggedAt: Date.now() };
  storage.setItem(key, JSON.stringify(entry));
  return { ...entry, key };
}

export function readWorkouts(storage: Storage): Workout[] {
  const entries: Workout[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(workoutKeyPrefix)) continue;
    const value = storage.getItem(key);
    if (!value) continue;
    try {
      const entry = JSON.parse(value);
      if (
        typeof entry?.day !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(entry.day) ||
        !isValid(parseISO(entry.day)) ||
        !validCaloriesBurned(entry.caloriesBurned) ||
        !Number.isFinite(entry.loggedAt)
      ) continue;
      entries.push({ ...entry, key });
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return entries.sort((a, b) => b.loggedAt - a.loggedAt);
}
