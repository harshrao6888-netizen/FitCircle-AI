import type { WorkoutSession } from '@fitcircle/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ExerciseLogCard } from './ExerciseLogCard';

const initial: WorkoutSession = {
  sessionId: 'S1',
  status: 'in_progress',
  startedAt: 't',
  localDate: '2026-12-18',
  version: 1,
  createdAt: 't',
  updatedAt: 't',
  exercises: [
    {
      entryId: 'E1',
      exerciseId: 'sys_barbell-bench-press',
      order: 0,
      skipped: false,
      restSec: 90,
      snapshot: {
        name: 'Bench Press',
        trackingType: 'weight_reps',
        primaryMuscle: 'chest',
        equipment: 'barbell',
      },
      sets: [{ setId: 'A', completed: false, target: { reps: 8, weightKg: 60 } }],
    },
  ],
};

function Harness({
  onSetDone,
  onChange,
}: {
  onSetDone: (s: number) => void;
  onChange: (s: WorkoutSession) => void;
}) {
  const [session, setSession] = useState(initial);
  return (
    <ExerciseLogCard
      exercise={session.exercises[0]!}
      index={0}
      count={1}
      units="imperial"
      previous={{
        sessionId: 'P',
        completedAt: 't',
        localDate: '2026-12-11',
        sets: [{ weightKg: 56.699, reps: 10 }],
      }}
      update={(fn) =>
        setSession((s) => {
          const next = fn(s);
          onChange(next);
          return next;
        })
      }
      onSetDone={onSetDone}
    />
  );
}

describe('ExerciseLogCard', () => {
  it('logs weight in display units, marks a set done and starts the rest timer', () => {
    const onSetDone = vi.fn();
    const onChange = vi.fn();
    render(<Harness onSetDone={onSetDone} onChange={onChange} />);

    expect(screen.getByText(/Last time/)).toHaveTextContent('125 lb × 10');
    const weight = screen.getByLabelText('Set 1 weight (lb)');
    expect(weight).toHaveAttribute('placeholder', '132.3');

    fireEvent.focus(weight);
    fireEvent.change(weight, { target: { value: '135' } });
    expect(onChange.mock.lastCall![0].exercises[0].sets[0].weightKg).toBe(61.235);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Set 1 done' }));
    expect(onSetDone).toHaveBeenCalledWith(90);
    const set = onChange.mock.lastCall![0].exercises[0].sets[0];
    expect(set).toMatchObject({ completed: true, reps: 8, weightKg: 61.235 });
    expect(screen.getByRole('checkbox', { name: 'Set 1 done' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: /Add set/ }));
    expect(screen.getByLabelText('Set 2 reps')).toHaveValue('8');
  });
});
