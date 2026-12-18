import { describe, expect, it } from 'vitest';
import { BASE_ENV } from '../test/helpers';
import { ConfigError, loadConfig } from './env';

describe('loadConfig', () => {
  it('parses a valid development environment with defaults', () => {
    const c = loadConfig({ ...BASE_ENV, NODE_ENV: 'development' });
    expect(c.port).toBe(4000);
    expect(c.ai.provider).toBe('mock');
    expect(c.ai.dailyMessageLimit).toBe(20);
    expect(c.ai.maxOutputTokens).toBe(800);
    expect(c.corsOrigins).toEqual(['http://localhost:5173']);
  });

  it('treats empty strings as unset', () => {
    const c = loadConfig({ ...BASE_ENV, OPENAI_API_KEY: '', OPENAI_MODEL: '  ' });
    expect(c.ai.openaiApiKey).toBeUndefined();
    expect(c.ai.openaiModel).toBeUndefined();
  });

  it('parses a comma-separated origin list', () => {
    const c = loadConfig({
      ...BASE_ENV,
      FRONTEND_URL: 'http://localhost:5173, https://app.example.com',
    });
    expect(c.corsOrigins).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });

  it('rejects missing or invalid required values', () => {
    expect(() => loadConfig({ ...BASE_ENV, AWS_REGION: undefined })).toThrow(ConfigError);
    expect(() => loadConfig({ ...BASE_ENV, DYNAMODB_TABLE_PREFIX: 'Bad_Prefix' })).toThrow(
      ConfigError,
    );
    expect(() => loadConfig({ ...BASE_ENV, FRONTEND_URL: 'not a url' })).toThrow(ConfigError);
  });

  it('enforces production requirements', () => {
    const prod = {
      ...BASE_ENV,
      NODE_ENV: 'production',
      DYNAMODB_TABLE_PREFIX: 'fitcircle-prod',
      COGNITO_USER_POOL_ID: undefined,
      COGNITO_CLIENT_ID: undefined,
    };
    try {
      loadConfig(prod);
      expect.unreachable();
    } catch (e) {
      const issues = (e as ConfigError).issues.join('\n');
      expect(issues).toContain('COGNITO_USER_POOL_ID');
      expect(issues).toContain('DYNAMODB_ENDPOINT');
      expect(issues).toContain('AI_PROVIDER');
    }
    const ok = loadConfig({
      ...prod,
      DYNAMODB_ENDPOINT: undefined,
      COGNITO_USER_POOL_ID: 'ap-south-1_abc',
      COGNITO_CLIENT_ID: 'client',
      AI_PROVIDER: 'openai',
    });
    expect(ok.isProduction).toBe(true);
  });

  it('requires a well-formed Cognito pool in every environment', () => {
    expect(() => loadConfig({ ...BASE_ENV, COGNITO_USER_POOL_ID: undefined })).toThrow(ConfigError);
    expect(() => loadConfig({ ...BASE_ENV, COGNITO_USER_POOL_ID: 'not-a-pool' })).toThrow(
      ConfigError,
    );
    expect(() => loadConfig({ ...BASE_ENV, COGNITO_CLIENT_ID: '' })).toThrow(ConfigError);
  });

  it('never includes secret values in error messages', () => {
    try {
      loadConfig({ ...BASE_ENV, OPENAI_API_KEY: 'sk-secret-value', AI_MAX_OUTPUT_TOKENS: 'abc' });
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain('sk-secret-value');
    }
  });
});
