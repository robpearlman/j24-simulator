const OPTION_COUNT = 4;

function weightedPick(items, weights, rng) {
  let pick = rng() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < items.length; i += 1) {
    pick -= weights[i];
    if (pick < 0) return items[i];
  }
  return items[items.length - 1];
}

function shuffled(items, rng) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Pick a "Test me" question from the parts on show.
 * mode 'find': the name is given and the player clicks the part.
 * mode 'name': the part is lit and the player picks its name from options.
 * Parts answered wrongly before come up more often. stats: { wrong: { id: count } }.
 */
export function pickPartQuestion(parts, stats = { wrong: {} }, rng = Math.random, lastId = null) {
  if (!parts.length) return null;
  let pool = parts.filter((p) => p.id !== lastId);
  if (!pool.length) pool = parts;
  const part = weightedPick(pool, pool.map((p) => 1 + 2 * Math.min(stats.wrong?.[p.id] ?? 0, 3)), rng);
  const mode = parts.length < 2 || rng() < 0.5 ? 'find' : 'name';
  if (mode === 'find') return { mode, part, options: null };

  // Wrong names come from the same group first, so they are plausible.
  const others = parts.filter((p) => p.id !== part.id);
  const same = shuffled(others.filter((p) => p.group === part.group), rng);
  const rest = shuffled(others.filter((p) => p.group !== part.group), rng);
  const wrong = [...same, ...rest].slice(0, OPTION_COUNT - 1);
  return { mode, part, options: shuffled([part, ...wrong], rng).map((p) => p.name) };
}

export function recordPartAnswer(stats, id, correct) {
  stats.asked = (stats.asked ?? 0) + 1;
  if (correct) {
    stats.right = (stats.right ?? 0) + 1;
    if (stats.wrong[id]) stats.wrong[id] -= 1;
  } else {
    stats.wrong[id] = (stats.wrong[id] ?? 0) + 1;
  }
}
