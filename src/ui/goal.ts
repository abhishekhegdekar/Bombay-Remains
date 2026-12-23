/** What a drive asks for: "from here to there" on the open road, over the top on a ghat. */
export function driveGoal(place: string): string {
  const [from, to] = place.split(' to ');
  return `${to ? `Drive from ${from} to ${to}` : `Get over ${place}`}. Grab fuel cans, and ram or dodge the zombies.`;
}

/** The part of a goal that says what to do: its last sentence, or the last two when that is a single word ("Softly."). */
export function whatToDo(goal: string): string {
  const parts = goal.match(/(?:Dr\.|[^.!?…])+[.!?…]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  if (parts.length < 2) return goal;
  const last = parts[parts.length - 1]!;
  return last.includes(' ') ? last : `${parts[parts.length - 2]} ${last}`;
}
