'use client';

import { useEffect, useState } from 'react';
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
      <span role="status">{!error && added > 0 && `Added to meal log${added > 1 ? ` (×${added})` : ''}.`}</span>
      {error && <span role="alert">Could not log this meal. Check your browser storage and try again.</span>}
    </div>
  );
}

function NutritionValues({ values }: { values: MealToOrder['totals'] }) {
  return (
    <dl className="nutrition log-nutrition">
      {nutrients.map((nutrient) => (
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

export function MealLog() {
  const [entries, setEntries] = useState<ReturnType<typeof readOrders> | null>(null);
  const [selectedDay, setSelectedDay] = useState('');
  const [error, setError] = useState('');
  const today = orderDay();
  const day = selectedDay || today;

  function refresh() {
    try {
      setEntries(readOrders(localStorage));
      setError('');
    } catch {
      setError('Your meal log could not be read from this browser.');
    }
  }

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (!event.key || event.key.startsWith(orderKeyPrefix)) refresh();
    }

    refresh();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function remove(key: string) {
    try {
      localStorage.removeItem(key);
      setEntries((previous) => previous?.filter((entry) => entry.key !== key) ?? null);
      setError('');
    } catch {
      setError('This meal could not be removed. Please try again.');
    }
  }

  const days = [...new Set([today, day, ...(entries ?? []).map((entry) => entry.day)])].sort().reverse();
  const meals = entries?.filter((entry) => entry.day === day);

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {meals && (
        <>
          <label className="log-date">
            Log date
            <select value={day} onChange={(event) => setSelectedDay(event.target.value)}>
              {days.map((date) => (
                <option key={date} value={date}>
                  {date === today ? 'Today · ' : ''}{format(parseISO(date), 'MMM d, yyyy')}
                </option>
              ))}
            </select>
          </label>
          {meals.length ? (
            <>
              <section className="meal-card log-totals" aria-labelledby="log-totals-title">
                <h2 id="log-totals-title">Estimated daily totals</h2>
                <NutritionValues values={dailyTotals(meals)} />
              </section>
              <h2>Logged meals</h2>
              <ul className="log-list">
                {meals.map(({ key, meal }) => (
                  <li key={key} className="meal-card">
                    <div className="card-head">
                      <div className="card-title">
                        <RestaurantName name={meal.restaurant} />
                        <h3>{meal.name}</h3>
                      </div>
                      <button type="button" aria-label={`Remove ${meal.name} from meal log`} onClick={() => remove(key)}>
                        Remove
                      </button>
                    </div>
                    <NutritionValues values={meal.totals} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="empty">
              No meals logged for this date. Choose Ordered on a meal to add it to today’s log.
            </p>
          )}
        </>
      )}
    </>
  );
}
