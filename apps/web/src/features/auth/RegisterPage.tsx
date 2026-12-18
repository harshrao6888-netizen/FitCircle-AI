import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import type { z } from 'zod';
import { Field } from '@/components/form/Field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authErrorMessage, register as registerUser } from '@/services/auth';
import { registerSchema } from './schemas';

type Values = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async ({ name, email, password }) => {
    setError(undefined);
    try {
      await registerUser(name, email, password);
      navigate(`/verify-email?email=${encodeURIComponent(email)}`, {
        state: { notice: `We sent a 6-digit code to ${email}.` },
      });
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  return (
    <>
      <h1 className="text-xl font-bold">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Track workouts, progress and get AI coaching.
      </p>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        <Field label="Name" error={errors.name?.message}>
          <Input autoComplete="name" {...register('name')} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" inputMode="email" {...register('email')} />
        </Field>
        <Field
          label="Password"
          error={errors.password?.message}
          hint="At least 8 characters, with upper- and lower-case letters and a number."
        >
          <Input type="password" autoComplete="new-password" {...register('password')} />
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword?.message}>
          <Input type="password" autoComplete="new-password" {...register('confirmPassword')} />
        </Field>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
        <p className="text-xs text-muted-foreground">
          FitCircle AI gives general fitness guidance and is not a medical service.
        </p>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
