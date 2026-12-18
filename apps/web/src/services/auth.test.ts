import { describe, expect, it, vi } from 'vitest';

vi.mock('aws-amplify', () => ({ Amplify: { configure: vi.fn() } }));
vi.mock('aws-amplify/auth', () => ({}));

const { authErrorMessage } = await import('./auth');
const err = (name: string, message = '') => Object.assign(new Error(message), { name });

describe('authErrorMessage', () => {
  it('keeps wrong-credential and unknown-user errors identical', () => {
    expect(authErrorMessage(err('NotAuthorizedException', 'Incorrect username or password.'))).toBe(
      'Incorrect email or password.',
    );
    expect(authErrorMessage(err('UserNotFoundException'))).toBe('Incorrect email or password.');
  });

  it('explains expired temporary passwords and disabled users', () => {
    expect(
      authErrorMessage(
        err(
          'NotAuthorizedException',
          'Temporary password has expired and must be reset by an administrator.',
        ),
      ),
    ).toMatch(/temporary password has expired/i);
    expect(authErrorMessage(err('NotAuthorizedException', 'User is disabled.'))).toBe(
      'This account has been disabled.',
    );
  });
});
