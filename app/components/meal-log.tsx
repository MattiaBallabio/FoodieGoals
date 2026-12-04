'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { format, parseISO } from 'date-fns';
import { nutrients } from '@/lib/matching';
import {
  dailyTotals,
  orderDay,
  orderKeyPrefix,
  readOrders,
  saveOrder,
  type MealToOrder,
} from '@/lib/ordered-meals';
import {
  calorieSummary,
  readWorkouts,
  saveWorkout,
  validCaloriesBurned,
  workoutKeyPrefix,
} from '@/lib/workout-log';
import { RestaurantName } from '@/components/restaurant-name';

export function OrderButton({ meal }: { meal: MealToOrder }) {
  const [added, setAdded] = useState(0);
  const [error, setError] = useState(false);

  function order() {
    try {
      saveOrder(localStorage, meal);
      setAdded((count) => count + 1);
      setError(false);
    } catch {
      setError(true);
    }
  }

  return (
    <div className="order-control">
      <button type="button" className="order-button" onClick={order} aria-label={`Ordered — log ${meal.name}`}>
        Ordered
      </button>
      <span role="status">{!error && added > 0 && `Added to calorie tracker${added > 1 ? ` (×${added})` : ''}.`}</span>
      {error && <span role="alert">Could not log this meal. Check your browser storage and try again.</span>}
    </div>
  );
}

function NutritionValues({ values, includeCalories = true }: {
  values: MealToOrder['totals'];
  includeCalories?: boolean;
}) {
  return (
    <dl className={`nutrition log-nutrition${includeCalories ? '' : ' tracker-nutrients'}`}>
      {nutrients.filter((nutrient) => includeCalories || nutrient !== 'calories').map((nutrient) => (
        <div key={nutrient}>
          <dt>{nutrient}</dt>
          <dd>
            <strong>{values[nutrient] === null ? 'Unknown' : values[nutrient]}</strong>
            {nutrient !== 'calories' && values[nutrient] !== null && <small>g</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const formatCalories = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function CalorieTracker() {
  const [log, setLog] = useState<{
    meals: ReturnType<typeof readOrders>;
    workouts: ReturnType<typeof readWorkouts>;
  } | null>(null);
  const [selectedDay, setSelectedDay] = useState('');
  const [workoutCalories, setWorkoutCalories] = useState('');
  const [workoutError, setWorkoutError] = useState('');
  const [workoutSaved, setWorkoutSaved] = useState(false);
  const [error, setError] = useState('');
  const today = orderDay();
  const day = selectedDay || today;

  useEffect(() => {
    function refresh() {
      try {
        setLog({ meals: readOrders(localStorage), workouts: readWorkouts(localStorage) });
        setError('');
      } catch {
        setError('Your calorie tracker could not be read from this browser.');
      }
    }

    function sync(event: StorageEvent) {
      if (!event.key || event.key.startsWith(orderKeyPrefix) || event.key.startsWith(workoutKeyPrefix)) refresh();
    }

    refresh();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function logWorkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const calories = Number(workoutCalories);
    setWorkoutSaved(false);
    if (!validCaloriesBurned(calories)) {
      setWorkoutError('Enter a positive whole number of calories.');
      return;
    }

    try {
      const workout = saveWorkout(localStorage, selectedDay || orderDay(), calories);
      setLog((previous) => previous && { ...previous, workouts: [workout, ...previous.workouts] });
      setWorkoutCalories('');
      setWorkoutError('');
      setWorkoutSaved(true);
    } catch {
      setWorkoutError('This workout could not be saved. Check your browser storage and try again.');
    }
  }

  function removeEntry(key: string) {
    try {
      localStorage.removeItem(key);
      setLog((previous) => previous && {
        meals: previous.meals.filter((entry) => entry.key !== key),
        workouts: previous.workouts.filter((entry) => entry.key !== key),
      });
      setError('');
      setWorkoutSaved(false);
    } catch {
      setError('This entry could not be removed. Please try again.');
    }
  }

  if (!log) {
    return error
      ? <p className="error" role="alert">{error}</p>
      : <p role="status">Loading calorie tracker…</p>;
  }

  const days = [...new Set([today, day, ...log.meals.map((entry) => entry.day),
    ...log.workouts.map((entry) => entry.day)])].sort().reverse();
  const meals = log.meals.filter((entry) => entry.day === day);
  const workouts = log.workouts.filter((entry) => entry.day === day);
  const totals = dailyTotals(meals);
  const { caloriesBurned, netCalories } = calorieSummary(totals.calories, workouts);

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <label className="log-date">
        Log date
        <select value={day} onChange={(event) => {
          setSelectedDay(event.target.value);
          setWorkoutCalories('');
          setWorkoutError('');
          setWorkoutSaved(false);
        }}>
          {days.map((date) => (
            <option key={date} value={date}>
              {date === today ? 'Today · ' : ''}{format(parseISO(date), 'MMM d, yyyy')}
            </option>
          ))}
        </select>
      </label>

      <section className="meal-card log-totals" aria-labelledby="log-totals-title">
        <h2 id="log-totals-title">Estimated daily totals</h2>
        <dl className="tracker-totals">
          {[
            ['Calories eaten', totals.calories],
            ['Calories burned', caloriesBurned],
            ['Net calories', netCalories],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{typeof value === 'number' ? formatCalories.format(value) : 'Unknown'}</dd>
            </div>
          ))}
        </dl>
        <NutritionValues values={totals} includeCalories={false} />
      </section>

      <section className="meal-card workout-panel" aria-labelledby="workout-title">
        <h2 id="workout-title">Workouts</h2>
        <form className="workout-form" noValidate onSubmit={logWorkout}>
          <label htmlFor="workout-calories">
            Calories burned (kcal)
            <input
              id="workout-calories"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              placeholder="e.g. 400"
              value={workoutCalories}
              aria-invalid={workoutError ? true : undefined}
              aria-describedby={workoutError ? 'workout-error' : undefined}
              required
              onChange={(event) => {
                setWorkoutCalories(event.target.value);
                setWorkoutError('');
                setWorkoutSaved(false);
              }}
            />
          </label>
          <button type="submit" className="order-button">Log workout</button>
        </form>
        {workoutError && <p id="workout-error" className="error" role="alert">{workoutError}</p>}
        <div className="workout-status" role="status">{workoutSaved && 'Workout logged.'}</div>
        {workouts.length > 0 && (
          <ul className="workout-list" aria-label="Logged workouts">
            {workouts.map(({ key, caloriesBurned: calories }) => (
              <li key={key}>
                <span>{formatCalories.format(calories)} kcal burned</span>
                <button type="button" aria-label={`Remove workout of ${calories} calories`} onClick={() => removeEntry(key)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2>Logged meals</h2>
      {meals.length ? (
        <ul className="log-list">
          {meals.map(({ key, meal }) => (
            <li key={key} className="meal-card">
              <div className="card-head">
                <div className="card-title">
                  <RestaurantName name={meal.restaurant} />
                  <h3>{meal.name}</h3>
                </div>
                <button type="button" aria-label={`Remove ${meal.name} from calorie tracker`} onClick={() => removeEntry(key)}>
                  Remove
                </button>
              </div>
              <NutritionValues values={meal.totals} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No meals logged for this date. Select Ordered on a meal to add it to today’s tracker.</p>
      )}
    </>
  );
}
