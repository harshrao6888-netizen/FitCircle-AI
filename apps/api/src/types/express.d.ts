// Express merges this global namespace into its Request type.
declare global {
  namespace Express {
    interface Request {
      /** Parsed values from the `validate` middleware. */
      valid?: { body?: unknown; query?: unknown; params?: unknown };
      /** Set by the `authenticate` middleware from a verified Cognito access token. */
      auth?: { userId: string; username: string; accessToken: string };
    }
  }
}

export {};
