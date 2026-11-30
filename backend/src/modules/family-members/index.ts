import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { userRepository } from '../auth/user.repository.js';
import { familyRepository } from '../families/family.repository.js';
import { familyService } from '../families/index.js';
import { MemberController } from './member.controller.js';
import { memberRepository } from './member.repository.js';
import { MemberService } from './member.service.js';
import {
  createMemberSchema,
  familyMemberParamsSchema,
  listMembersQuerySchema,
  memberParamsSchema,
  updateMemberSchema,
} from './members.validation.js';

export const memberService = new MemberService(memberRepository, familyService, familyRepository, userRepository);
const memberController = new MemberController(memberService);

export const familyMembersRouter = Router();

familyMembersRouter.use(authenticate);
familyMembersRouter.get(
  '/:familyId/members',
  validateParams(familyMemberParamsSchema),
  validateQuery(listMembersQuerySchema),
  memberController.list,
);
familyMembersRouter.post(
  '/:familyId/members',
  validateParams(familyMemberParamsSchema),
  validateBody(createMemberSchema),
  memberController.create,
);
familyMembersRouter.get('/:familyId/members/:memberId', validateParams(memberParamsSchema), memberController.get);
familyMembersRouter.patch(
  '/:familyId/members/:memberId',
  validateParams(memberParamsSchema),
  validateBody(updateMemberSchema),
  memberController.update,
);
familyMembersRouter.post('/:familyId/members/:memberId/restore', validateParams(memberParamsSchema), memberController.restore);
familyMembersRouter.delete('/:familyId/members/:memberId', validateParams(memberParamsSchema), memberController.remove);
