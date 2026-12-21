import { randomUUID } from 'node:crypto';
import { API_PREFIX } from '@fitcircle/shared';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { IdentityProvider } from './auth/identityProvider';
import type { TokenVerifier } from './auth/tokenVerifier';
import type { Config } from './config/env';
import type { Database } from './database/client';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authenticate } from './middleware/authenticate';
import { createGlobalRateLimiter, createUserRateLimiter } from './middleware/rateLimit';
import { accountRouter } from './modules/account/account.routes';
import { aiRouter } from './modules/ai/ai.routes';
import { AIService } from './modules/ai/AIService';
import { ContextBuilder } from './modules/ai/context/ContextBuilder';
import { ConversationRepository } from './modules/ai/conversations/ConversationRepository';
import { ConversationService } from './modules/ai/conversations/ConversationService';
import { MessageRepository } from './modules/ai/conversations/MessageRepository';
import { PromptManager } from './modules/ai/prompts/PromptManager';
import { createAIProvider, type AIProvider } from './modules/ai/provider';
import { UsageRepository } from './modules/ai/usage/UsageRepository';
import { UsageService } from './modules/ai/usage/UsageService';
import { ExercisesRepository } from './modules/exercises/exercises.repository';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { DashboardService, WINDOW_LIMIT } from './modules/dashboard/dashboard.service';
import { docsRouter } from './modules/docs/docs.routes';
import { exercisesRouter } from './modules/exercises/exercises.routes';
import { ExercisesService } from './modules/exercises/exercises.service';
import { goalsRouter } from './modules/goals/goals.routes';
import { healthRouter } from './modules/health/health.routes';
import { ProfileRepository } from './modules/profile/profile.repository';
import { profileRouter } from './modules/profile/profile.routes';
import { ProgressRepository } from './modules/progress/progress.repository';
import { progressRouter } from './modules/progress/progress.routes';
import { ProgressService } from './modules/progress/progress.service';
import { RecordsRepository } from './modules/records/records.repository';
import { recordsRouter } from './modules/records/records.routes';
import { RecordsService } from './modules/records/records.service';
import { RoutinesRepository } from './modules/routines/routines.repository';
import { routinesRouter } from './modules/routines/routines.routes';
import { RoutinesService } from './modules/routines/routines.service';
import { WorkoutsRepository } from './modules/workouts/workouts.repository';
import { workoutsRouter } from './modules/workouts/workouts.routes';
import { WorkoutsService } from './modules/workouts/workouts.service';

export interface AppDeps {
  config: Config;
  logger: Logger;
  db: Database;
  verifier: TokenVerifier;
  identity: IdentityProvider;
  /** Override the AI provider (tests). Defaults to the one chosen by AI_PROVIDER; null = unavailable. */
  aiProvider?: AIProvider | null;
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

/** Express app factory. Dependencies are injected so tests can swap the database and logger. */
export function createApp({
  config,
  logger,
  db,
  verifier,
  identity,
  aiProvider,
}: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)
            ? incoming
            : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      customProps: (req) => (req.auth ? { userId: req.auth.userId } : {}),
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      // Log the route and status only; never bodies or headers beyond the redacted defaults.
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || config.corsOrigins.includes(origin)),
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id', 'Retry-After', 'RateLimit', 'RateLimit-Policy'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(createGlobalRateLimiter());

  // Services shared across modules (exercises are referenced by routines and later by workouts).
  const routinesRepo = new RoutinesRepository(db);
  const exercises = new ExercisesService(new ExercisesRepository(db), (userId, exerciseId) =>
    routinesRepo.isExerciseInActiveRoutine(userId, exerciseId),
  );
  const routines = new RoutinesService(routinesRepo, exercises);
  const workoutsRepo = new WorkoutsRepository(db);
  const records = new RecordsService(
    new RecordsRepository(db),
    exercises,
    async (userId) => (await workoutsRepo.getUserState(userId))?.timezone ?? 'UTC',
  );
  const workouts = new WorkoutsService(workoutsRepo, exercises, routines, records);
  const progressRepo = new ProgressRepository(db);
  const progress = new ProgressService(progressRepo);
  const recordsRepo = new RecordsRepository(db);

  // AI coach: reads other modules' data through their repositories, always scoped by userId.
  const conversations = new ConversationService(
    new ConversationRepository(db),
    new MessageRepository(db),
  );
  const profileRepo = new ProfileRepository(db);
  const ai = new AIService({
    provider: aiProvider === undefined ? createAIProvider(config.ai) : aiProvider,
    conversations,
    usage: new UsageService(new UsageRepository(db), config.ai.dailyMessageLimit),
    context: new ContextBuilder({
      exerciseCatalog: async (userId) =>
        (await exercises.list(userId, { owner: 'all' })).map((e) => ({
          exerciseId: e.exerciseId,
          name: e.name,
        })),
      activeRoutines: (userId) => routines.list(userId, 'active'),
      completedSessions: async (userId, bounds) =>
        (await workoutsRepo.listCompleted(userId, bounds, 200)).items,
      exerciseHistory: (userId, exerciseId) => recordsRepo.allHistory(userId, exerciseId),
      records: (userId) => recordsRepo.list(userId),
      progress: (userId, from, to) => progressRepo.list(userId, to, from),
    }),
    prompts: new PromptManager(),
    getUser: (userId) => profileRepo.get(userId),
    maxOutputTokens: config.ai.maxOutputTokens,
    logger,
  });

  const dashboard = new DashboardService({
    user: (userId) => profileRepo.get(userId),
    activeRoutines: (userId) => routines.list(userId, 'active'),
    session: (userId, sessionId) => workoutsRepo.get(userId, sessionId),
    completedSessions: async (userId, bounds) =>
      (await workoutsRepo.listCompleted(userId, bounds, WINDOW_LIMIT)).items,
    recentWorkouts: async (userId, limit) => (await workouts.list(userId, { limit })).items,
    records: (userId) => records.list(userId),
  });

  const api = express.Router();
  // Public
  api.use(healthRouter({ db, version: config.version }));
  if (!config.isProduction) api.use(docsRouter(config.version));
  // Everything below requires a verified Cognito access token
  api.use(authenticate(verifier), createUserRateLimiter());
  api.use(dashboardRouter(dashboard));
  api.use(profileRouter({ db }));
  api.use(goalsRouter({ db }));
  api.use(exercisesRouter(exercises));
  api.use(routinesRouter(routines));
  api.use(workoutsRouter(workouts));
  api.use(recordsRouter(records));
  api.use(progressRouter(progress));
  api.use(aiRouter(ai, conversations));
  app.locals.ai = ai;
  api.use(accountRouter({ db, identity }));
  app.use(API_PREFIX, api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
