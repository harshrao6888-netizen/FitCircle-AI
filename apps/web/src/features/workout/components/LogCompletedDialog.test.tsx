import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { timesFromInputs } from '../loggedTimes';
import { LogCompletedDialog } from './LogCompletedDialog';

/** 21 Dec 2026, 18:30 local time. */
const now = new Date(2026, 11, 21, 18, 30);

describe('timesFromInputs', () => {
  it('turns two times today into ISO start and finish', () => {
    expect(timesFromInputs('16:30', '17:30', now)).toEqual({
      startedAt: new Date(2026, 11, 21, 16, 30).toISOString(),
      completedAt: new Date(2026, 11, 21, 17, 30).toISOString(),
    });
  });

  it('rejects a start that is not before the finish', () => {
    expect(timesFromInputs('17:30', '17:30', now)).toEqual({
      error: 'Start must be before finish',
    });
  });

  it('rejects a finish in the future', () => {
    expect(timesFromInputs('18:00', '19:00', now)).toEqual({
      error: "Finish can't be in the future",
    });
  });

  it('rejects an empty time', () => {
    expect(timesFromInputs('', '17:30', now)).toEqual({ error: 'Enter both times' });
  });
});

describe('LogCompletedDialog', () => {
  it('defaults to the last hour and saves those times', () => {
    const onSave = vi.fn();
    render(
      <LogCompletedDialog open onOpenChange={() => {}} onSave={onSave} now={now} setsToSave={8} />,
    );
    expect(screen.getByLabelText('Finished at')).toHaveValue('18:30');
    expect(screen.getByLabelText('Started at')).toHaveValue('17:30');
    expect(screen.getByText('Duration: 1 h 0 min')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({
      startedAt: new Date(2026, 11, 21, 17, 30).toISOString(),
      completedAt: new Date(2026, 11, 21, 18, 30).toISOString(),
    });
  });

  it('keeps the default start within today', () => {
    const early = new Date(2026, 11, 21, 0, 20);
    render(
      <LogCompletedDialog
        open
        onOpenChange={() => {}}
        onSave={() => {}}
        now={early}
        setsToSave={1}
      />,
    );
    expect(screen.getByLabelText('Started at')).toHaveValue('00:00');
  });

  it('shows the error and blocks Save when the times are invalid', () => {
    const onSave = vi.fn();
    render(
      <LogCompletedDialog open onOpenChange={() => {}} onSave={onSave} now={now} setsToSave={8} />,
    );
    fireEvent.change(screen.getByLabelText('Started at'), { target: { value: '18:30' } });
    expect(screen.getByText('Start must be before finish')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('says how many sets will be saved, so planned sets not done can be removed first', () => {
    render(
      <LogCompletedDialog
        open
        onOpenChange={() => {}}
        onSave={() => {}}
        now={now}
        setsToSave={8}
      />,
    );
    expect(
      screen.getByText("8 sets will be saved as done. Remove any you didn't do first."),
    ).toBeInTheDocument();
  });

  it('blocks Save when no set has numbers', () => {
    render(
      <LogCompletedDialog
        open
        onOpenChange={() => {}}
        onSave={() => {}}
        now={now}
        setsToSave={0}
      />,
    );
    expect(
      screen.getByText('Enter reps or a time for at least one set first.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
