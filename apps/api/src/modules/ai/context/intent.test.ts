import { describe, expect, it } from 'vitest';
import { detectIntent, exerciseAliases } from './intent';

const library = [
  { exerciseId: 'sys_barbell-bench-press', name: 'Barbell Bench Press' },
  { exerciseId: 'sys_incline-dumbbell-bench-press', name: 'Incline Dumbbell Bench Press' },
  { exerciseId: 'sys_pull-up', name: 'Pull-up' },
  { exerciseId: 'sys_barbell-squat', name: 'Barbell Back Squat' },
];

const sections = (q: string) => [...detectIntent(q, library).sections].sort();

describe('exerciseAliases', () => {
  it('drops the equipment prefix and handles plurals', () => {
    expect(exerciseAliases('Barbell Bench Press')).toEqual(
      expect.arrayContaining([' barbell bench press ', ' bench press ']),
    );
    expect(exerciseAliases('Pull-up')).toEqual(expect.arrayContaining([' pull up ', ' pull ups ']));
  });
});

describe('detectIntent', () => {
  it('falls back to profile and a snapshot for general questions', () => {
    expect(sections('What should I eat before training?')).toEqual(['profile', 'snapshot']);
  });

  it('maps keywords to sections', () => {
    expect(sections('Am I making progress this month?')).toEqual([
      'consistency',
      'profile',
      'prs_recent',
      'recent_training',
    ]);
    expect(sections('How often did I miss workouts?')).toEqual([
      'consistency',
      'profile',
      'schedule',
    ]);
    expect(sections('Can you improve my workout split?')).toEqual(
      expect.arrayContaining(['muscle_balance', 'routines']),
    );
    expect(sections('How is my weight loss going?')).toEqual(['profile', 'weight_trend']);
  });

  it('matches exercises by name or alias, most specific first', () => {
    const i = detectIntent('Why is my bench press stuck?', library);
    expect(i.exerciseIds).toEqual(['sys_barbell-bench-press']);
    expect(i.sections.has('exercise_focus')).toBe(true);
    expect(detectIntent('how many pull ups should I do', library).exerciseIds).toEqual([
      'sys_pull-up',
    ]);
    expect(
      detectIntent('incline dumbbell bench press vs back squats?', library).exerciseIds,
    ).toEqual(['sys_incline-dumbbell-bench-press', 'sys_barbell-squat']);
  });

  it('does not match partial words', () => {
    expect(detectIntent('I want to impress people', library).exerciseIds).toEqual([]);
  });
});
