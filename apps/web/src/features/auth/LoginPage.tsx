import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import type { z } from 'zod';
import { Field } from '@/components/form/Field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authErrorMessage, login } from '@/services/auth';
import { NewPasswordForm } from './NewPasswordForm';
import { loginSchema } from './schemas';
import { AUTH_QUERY_KEY } from './useAuth';

type Values = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const [error, setError] = useState<string>();
  const [challenge, setChallenge] = useState<{ needsName: boolean }>();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(undefined);
    try {
      const result = await login(email, password);
      if (result.step === 'new_password_required') {
        setChallenge({ needsName: result.missingAttributes.includes('name') });
        return;
      }
      if (result.step === 'confirm_sign_up') {
        navigate(`/verify-email?email=${encodeURIComponent(email)}`, {
          state: { notice: 'Verify your email to finish signing in.' },
        });
        return;
      }
      await finish();
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  async function finish() {
    await qc.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    navigate(from, { replace: true });
  }

  if (challenge)
    return <NewPasswordForm needsName={challenge.needsName} onDone={() => void finish()} />;

  return (
    <>
      <h1 className="text-xl font-bold">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to log your workouts.</p>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {notice && <Alert variant="success">{notice}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" inputMode="email" {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...register('password')} />
        </Field>
        <div className="-mt-1 text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to FitCircle?{' '}
        <Link to="/register" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
