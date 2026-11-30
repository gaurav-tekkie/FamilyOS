import { Router } from 'express';
import { MemberController } from '../controller/members.controller.js';
import { familyRepository } from '../repository/families.repository.js';
import { memberRepository } from '../repository/members.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { FamilyService } from '../service/families.service.js';
import { MemberService } from '../service/members.service.js';
import { validateBody, validateParams } from '../validation/auth.validation.js';
import {
  createMemberSchema,
  familyMemberParamsSchema,
  memberParamsSchema,
  updateMemberSchema,
} from '../validation/members.validation.js';

const familyService = new FamilyService(familyRepository, userRepository);
const memberService = new MemberService(memberRepository, familyService, familyRepository, userRepository);
const memberController = new MemberController(memberService);

export const familyMembersRouter = Router();
familyMembersRouter.use(authenticate);
familyMembersRouter.get('/:familyId/members', validateParams(familyMemberParamsSchema), memberController.list);
familyMembersRouter.post(
  '/:familyId/members',
  validateParams(familyMemberParamsSchema),
  validateBody(createMemberSchema),
  memberController.create,
);

export const membersRouter = Router();
membersRouter.use(authenticate);
membersRouter.get('/:memberId', validateParams(memberParamsSchema), memberController.get);
membersRouter.patch(
  '/:memberId',
  validateParams(memberParamsSchema),
  validateBody(updateMemberSchema),
  memberController.update,
);
membersRouter.delete('/:memberId', validateParams(memberParamsSchema), memberController.remove);
