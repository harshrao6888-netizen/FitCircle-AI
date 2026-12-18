import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING } from '../../../test/db';

const { app, bearer } = integrationApp('goals');

describe('goals API', () => {
  let firstGoalId: string;

  beforeAll(async () => {
    const res = await request(app).patch('/api/v1/profile').set(bearer('user-a')).send(ONBOARDING);
    firstGoalId = res.body.data.currentGoalId;
  });

  it('requires onboarding before creating goals', async () => {
    const res = await request(app)
      .post('/api/v1/goals')
      .set(bearer('no-profile'))
      .send({ goalType: 'fat_loss' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });

  it('changing goal supersedes the old one and updates the profile', async () => {
    const res = await request(app)
      .post('/api/v1/goals')
      .set(bearer('user-a'))
      .send({ goalType: 'fat_loss', targetWeightKg: 58 });
    expect(res.status).toBe(201);
    const newGoal = res.body.data;

    const goals = (await request(app).get('/api/v1/goals').set(bearer('user-a'))).body.data;
    expect(goals.map((g: { status: string }) => g.status)).toEqual(['active', 'superseded']);
    expect(goals[1]).toMatchObject({ goalId: firstGoalId, goalType: 'strength_improvement' });
    expect(goals[1].endedAt).toBeDefined();

    const profile = (await request(app).get('/api/v1/profile').set(bearer('user-a'))).body.data;
    expect(profile).toMatchObject({
      currentGoalId: newGoal.goalId,
      currentGoalType: 'fat_loss',
      targetWeightKg: 58,
    });
  });

  it('a goal without target clears the profile target', async () => {
    await request(app)
      .post('/api/v1/goals')
      .set(bearer('user-a'))
      .send({ goalType: 'general_fitness' });
    const profile = (await request(app).get('/api/v1/profile').set(bearer('user-a'))).body.data;
    expect(profile.targetWeightKg).toBeUndefined();
  });

  it('edits the target weight of the active goal only', async () => {
    const profile = (await request(app).get('/api/v1/profile').set(bearer('user-a'))).body.data;
    const ok = await request(app)
      .patch(`/api/v1/goals/${profile.currentGoalId}`)
      .set(bearer('user-a'))
      .send({ targetWeightKg: 61 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.targetWeightKg).toBe(61);
    expect(
      (await request(app).get('/api/v1/profile').set(bearer('user-a'))).body.data.targetWeightKg,
    ).toBe(61);

    const old = await request(app)
      .patch(`/api/v1/goals/${firstGoalId}`)
      .set(bearer('user-a'))
      .send({ targetWeightKg: 50 });
    expect(old.status).toBe(409);

    const cleared = await request(app)
      .patch(`/api/v1/goals/${profile.currentGoalId}`)
      .set(bearer('user-a'))
      .send({ targetWeightKg: null });
    expect(cleared.body.data.targetWeightKg).toBeUndefined();
  });

  it("returns 404 for another user's goal and for malformed IDs", async () => {
    await request(app).patch('/api/v1/profile').set(bearer('user-b')).send(ONBOARDING);
    const res = await request(app)
      .patch(`/api/v1/goals/${firstGoalId}`)
      .set(bearer('user-b'))
      .send({ targetWeightKg: 70 });
    expect(res.status).toBe(404);
    const bad = await request(app)
      .patch('/api/v1/goals/not-an-id')
      .set(bearer('user-b'))
      .send({ targetWeightKg: 70 });
    expect(bad.status).toBe(400);
    const list = (await request(app).get('/api/v1/goals').set(bearer('user-b'))).body.data;
    expect(list).toHaveLength(1);
  });
});
