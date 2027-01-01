import express from 'express';
import { prisma } from './config/prisma.js';
import { cors } from './middleware/cors.js';
import { errorHandler } from './middleware/error-handler.js';
import { requireHttps, securityHeaders } from './middleware/https.js';
import { aiRouter } from './modules/ai/index.js';
import { currentAssetsRouter } from './modules/assets/current.routes.js';
import { assetsRouter } from './modules/assets/index.js';
import { authRouter } from './modules/auth/index.js';
import { currentDocumentsRouter } from './modules/documents/current.routes.js';
import { documentsRouter } from './modules/documents/index.js';
import { currentEmergencyContactsRouter } from './modules/emergency-contacts/current.routes.js';
import { emergencyContactsRouter } from './modules/emergency-contacts/index.js';
import { dashboardRouter } from './modules/dashboard/index.js';
import { currentFamilyRouter } from './modules/families/current.routes.js';
import { familyLifecycleRouter } from './modules/families/family-lifecycle.routes.js';
import { familiesRouter } from './modules/families/index.js';
import { familyMembersRouter } from './modules/family-members/index.js';
import { currentAiRouter } from './modules/ai/current.routes.js';
import { currentConfidentialRouter } from './modules/instructions/confidential.routes.js';
import { currentInstructionsRouter } from './modules/instructions/current.routes.js';
import { instructionsRouter } from './modules/instructions/index.js';
import { currentLegacyRouter } from './modules/legacy/current.routes.js';
import { legacySimulationRouter } from './modules/legacy/legacy-simulation.routes.js';
import { legacyRouter } from './modules/legacy/index.js';
import { currentNotificationsRouter } from './modules/notifications/current.routes.js';
import { notificationsRouter } from './modules/notifications/index.js';
import { currentReadinessRouter } from './modules/readiness/current.routes.js';
import { readinessRouter } from './modules/readiness/index.js';

export const app = express();

if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

app.use(securityHeaders);
app.use(requireHttps);
app.use(cors);
app.use(express.json());

app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/documents', currentDocumentsRouter);
app.use('/api/v1/financial-assets', currentAssetsRouter);
app.use('/api/v1/instructions', currentInstructionsRouter);
app.use('/api/v1/legacy-release-rules', currentLegacyRouter);
app.use('/api/v1/legacy-simulation', legacySimulationRouter);
app.use('/api/v1/readiness-assessment', currentReadinessRouter);
app.use('/api/v1/notifications', currentNotificationsRouter);
app.use('/api/v1/emergency-contacts', currentEmergencyContactsRouter);
app.use('/api/v1/confidential-instructions', currentConfidentialRouter);
app.use('/api/v1/ai', currentAiRouter);
app.use('/api/v1/family', familyLifecycleRouter);
app.use('/api/v1/families', currentFamilyRouter);
app.use('/api/v1/families', familiesRouter);
app.use('/api/v1/families', familyMembersRouter);
app.use('/api/v1/families', emergencyContactsRouter);
app.use('/api/v1/families', assetsRouter);
app.use('/api/v1/families', documentsRouter);
app.use('/api/v1/families', instructionsRouter);
app.use('/api/v1/families', readinessRouter);
app.use('/api/v1/families', notificationsRouter);
app.use('/api/v1/families', legacyRouter);
app.use('/api/v1/families', aiRouter);

app.use(errorHandler);
