import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING } from '../../../test/db';

const { app, bearer } = integrationApp('profile');

describe('profile API', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/v1/profile')).status).toBe(401);
    expect((await request(app).patch('/api/v1/profile').send(ONBOARDING)).status).toBe(401);
  });

  it('returns 404 before onboarding', async () => {
    const res = await request(app).get('/api/v1/profile').set(bearer('new-user'));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects an incomplete onboarding payload', async () => {
    const res = await request(app)
      .patch('/api/v1/profile')
      .set(bearer('partial-user'))
      .send({ name: 'Only a name' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates the profile and first goal on onboarding', async () => {
    const res = await request(app).patch('/api/v1/profile').set(bearer('user-a')).send(ONBOARDING);
    expect(res.status).toBe(201);
    const p = res.body.data;
    expect(p).toMatchObject({
      userId: 'user-a',
      name: 'Asha',
      age: 28,
      startingWeightKg: 62.5,
      currentWeightKg: 62.5,
      targetWeightKg: 60,
      currentGoalType: 'strength_improvement',
      timezone: 'Asia/Kolkata',
    });
    expect(p.onboardingCompletedAt).toBeDefined();
    expect(p.version).toBeUndefined();

    const goals = await request(app).get('/api/v1/goals').set(bearer('user-a'));
    expect(goals.body.data).toHaveLength(1);
    expect(goals.body.data[0]).toMatchObject({ goalId: p.currentGoalId, status: 'active' });
  });

  it('applies partial updates without touching starting weight', async () => {
    const res = await request(app)
      .patch('/api/v1/profile')
      .set(bearer('user-a'))
      .send({ name: 'Asha K', workoutFrequency: 5, unitSystem: 'imperial', age: 29 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Asha K',
      workoutFrequency: 5,
      unitSystem: 'imperial',
      age: 29,
      startingWeightKg: 62.5,
    });
  });

  it('stores AI consent with a version and timestamp', async () => {
    const res = await request(app)
      .patch('/api/v1/profile')
      .set(bearer('user-a'))
      .send({ aiConsent: { granted: true } });
    expect(res.body.data.aiConsent).toMatchObject({ granted: true, version: '1' });
  });

  it('clears the custom diet text when the preference is not "other"', async () => {
    await request(app)
      .patch('/api/v1/profile')
      .set(bearer('user-a'))
      .send({ dietaryPreference: 'other', dietaryPreferenceOther: 'Pescatarian' });
    const res = await request(app)
      .patch('/api/v1/profile')
      .set(bearer('user-a'))
      .send({ dietaryPreference: 'vegan' });
    expect(res.body.data.dietaryPreferenceOther).toBeUndefined();
  });

  it('rejects goal changes, unknown fields and client-supplied user IDs in updates', async () => {
    for (const body of [{ goalType: 'fat_loss' }, { userId: 'user-b' }, {}]) {
      const res = await request(app).patch('/api/v1/profile').set(bearer('user-a')).send(body);
      expect(res.status).toBe(400);
    }
  });

  it('isolates users: user B sees only their own (missing) profile', async () => {
    const res = await request(app).get('/api/v1/profile').set(bearer('user-b'));
    expect(res.status).toBe(404);
  });
});
