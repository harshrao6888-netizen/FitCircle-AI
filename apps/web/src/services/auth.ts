import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignIn,
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import type { WebEnv } from '@/config/env';

export function configureAuth(env: WebEnv) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: env.VITE_COGNITO_USER_POOL_ID,
        userPoolClientId: env.VITE_COGNITO_CLIENT_ID,
        loginWith: { email: true },
        signUpVerificationMethod: 'code',
        userAttributes: { email: { required: true }, name: { required: true } },
        passwordFormat: {
          minLength: 8,
          requireLowercase: true,
          requireUppercase: true,
          requireNumbers: true,
          requireSpecialCharacters: false,
        },
      },
    },
  });
}

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
}

/** Signed-in user, or null. Never throws for "not signed in". */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const { userId } = await getCurrentUser();
    const attrs = await fetchUserAttributes();
    return { userId, email: attrs.email ?? '', name: attrs.name ?? '' };
  } catch {
    return null;
  }
}

/** Current access token (refreshed automatically by Amplify when expired). */
export async function getAccessToken(): Promise<string | undefined> {
  try {
    const session = await fetchAuthSession();
    return session.tokens?.accessToken?.toString();
  } catch {
    return undefined;
  }
}

export type SignInResult =
  | { step: 'done' }
  | { step: 'confirm_sign_up' }
  /** Users created by an admin in the Cognito console must choose a new password first. */
  | { step: 'new_password_required'; missingAttributes: string[] };

export async function login(email: string, password: string): Promise<SignInResult> {
  const { nextStep } = await signIn({ username: email, password });
  switch (nextStep.signInStep) {
    case 'DONE':
      return { step: 'done' };
    case 'CONFIRM_SIGN_UP':
      return { step: 'confirm_sign_up' };
    case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
      return { step: 'new_password_required', missingAttributes: nextStep.missingAttributes ?? [] };
    default:
      // MFA and custom challenges are not enabled on the pool.
      throw new Error(`Unsupported sign-in step: ${nextStep.signInStep}`);
  }
}

/** Complete the admin-created-user challenge with a new password (and name, if Cognito lacks it). */
export async function completeNewPassword(newPassword: string, name?: string): Promise<void> {
  const { nextStep } = await confirmSignIn({
    challengeResponse: newPassword,
    options: name ? { userAttributes: { name } } : undefined,
  });
  if (nextStep.signInStep !== 'DONE')
    throw new Error(`Unsupported sign-in step: ${nextStep.signInStep}`);
}

export async function register(name: string, email: string, password: string) {
  await signUp({ username: email, password, options: { userAttributes: { email, name } } });
}

export const verifyEmail = (email: string, code: string) =>
  confirmSignUp({ username: email, confirmationCode: code });
export const resendVerificationCode = (email: string) => resendSignUpCode({ username: email });
export const requestPasswordReset = (email: string) => resetPassword({ username: email });
export const confirmPasswordReset = (email: string, code: string, newPassword: string) =>
  confirmResetPassword({ username: email, confirmationCode: code, newPassword });
export const logout = (global = false) => signOut({ global });

/** User-friendly messages for Cognito errors (by error name). */
export function authErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name;
  const message = (err as { message?: string })?.message ?? '';
  // eslint-disable-next-line no-console -- dev-only diagnostic; never runs in production builds
  if (import.meta.env.DEV) console.warn('[auth]', name, message);
  switch (name) {
    case 'NotAuthorizedException':
      // These reasons don't reveal whether an email is registered, so they are safe to show.
      if (/temporary password has expired/i.test(message))
        return 'Your temporary password has expired. Ask an admin to resend the invitation, or create a new account.';
      if (/user is disabled/i.test(message)) return 'This account has been disabled.';
      if (/attempts exceeded/i.test(message))
        return 'Too many failed attempts. Please wait a few minutes and try again.';
      return 'Incorrect email or password.';
    case 'UserNotFoundException':
      return 'Incorrect email or password.';
    case 'UsernameExistsException':
      return 'An account with this email already exists. Try signing in instead.';
    case 'CodeMismatchException':
      return 'That code is incorrect. Check the email and try again.';
    case 'ExpiredCodeException':
      return 'That code has expired. Request a new one.';
    case 'InvalidPasswordException':
      return 'Password must be at least 8 characters with upper- and lower-case letters and a number.';
    case 'LimitExceededException':
    case 'TooManyRequestsException':
    case 'TooManyFailedAttemptsException':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'UserAlreadyAuthenticatedException':
      return 'You are already signed in.';
    case 'NetworkError':
      return 'Unable to reach the sign-in service. Check your connection.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
