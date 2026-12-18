import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import type { z } from 'zod';
import { Field } from '@/components/form/Field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authErrorMessage, confirmPasswordReset, requestPasswordReset } from '@/services/auth';
import { resetConfirmSchema, resetRequestSchema } from './schemas';

function RequestStep({ onSent }: { onSent: (email: string) => void }) {
  const [error, setError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetRequestSchema>>({ resolver: zodResolver(resetRequestSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(undefined);
    try {
      await requestPasswordReset(email);
      onSent(email);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
      {error && <Alert variant="error">{error}</Alert>}
      <Field label="Email" error={errors.email?.message}>
        <Input type="email" autoComplete="email" inputMode="email" {...register('email')} />
      </Field>
      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Sending…' : 'Send reset code'}
      </Button>
    </form>
  );
}

function ConfirmStep({ email }: { email: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetConfirmSchema>>({ resolver: zodResolver(resetConfirmSchema) });

  const onSubmit = handleSubmit(async ({ code, password }) => {
    setError(undefined);
    try {
      await confirmPasswordReset(email, code, password);
      navigate('/login', {
        replace: true,
        state: { notice: 'Password updated. Sign in with your new password.' },
      });
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
      {/* Same message whether or not the account exists, to avoid revealing registered emails. */}
      <Alert variant="info">If an account exists for {email}, we've emailed a 6-digit code.</Alert>
      {error && <Alert variant="error">{error}</Alert>}
      <Field label="Reset code" error={errors.code?.message}>
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          {...register('code')}
        />
      </Field>
      <Field label="New password" error={errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...register('password')} />
      </Field>
      <Field label="Confirm new password" error={errors.confirmPassword?.message}>
        <Input type="password" autoComplete="new-password" {...register('confirmPassword')} />
      </Field>
      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Updating…' : 'Set new password'}
      </Button>
    </form>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState<string>();
  return (
    <>
      <h1 className="text-xl font-bold">Reset your password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {email
          ? 'Enter the code and choose a new password.'
          : "We'll email you a code to reset it."}
      </p>
      {email ? <ConfirmStep email={email} /> : <RequestStep onSent={setEmail} />}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
