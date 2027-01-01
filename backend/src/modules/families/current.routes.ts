import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AppError } from '../../utils/app-error.js';
import { sendStoredPhoto } from './photo-response.js';
import { assertPhoto, photoMimeType, readFolderPhoto, replaceCardPhoto } from './photo.storage.js';
import { authenticate } from '../../middleware/authenticate.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { memberService } from '../family-members/index.js';
import { createMemberSchema, listMembersQuerySchema, updateMemberSchema } from '../family-members/members.validation.js';
import type { CreateMemberInput, UpdateMemberInput } from '../family-members/members.types.js';
import { familyLifecycle } from './family-lifecycle.service.js';
import { familyRepository, familyService } from './index.js';
import { updateFamilySchema } from './families.validation.js';
import type { UpdateFamilyInput } from './families.types.js';
import { invitationRepository } from './invitation.repository.js';
import { InvitationService } from './invitation.service.js';

const invitationService = new InvitationService(invitationRepository, familyService, familyRepository);
const memberIdSchema = z.object({ memberId: z.string().uuid() });
const invitationIdSchema = z.object({ invitationId: z.string().uuid() });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const createInvitationSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']).optional(),
});

function requirePhoto(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) throw new AppError(400, 'Bad Request', 'Choose a photo');
  assertPhoto(file);
  return file;
}

function photoUpload(req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) {
  upload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(new AppError(400, 'Bad Request', error.code === 'LIMIT_FILE_SIZE' ? 'Photo must be 5 MB or smaller' : error.message));
      return;
    }
    next(error);
  });
}

export const currentFamilyRouter = Router();

currentFamilyRouter.use(authenticate);

currentFamilyRouter.post('/current/leave', async (req, res, next) => {
  try {
    const confirmation = typeof req.body?.confirmation === 'string' ? req.body.confirmation : '';
    res.status(200).json(await familyLifecycle.leave(requireUserId(req), confirmation));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.get('/current', async (req, res, next) => {
  try {
    res.status(200).json(await familyService.currentFamily(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/current/card-photo', rateLimit('upload', 30, 15 * 60 * 1000), photoUpload, async (req, res, next) => {
  try {
    const file = requirePhoto(req.file);
    const family = await familyService.currentFamily(requireUserId(req));
    await familyService.authorizeHouseholdProfile(family.id, requireUserId(req));
    const mimeType = photoMimeType(file);
    if (!mimeType) throw new AppError(400, 'Bad Request', 'Choose a PNG, JPG, or WEBP photo');
    await replaceCardPhoto(family.id, mimeType, file.buffer);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.get('/current/card-photo', async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    const photo = await readFolderPhoto(`cards/${family.id}`);
    if (!photo) {
      next(new AppError(404, 'Not Found', 'Family photo not found'));
      return;
    }
    sendStoredPhoto(res, photo, next);
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/current/check-in', async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    res.status(200).json(await familyService.checkIn(family.id, requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.patch('/current', validateBody(updateFamilySchema), async (req, res, next) => {
  try {
    res.status(200).json(await familyService.updateCurrentFamily(requireUserId(req), req.body as UpdateFamilyInput));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.get('/members', validateQuery(listMembersQuerySchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    const includeDeleted = (req.query as { includeDeleted?: boolean }).includeDeleted === true;
    res.status(200).json(await memberService.list(family.id, requireUserId(req), includeDeleted));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/members', validateBody(createMemberSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    const member = await memberService.create(family.id, requireUserId(req), req.body as CreateMemberInput);
    res.status(201).json(member);
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.patch('/members/:memberId', validateParams(memberIdSchema), validateBody(updateMemberSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    const member = await memberService.update(
      family.id,
      req.params.memberId as string,
      requireUserId(req),
      req.body as UpdateMemberInput,
    );
    res.status(200).json(member);
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/members/:memberId/restore', validateParams(memberIdSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    const member = await memberService.restore(family.id, req.params.memberId as string, requireUserId(req));
    res.status(200).json(member);
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/members/:memberId/photo', rateLimit('upload', 30, 15 * 60 * 1000), validateParams(memberIdSchema), photoUpload, async (req, res, next) => {
  try {
    const file = requirePhoto(req.file);
    const family = await familyService.currentFamily(requireUserId(req));
    const member = await memberService.savePhoto(family.id, req.params.memberId as string, requireUserId(req), file);
    res.status(200).json(member);
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.get('/members/:memberId/photo', validateParams(memberIdSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    const photo = await memberService.openPhoto(family.id, req.params.memberId as string, requireUserId(req));
    sendStoredPhoto(res, photo, next);
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.delete('/members/:memberId/photo', validateParams(memberIdSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    await memberService.deletePhoto(family.id, req.params.memberId as string, requireUserId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/members/:memberId/purge', validateParams(memberIdSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    await memberService.purge(family.id, req.params.memberId as string, requireUserId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.delete('/members/:memberId', validateParams(memberIdSchema), async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    await memberService.remove(family.id, req.params.memberId as string, requireUserId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.get('/invitations', async (req, res, next) => {
  try {
    res.status(200).json(await invitationService.list(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/invitations/accept', validateBody(z.object({
  token: z.string().trim().min(1),
  choice: z.enum(['restore', 'new']).optional(),
})), async (req, res, next) => {
  try {
    const body = req.body as { token: string; choice?: 'restore' | 'new' };
    res.status(200).json(await invitationService.accept(requireUserId(req), body.token, body.choice));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.post('/invitations', validateBody(createInvitationSchema), async (req, res, next) => {
  try {
    const role = (req.body as { role?: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER' }).role;
    res.status(201).json(await invitationService.create(requireUserId(req), role));
  } catch (error) {
    next(error);
  }
});

currentFamilyRouter.delete('/invitations/:invitationId', validateParams(invitationIdSchema), async (req, res, next) => {
  try {
    await invitationService.revoke(requireUserId(req), req.params.invitationId as string);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});
