import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Field } from '@/components/form/Field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authErrorMessage, completeNewPassword } from '@/services/auth';
import { newPasswordSchema } from './schemas';

type Values = z.infer<typeof newPasswordSchema>;

/** First sign-in for users an admin created in the Cognito console. */
export function NewPasswordForm({ needsName, onDone }: { needsName: boolean; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(newPasswordSchema) });

  const onSubmit = handleSubmit(async ({ name, password }) => {
    if (needsName && !name) return setFieldError('name', { message: 'Enter your name' });
    setError(undefined);
    try {
      await completeNewPassword(password, needsName ? name : undefined);
      onDone();
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  return (
    <>
      <h1 className="text-xl font-bold">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Your account was set up for you. Pick your own password to continue.
      </p>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        {needsName && (
          <Field label="Name" error={errors.name?.message}>
            <Input autoComplete="name" {...register('name')} />
          </Field>
        )}
        <Field
          label="New password"
          error={errors.password?.message}
          hint="At least 8 characters, with upper- and lower-case letters and a number."
        >
          <Input type="password" autoComplete="new-password" {...register('password')} />
        </Field>
        <Field label="Confirm new password" error={errors.confirmPassword?.message}>
          <Input type="password" autoComplete="new-password" {...register('confirmPassword')} />
        </Field>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Set password and continue'}
        </Button>
      </form>
    </>
  );
}
