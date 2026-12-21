import { AI_CONSENT_VERSION, type Profile } from '@fitcircle/shared';

/** Consent is current only when granted for today's consent version. */
export const isPersonalized = (p: Pick<Profile, 'aiConsent'> | null | undefined) =>
  p?.aiConsent?.granted === true && p.aiConsent.version === AI_CONSENT_VERSION;

/** The user must decide (again) when they never answered or the shared data changed. */
export const needsConsentDecision = (p: Pick<Profile, 'aiConsent'> | null | undefined) =>
  !p?.aiConsent || p.aiConsent.version !== AI_CONSENT_VERSION;
