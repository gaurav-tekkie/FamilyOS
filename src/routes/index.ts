import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { aiRouter } from './ai.routes.js';
import { assetsRouter } from './assets.routes.js';
import { documentsRouter } from './documents.routes.js';
import { emergencyContactsRouter } from './emergency-contacts.routes.js';
import { familyRouter } from './families.routes.js';
import { instructionsRouter } from './instructions.routes.js';
import { legacyRouter } from './legacy.routes.js';
import { familyMembersRouter, membersRouter } from './members.routes.js';
import { notificationsRouter } from './notifications.routes.js';
import { readinessRouter } from './readiness.routes.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/families', familyRouter);
apiRouter.use('/families', familyMembersRouter);
apiRouter.use('/families', emergencyContactsRouter);
apiRouter.use('/families', assetsRouter);
apiRouter.use('/families', documentsRouter);
apiRouter.use('/families', instructionsRouter);
apiRouter.use('/families', readinessRouter);
apiRouter.use('/families', notificationsRouter);
apiRouter.use('/families', legacyRouter);
apiRouter.use('/families', aiRouter);
apiRouter.use('/members', membersRouter);
