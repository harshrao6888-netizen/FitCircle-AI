import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { Field } from '@/components/form/Field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authErrorMessage, resendVerificationCode, verifyEmail } from '@/services/auth';
import { verifySchema } from './schemas';

type Values = z.infer<typeof verifySchema>;

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string | undefined>(
    (location.state as { notice?: string } | null)?.notice,
  );
  const [resending, setResending] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(verifySchema),
    defaultValues: { email: params.get('email') ?? '', code: '' },
  });

  const onSubmit = handleSubmit(async ({ email, code }) => {
    setError(undefined);
    try {
      await verifyEmail(email, code);
      navigate('/login', {
        replace: true,
        state: { notice: 'Email verified. You can sign in now.' },
      });
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  const resend = async () => {
    if (!(await trigger('email'))) return;
    setResending(true);
    setError(undefined);
    try {
      await resendVerificationCode(getValues('email'));
      setNotice('A new code is on its way. Check your inbox and spam folder.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <h1 className="text-xl font-bold">Verify your email</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter the 6-digit code we emailed you.</p>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {notice && <Alert variant="success">{notice}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" inputMode="email" {...register('email')} />
        </Field>
        <Field label="Verification code" error={errors.code?.message}>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-center text-lg tracking-[0.5em]"
            {...register('code')}
          />
        </Field>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Verifying…' : 'Verify email'}
        </Button>
        <Button type="button" variant="ghost" onClick={resend} disabled={resending}>
          {resending ? 'Sending…' : 'Resend code'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link to="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
