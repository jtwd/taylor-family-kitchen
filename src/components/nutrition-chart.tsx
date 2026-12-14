import { Link } from "@/components/link";
import { formatAmount, type NutrientRow } from "@/lib/goals";
import { formatWeek, londonToday } from "@/lib/weeks";
import { weekday } from "@/lib/menu";

export type NutritionCard = { name: string; rows: NutrientRow[]; source: string };

export function DayNutrition({ date, charts, edit }: { date: string; charts: NutritionCard[]; edit: boolean }) {
  const today = date === londonToday();
  return (
    <section className="nutrition-panel" aria-labelledby="day-nutrition">
      <div className="nutrition-intro">
        <h2 id="day-nutrition">{today ? "Today’s nutrition" : `${weekday(date)}’s nutrition`}</h2>
        <p className="hint">
          {formatWeek(date)}. One serving from the recipe, or the meal’s own figure when it isn’t saved as a recipe.
        </p>
        {edit && <Link className="text-link" href="/family#goals">Edit goals</Link>}
      </div>
      <div className={charts.length > 1 ? "nutrition-grid household" : "nutrition-grid"}>
        {charts.map((chart) => <NutritionChart key={chart.name} title={chart.name} rows={chart.rows} source={chart.source} />)}
      </div>
    </section>
  );
}

export function NutritionChart({ title, rows, source, level = 3 }: {
  title: string;
  rows: NutrientRow[];
  source?: string;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className="nutrition-card" aria-label={title}>
      <Heading>{title}</Heading>
      {rows.length === 0 ? <p className="hint">No meals planned.</p> : (
        <ul className="nutrients">
          {rows.map((row) => <Nutrient key={row.key} row={row} />)}
        </ul>
      )}
      {source && <p className="hint nutrition-source">{source}</p>}
    </section>
  );
}

function Nutrient({ row }: { row: NutrientRow }) {
  const measured = row.actual != null && row.goal != null && row.goal > 0 && row.status !== "partial";
  const width = row.actual != null && row.goal != null && row.goal > 0 ? Math.min(row.actual / row.goal, 1) * 100 : 0;
  return (
    <li className="nutrient">
      <div className="nutrient-top">
        <span>{row.label}</span>
        <span>{row.actual == null ? "—" : formatAmount(row.actual, row.unit, row.places)}</span>
      </div>
      {row.goal != null && row.goal > 0 && (
        measured ? (
          <div className={`meter ${row.status}`} role="meter" aria-valuemin={0} aria-valuemax={row.goal}
            aria-valuenow={Math.round((row.actual ?? 0) * 10) / 10} aria-label={`${row.label}. ${row.detail}`}>
            <span style={{ width: `${width}%` }} />
          </div>
        ) : (
          <div className={`meter ${row.status}`} aria-hidden="true"><span style={{ width: `${width}%` }} /></div>
        )
      )}
      <p className={`nutrition-status ${row.status}`}>{row.detail}</p>
    </li>
  );
}
