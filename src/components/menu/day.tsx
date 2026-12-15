import { Link } from "@/components/link";
import { ArrowUpRight, ChefHat, ChevronRight, Coffee, CookingPot, Moon, Sun, Utensils } from "lucide-react";
import { weekday, type MenuDay, type Slot } from "@/lib/menu";
import { MEALS, MEAL_LABEL, type Meal } from "@/lib/types";
import { formatWeek, londonToday } from "@/lib/weeks";
import { FoodPhoto } from "../food-photo";
import { Dialog } from "../dialog";

const mealIcons = { breakfast: Coffee, lunch: Sun, dinner: Moon };

function MealName({ slot }: { slot: Slot }) {
  const title = slot.title || (slot.recipeId ? "View recipe" : MEAL_LABEL[slot.meal as Meal]);
  return slot.recipeId
    ? <Link href={`/recipes/${slot.recipeId}`} className="dish-link">{title}<ArrowUpRight size={15} aria-hidden="true" /></Link>
    : <>{title}</>;
}

function OtherPlate({ slot }: { slot: Slot }) {
  const who = slot.people?.map((person) => person.name).join(" and ");
  return <p className="for-person"><strong>{who || "Separate plate"}</strong> · <MealName slot={slot} /></p>;
}

function MealEntry({ meal, slots }: { meal: Meal; slots: Slot[] }) {
  const plates = slots.filter((slot) => slot.meal === meal);
  const [slot, ...others] = plates;
  const Icon = mealIcons[meal];
  return (
    <div className={`meal meal-${meal}`}>
      <h3 className="eyebrow"><Icon aria-hidden="true" size={16} />{MEAL_LABEL[meal]}</h3>
      {slot ? <p><MealName slot={slot} /></p> : <p className="muted">Not planned</p>}
      {others.map((other) => <OtherPlate key={other.id} slot={other} />)}
    </div>
  );
}

function Dinner({ slot, today }: { slot?: Slot; today: boolean }) {
  const name = slot?.title || (slot?.recipeId ? "View recipe" : "Not planned");
  const split = name.search(/, | with /i);
  const main = split > 0 ? name.slice(0, split) : name;
  const sides = split > 0 ? name.slice(split).replace(/^, /, "").trim() : "";
  const dish = (
    <>
      {slot?.mediaId ? (
        <FoodPhoto id={slot.mediaId} className="day-photo" eager={today} />
      ) : (
        <div className="day-photo meal-art" aria-hidden="true"><CookingPot /></div>
      )}
      <div className="meal meal-dinner">
        <h3 className="eyebrow">
          <Moon aria-hidden="true" size={16} />Dinner
          {slot?.recipeId && <ArrowUpRight aria-hidden="true" size={18} />}
        </h3>
        <p>{main}{sides && <><span className="sr-only">{name[split] === "," ? ", " : " "}</span>
            <span className="sides">{sides}</span></>}</p>
      </div>
    </>
  );
  return slot?.recipeId
    ? <Link href={`/recipes/${slot.recipeId}`} className="featured-meal">{dish}</Link>
    : <div className="featured-meal">{dish}</div>;
}

function dayNutrients(notes: MenuDay["notes"]) {
  return [
    ["Energy", notes?.jamesKcal, "kcal", "2,300 kcal"],
    ["Protein", notes?.jamesProteinG, "g", "160 g"],
    ["Carbohydrate", notes?.jamesCarbsG, "g"],
    ["Fat", notes?.jamesFatG, "g"],
    ["Fibre", notes?.jamesFibreG, "g"],
  ] as const;
}

export function DailyMenu({ day }: { day: MenuDay }) {
  const { date, slots, notes } = day;
  const today = date === londonToday();
  const number = Number(date.slice(-2));
  const title = `${weekday(date)} ${number}`;
  const dinner = slots.filter((slot) => slot.meal === "dinner");
  return (
    <article className="day" id={today ? "today" : undefined} tabIndex={-1} aria-label={title}>
      <h2>
        <time dateTime={date} aria-current={today ? "date" : undefined}>
          <span className="weekday">{weekday(date)}</span>
          <span className="weekday-short">{weekday(date, "short")}</span> {number}
        </time>
        {today && <span className="today-label">Today</span>}
      </h2>
      {slots.length ? (
        <>
          <div className="dinner-stack">
            <Dinner slot={dinner[0]} today={today} />
            {dinner.slice(1).map((slot) => <OtherPlate key={slot.id} slot={slot} />)}
          </div>
          <MealEntry meal="breakfast" slots={slots} />
          <MealEntry meal="lunch" slots={slots} />
        </>
      ) : (
        <div className="open-day">
          <div className="day-photo meal-art" aria-hidden="true"><Utensils /></div>
          <p className="serif">No meals planned</p>
          {notes?.prepNote && <p className="hint">{notes.prepNote}</p>}
        </div>
      )}
      {(slots.length > 0 || notes?.training || dayNutrients(notes).some(([, value]) => value != null)) && (
        <Dialog className="day-details text-link" label={`Day details for ${title}`}
          trigger={<>Day details <ChevronRight aria-hidden="true" /></>} title={`${weekday(date)}, ${formatWeek(date)}`}>
          <DayDetails day={day} />
        </Dialog>
      )}
    </article>
  );
}

function plateName(slot: Slot, plates: Slot[]) {
  if (plates.length < 2) return "";
  if (slot.audience === "selected" && slot.people?.length) return slot.people.map((person) => person.name).join(" and ");
  return "Everyone";
}

function DayDetails({ day }: { day: MenuDay }) {
  const { notes } = day;
  const nutrients = dayNutrients(notes);
  return (
    <div className="flow day-notes">
      {notes?.training && <p className="muted">Training · {notes.training}</p>}
      {notes?.prepNote && <div className="notice"><ChefHat aria-hidden="true" /><p><strong>Prep notes</strong><br />{notes.prepNote}</p></div>}
      {MEALS.map(meal => {
        const plates = day.slots.filter(item => item.meal === meal);
        return plates.map(slot => {
          const who = plateName(slot, plates);
          const meta = [
            slot.minutes != null && `${slot.minutes} min`,
            slot.kcal != null && `${slot.kcal.toLocaleString("en-GB")} kcal`,
            slot.proteinG != null && `${slot.proteinG} g protein`,
          ].filter(Boolean);
          return (
            <section key={slot.id}>
              <h3 className="eyebrow">{MEAL_LABEL[meal]}{who ? ` · ${who}` : ""}</h3>
              <p><MealName slot={slot} /></p>
              {meta.length > 0 && <p className="hint">{meta.join(" · ")}</p>}
              {slot.notes && <p className="prose">{slot.notes}</p>}
              {slot.edwardAtSchool && <p>Edward eats at school.</p>}
              {slot.carlaPreppedNightBefore && <p>Carla’s lunch is prepped the night before.</p>}
              {slot.photoCredit && <p className="credit">{slot.photoCredit}</p>}
            </section>
          );
        });
      })}
      {nutrients.some(([, value]) => value != null) && (
        <section className="divided">
          <h3>James’s daily totals</h3>
          <dl className="totals">
            {nutrients.map(([label, value, unit, goal]) => value != null && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value.toLocaleString("en-GB")} {unit}{goal && <span className="muted"> / {goal}</span>}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
