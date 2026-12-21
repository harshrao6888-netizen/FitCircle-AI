/** Deterministic intent rules (docs/AI_INTEGRATION.md §4.2). No model call involved. */

export const SECTIONS = [
  'profile',
  'snapshot',
  'exercise_focus',
  'recent_training',
  'prs_recent',
  'consistency',
  'schedule',
  'routines',
  'muscle_balance',
  'weight_trend',
] as const;
export type Section = (typeof SECTIONS)[number];

export interface Intent {
  sections: Set<Section>;
  /** Up to two exercises named in the question, best match first. */
  exerciseIds: string[];
}

const normalize = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

const RULES: { words: RegExp; sections: Section[] }[] = [
  {
    words: /\b(progress\w*|month\w*|improv\w*|strong\w*|gain\w*|stall\w*|plateau\w*)\b/,
    sections: ['recent_training', 'prs_recent', 'consistency'],
  },
  {
    words: /\b(consisten\w*|miss\w*|skip\w*|streak\w*|how often|frequen\w*|regular\w*)\b/,
    sections: ['consistency', 'schedule'],
  },
  {
    words:
      /\b(routine\w*|split\w*|plan\w*|program\w*|schedule\w*|improve my workout\w*|balance\w*)\b/,
    sections: ['routines', 'muscle_balance'],
  },
  {
    words: /\b(weigh\w*|fat|lose|losing|loss|cut\w*|bulk\w*|kg|lbs?|calori\w*|diet\w*)\b/,
    sections: ['weight_trend'],
  },
  { words: /\b(pr|prs|record\w*|best|heaviest|max\w*)\b/, sections: ['prs_recent'] },
];

/** Leading equipment words people often leave out ("bench press" for "Barbell Bench Press"). */
const EQUIPMENT_PREFIX =
  /^ (barbell|dumbbell|db|cable|machine|smith machine|smith|ez bar|kettlebell|bodyweight|weighted|seated|standing) /;

/** Phrases that refer to an exercise: its full name, and its name without the equipment word. */
export function exerciseAliases(name: string): string[] {
  const full = normalize(name);
  const aliases = new Set([full]);
  const short = full.replace(EQUIPMENT_PREFIX, ' ');
  if (short.trim().split(' ').length >= 2 || short.trim().length >= 6) aliases.add(short);
  // Plural / singular ("pull ups" ↔ "pull up")
  for (const a of [...aliases])
    aliases.add(a.endsWith('s ') ? `${a.slice(0, -2)} ` : `${a.slice(0, -1)}s `);
  return [...aliases];
}

export function detectIntent(
  question: string,
  exercises: readonly { exerciseId: string; name: string }[],
): Intent {
  const q = normalize(question);
  const sections = new Set<Section>(['profile']);
  for (const rule of RULES) if (rule.words.test(q)) rule.sections.forEach((s) => sections.add(s));

  // Longest alias per exercise, with its position in the question.
  const matches: { id: string; start: number; end: number }[] = [];
  for (const e of exercises) {
    let best: { start: number; end: number } | undefined;
    for (const a of exerciseAliases(e.name)) {
      const start = q.indexOf(a);
      if (start >= 0 && (!best || a.length > best.end - best.start))
        best = { start, end: start + a.length };
    }
    if (best) matches.push({ id: e.exerciseId, ...best });
  }
  // Most specific (longest) first; a match inside an already accepted one is the same mention.
  matches.sort((a, b) => b.end - b.start - (a.end - a.start));
  const accepted: typeof matches = [];
  for (const m of matches)
    if (!accepted.some((a) => m.start < a.end - 1 && a.start < m.end - 1)) accepted.push(m);
  const exerciseIds = accepted.slice(0, 2).map((m) => m.id);
  if (exerciseIds.length) sections.add('exercise_focus');

  if (sections.size === 1) sections.add('snapshot');
  return { sections, exerciseIds };
}
