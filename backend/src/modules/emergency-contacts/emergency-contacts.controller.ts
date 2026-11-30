import { handle, param, queryFlag, requireUserId } from '../../utils/http.js';
import type { EmergencyContactWrite } from './emergency-contacts.types.js';
import type { EmergencyContactService } from './emergency-contacts.service.js';

export class EmergencyContactController {
  constructor(private readonly contacts: EmergencyContactService) {}

  list = handle(async (req, res) => {
    res.status(200).json(await this.contacts.list(param(req, 'familyId'), requireUserId(req), queryFlag(req.query.includeDeleted)));
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.contacts.create(param(req, 'familyId'), requireUserId(req), req.body as EmergencyContactWrite));
  });

  update = handle(async (req, res) => {
    res.status(200).json(await this.contacts.update(param(req, 'familyId'), param(req, 'contactId'), requireUserId(req), req.body as EmergencyContactWrite));
  });

  purge = handle(async (req, res) => {
    await this.contacts.purge(param(req, 'familyId'), param(req, 'contactId'), requireUserId(req));
    res.status(204).send();
  });

  remove = handle(async (req, res) => {
    await this.contacts.remove(param(req, 'familyId'), param(req, 'contactId'), requireUserId(req));
    res.status(204).send();
  });

  restore = handle(async (req, res) => {
    res.status(200).json(await this.contacts.restore(param(req, 'familyId'), param(req, 'contactId'), requireUserId(req)));
  });
}
