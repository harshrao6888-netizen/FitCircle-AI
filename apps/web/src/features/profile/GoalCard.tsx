import {
  displayWeight,
  FITNESS_GOAL_LABELS,
  FITNESS_GOALS,
  parseWeight,
  weightUnit,
  type FitnessGoal,
  type Profile,
} from '@fitcircle/shared';
import { History, Target } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ChoiceGroup } from '@/components/form/ChoiceGroup';
import { Field } from '@/components/form/Field';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/apiClient';
import { useChangeGoal, useGoals, useUpdateGoal } from './api';

const dateFmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function parseTarget(
  raw: string,
  profile: Profile,
): { ok: true; kg: number | null } | { ok: false; error: string } {
  if (raw.trim() === '') return { ok: true, kg: null };
  const n = Number(raw);
  const kg = Number.isFinite(n) ? parseWeight(n, profile.unitSystem) : NaN;
  if (!Number.isFinite(kg) || kg < 20 || kg > 400)
    return { ok: false, error: 'Enter a realistic weight' };
  return { ok: true, kg };
}

export function GoalCard({ profile }: { profile: Profile }) {
  const unit = weightUnit(profile.unitSystem);
  const goals = useGoals();
  const changeGoal = useChangeGoal();
  const updateGoal = useUpdateGoal();
  const [dialog, setDialog] = useState<'change' | 'target' | null>(null);
  const [goalType, setGoalType] = useState<FitnessGoal>(profile.currentGoalType);
  const [target, setTarget] = useState('');
  const [targetError, setTargetError] = useState<string>();

  const open = (which: 'change' | 'target') => {
    setGoalType(profile.currentGoalType);
    setTarget(
      profile.targetWeightKg
        ? String(displayWeight(profile.targetWeightKg, profile.unitSystem))
        : '',
    );
    setTargetError(undefined);
    setDialog(which);
  };

  const submit = async () => {
    const parsed = parseTarget(target, profile);
    if (!parsed.ok) return setTargetError(parsed.error);
    try {
      if (dialog === 'change') {
        await changeGoal.mutateAsync({ goalType, targetWeightKg: parsed.kg ?? undefined });
        toast.success('Goal updated. Your previous goal is kept in your history.');
      } else {
        await updateGoal.mutateAsync({ goalId: profile.currentGoalId, targetWeightKg: parsed.kg });
        toast.success('Target weight updated.');
      }
      setDialog(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save. Please try again.');
    }
  };

  const pending = changeGoal.isPending || updateGoal.isPending;
  const history = goals.data?.filter((g) => g.status === 'superseded') ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="size-5 text-primary" aria-hidden /> Fitness goal
        </CardTitle>
        <CardDescription>Your goal personalises your dashboard and AI coach.</CardDescription>
      </CardHeader>
      <dl className="grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-muted-foreground">Current goal</dt>
          <dd className="font-semibold">{FITNESS_GOAL_LABELS[profile.currentGoalType]}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Target weight</dt>
          <dd className="font-semibold tabular">
            {profile.targetWeightKg
              ? `${displayWeight(profile.targetWeightKg, profile.unitSystem)} ${unit}`
              : 'Not set'}
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => open('change')}>
          Change goal
        </Button>
        <Button variant="outline" onClick={() => open('target')}>
          Edit target weight
        </Button>
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <History className="size-4" aria-hidden /> Previous goals
        </h3>
        {goals.isPending ? (
          <Skeleton className="h-5 w-40" />
        ) : history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No previous goals yet.</p>
        ) : (
          <ul className="grid gap-1.5 text-sm">
            {history.map((g) => (
              <li key={g.goalId} className="flex justify-between gap-2">
                <span>{FITNESS_GOAL_LABELS[g.goalType]}</span>
                <span className="text-muted-foreground tabular">
                  {dateFmt.format(new Date(g.startedAt))} –{' '}
                  {g.endedAt ? dateFmt.format(new Date(g.endedAt)) : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === 'change' ? 'Change your goal' : 'Edit target weight'}
            </DialogTitle>
          </DialogHeader>
          {dialog === 'change' && (
            <ChoiceGroup
              label="New goal"
              value={goalType}
              onChange={setGoalType}
              choices={FITNESS_GOALS.map((g) => ({ value: g, label: FITNESS_GOAL_LABELS[g] }))}
            />
          )}
          <Field
            label={`Target weight (${unit})`}
            optional
            error={targetError}
            hint="Leave empty for no target."
          >
            <Input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
