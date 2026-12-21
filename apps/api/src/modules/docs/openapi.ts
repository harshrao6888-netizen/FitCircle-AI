import {
  accountDeleteSchema,
  aiConversationCreateSchema,
  aiListQuerySchema,
  aiMessageCreateSchema,
  exerciseCreateSchema,
  exerciseListQuerySchema,
  exerciseUpdateSchema,
  goalCreateSchema,
  goalUpdateSchema,
  onboardingSchema,
  profileUpdateSchema,
  routineCreateSchema,
  routineDuplicateSchema,
  routineListQuerySchema,
  routineUpdateSchema,
  historyQuerySchema,
  progressCreateSchema,
  progressListQuerySchema,
  progressUpdateSchema,
  recordsQuerySchema,
  workoutCompleteSchema,
  workoutStartSchema,
  workoutUpdateSchema,
} from '@fitcircle/shared';
import { z } from 'zod';
import { aiConversationParamsSchema } from '../ai/ai.schemas';
import { exerciseParamsSchema } from '../exercises/exercises.schemas';
import { goalParamsSchema } from '../goals/goals.schemas';
import { healthQuerySchema } from '../health/health.schemas';
import { routineParamsSchema } from '../routines/routines.schemas';
import { progressParamsSchema } from '../progress/progress.schemas';
import { workoutParamsSchema } from '../workouts/workouts.schemas';

interface RouteDoc {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  summary: string;
  tag: string;
  auth?: boolean;
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodType;
  /** Success status and description. Response bodies follow the `{ data, meta }` envelope. */
  success: [number, string];
}

/** Keep in step with the routers; a test checks every mounted route is documented. */
export const ROUTES: RouteDoc[] = [
  {
    method: 'get',
    path: '/dashboard',
    summary: "Today's plan, this week, consistency, weight, recent PRs and workouts",
    tag: 'Dashboard',
    success: [200, 'Dashboard (packages/shared/src/types/dashboard.ts)'],
  },
  {
    method: 'get',
    path: '/health',
    summary: 'Liveness check',
    tag: 'System',
    auth: false,
    query: healthQuerySchema,
    success: [200, 'Healthy'],
  },
  {
    method: 'get',
    path: '/profile',
    summary: 'Get my profile (404 before onboarding)',
    tag: 'Profile',
    success: [200, 'Profile'],
  },
  {
    method: 'patch',
    path: '/profile',
    summary: 'Onboard (first call, full payload) or update my profile',
    tag: 'Profile',
    body: z.union([onboardingSchema, profileUpdateSchema]),
    success: [200, 'Profile (201 when onboarding creates it)'],
  },
  {
    method: 'get',
    path: '/goals',
    summary: 'Goal history, newest first',
    tag: 'Goals',
    success: [200, 'Goals'],
  },
  {
    method: 'post',
    path: '/goals',
    summary: 'Change goal (previous goal is superseded)',
    tag: 'Goals',
    body: goalCreateSchema,
    success: [201, 'New active goal'],
  },
  {
    method: 'patch',
    path: '/goals/{id}',
    summary: "Edit the active goal's target weight",
    tag: 'Goals',
    params: goalParamsSchema,
    body: goalUpdateSchema,
    success: [200, 'Goal'],
  },
  {
    method: 'get',
    path: '/exercises',
    summary: 'Library + my custom exercises',
    tag: 'Exercises',
    query: exerciseListQuerySchema,
    success: [200, 'Exercises'],
  },
  {
    method: 'post',
    path: '/exercises',
    summary: 'Create a custom exercise',
    tag: 'Exercises',
    body: exerciseCreateSchema,
    success: [201, 'Exercise'],
  },
  {
    method: 'get',
    path: '/exercises/{id}',
    summary: 'Get an exercise',
    tag: 'Exercises',
    params: exerciseParamsSchema,
    success: [200, 'Exercise'],
  },
  {
    method: 'patch',
    path: '/exercises/{id}',
    summary: 'Update my custom exercise',
    tag: 'Exercises',
    params: exerciseParamsSchema,
    body: exerciseUpdateSchema,
    success: [200, 'Exercise'],
  },
  {
    method: 'delete',
    path: '/exercises/{id}',
    summary: 'Archive my custom exercise',
    tag: 'Exercises',
    params: exerciseParamsSchema,
    success: [204, 'Archived'],
  },
  {
    method: 'get',
    path: '/routines',
    summary: 'List routines',
    tag: 'Routines',
    query: routineListQuerySchema,
    success: [200, 'Routines'],
  },
  {
    method: 'post',
    path: '/routines',
    summary: 'Create a routine',
    tag: 'Routines',
    body: routineCreateSchema,
    success: [201, 'Routine'],
  },
  {
    method: 'get',
    path: '/routines/{id}',
    summary: 'Get a routine',
    tag: 'Routines',
    params: routineParamsSchema,
    success: [200, 'Routine'],
  },
  {
    method: 'patch',
    path: '/routines/{id}',
    summary: 'Update a routine (optimistic version check)',
    tag: 'Routines',
    params: routineParamsSchema,
    body: routineUpdateSchema,
    success: [200, 'Routine'],
  },
  {
    method: 'delete',
    path: '/routines/{id}',
    summary: 'Archive a routine',
    tag: 'Routines',
    params: routineParamsSchema,
    success: [204, 'Archived'],
  },
  {
    method: 'post',
    path: '/routines/{id}/duplicate',
    summary: 'Duplicate a routine',
    tag: 'Routines',
    params: routineParamsSchema,
    body: routineDuplicateSchema,
    success: [201, 'Copy'],
  },
  {
    method: 'get',
    path: '/workouts',
    summary: 'Completed workouts, newest first (local-date filter, cursor paginated)',
    tag: 'Workouts',
    query: historyQuerySchema,
    success: [200, 'Workout list items; meta.nextCursor when there are more'],
  },
  {
    method: 'post',
    path: '/workouts',
    summary:
      'Start a workout (from a routine or empty). 409 ACTIVE_WORKOUT_EXISTS if one is active',
    tag: 'Workouts',
    body: workoutStartSchema,
    success: [201, 'Session plus previous performance per exercise'],
  },
  {
    method: 'get',
    path: '/workouts/active',
    summary: 'The workout in progress, or null',
    tag: 'Workouts',
    success: [200, 'Session plus previous performance, or null'],
  },
  {
    method: 'get',
    path: '/workouts/{id}',
    summary: 'Get a workout',
    tag: 'Workouts',
    params: workoutParamsSchema,
    success: [200, 'Session'],
  },
  {
    method: 'patch',
    path: '/workouts/{id}',
    summary: 'Autosave (in progress) or edit (completed) with an optimistic version check',
    tag: 'Workouts',
    params: workoutParamsSchema,
    body: workoutUpdateSchema,
    success: [200, 'Session'],
  },
  {
    method: 'post',
    path: '/workouts/{id}/complete',
    summary: 'Finish a workout (idempotent)',
    tag: 'Workouts',
    params: workoutParamsSchema,
    body: workoutCompleteSchema,
    success: [200, 'Completed session with summary'],
  },
  {
    method: 'post',
    path: '/workouts/{id}/discard',
    summary: 'Discard the workout in progress',
    tag: 'Workouts',
    params: workoutParamsSchema,
    success: [204, 'Discarded'],
  },
  {
    method: 'delete',
    path: '/workouts/{id}',
    summary: 'Delete a completed or discarded workout and its history',
    tag: 'Workouts',
    params: workoutParamsSchema,
    success: [204, 'Deleted'],
  },
  {
    method: 'get',
    path: '/exercises/{id}/history',
    summary: 'Past performances of an exercise, newest first, plus its PR item',
    tag: 'Records',
    params: exerciseParamsSchema,
    query: historyQuerySchema,
    success: [200, '{ entries, record }; meta.nextCursor when there are more'],
  },
  {
    method: 'get',
    path: '/records',
    summary: 'Personal records per exercise plus the 10 most recent',
    tag: 'Records',
    query: recordsQuerySchema,
    success: [200, '{ records, recent }'],
  },
  {
    method: 'get',
    path: '/progress',
    summary: 'Weight and measurement entries for a period, with stats',
    tag: 'Progress',
    query: progressListQuerySchema,
    success: [200, '{ entries, stats, from?, to }'],
  },
  {
    method: 'post',
    path: '/progress',
    summary: 'Log weight (one entry per date; 409 if the date exists)',
    tag: 'Progress',
    body: progressCreateSchema,
    success: [201, 'Entry'],
  },
  {
    method: 'patch',
    path: '/progress/{date}',
    summary: 'Update an entry (null clears an optional field)',
    tag: 'Progress',
    params: progressParamsSchema,
    body: progressUpdateSchema,
    success: [200, 'Entry'],
  },
  {
    method: 'delete',
    path: '/progress/{date}',
    summary: 'Delete an entry',
    tag: 'Progress',
    params: progressParamsSchema,
    success: [204, 'Deleted'],
  },
  {
    method: 'post',
    path: '/ai/conversations',
    summary: 'Start a coach conversation',
    tag: 'AI coach',
    body: aiConversationCreateSchema,
    success: [201, 'Conversation'],
  },
  {
    method: 'get',
    path: '/ai/conversations',
    summary: 'My conversations, newest first; meta has { available, dailyLimit, remainingToday }',
    tag: 'AI coach',
    query: aiListQuerySchema,
    success: [200, 'Conversations'],
  },
  {
    method: 'get',
    path: '/ai/conversations/{id}/messages',
    summary: 'Messages of a conversation, newest first',
    tag: 'AI coach',
    params: aiConversationParamsSchema,
    query: aiListQuerySchema,
    success: [200, 'Messages'],
  },
  {
    method: 'post',
    path: '/ai/conversations/{id}/messages',
    summary:
      'Ask the coach. Streams text/event-stream events meta, delta, done and error. Counts against the daily quota (429 AI_QUOTA_EXCEEDED); 503 AI_UNAVAILABLE when not configured',
    tag: 'AI coach',
    params: aiConversationParamsSchema,
    body: aiMessageCreateSchema,
    success: [200, 'SSE stream'],
  },
  {
    method: 'delete',
    path: '/ai/conversations/{id}',
    summary: 'Delete a conversation and its messages',
    tag: 'AI coach',
    params: aiConversationParamsSchema,
    success: [204, 'Deleted'],
  },
  {
    method: 'delete',
    path: '/account',
    summary: 'Delete my account and all data',
    tag: 'Account',
    body: accountDeleteSchema,
    success: [204, 'Deleted'],
  },
];

const jsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });

function parameters(schema: z.ZodObject | undefined, location: 'path' | 'query') {
  if (!schema) return [];
  const json = jsonSchema(schema) as { properties?: Record<string, object>; required?: string[] };
  return Object.entries(json.properties ?? {}).map(([name, s]) => ({
    name,
    in: location,
    required: location === 'path' || (json.required ?? []).includes(name),
    schema: s,
  }));
}

const errorResponse = {
  description: 'Error',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { path: { type: 'string' }, message: { type: 'string' } },
                },
              },
              requestId: { type: 'string' },
            },
            required: ['code', 'message'],
          },
        },
      },
    },
  },
};

export function buildOpenApi(version: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of ROUTES) {
    paths[r.path] ??= {};
    paths[r.path]![r.method] = {
      summary: r.summary,
      tags: [r.tag],
      ...(r.auth === false ? { security: [] } : {}),
      parameters: [...parameters(r.params, 'path'), ...parameters(r.query, 'query')],
      ...(r.body
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: jsonSchema(r.body) } },
            },
          }
        : {}),
      responses: {
        [r.success[0]]: { description: r.success[1] },
        default: errorResponse,
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'FitCircle AI API',
      version,
      description:
        'All endpoints except /health need a Cognito access token. Bodies use canonical units (kg, cm, seconds). ' +
        'Success responses are `{ data, meta? }`; response types live in packages/shared/src/types.',
    },
    servers: [{ url: '/api/v1' }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    },
    paths,
  };
}
