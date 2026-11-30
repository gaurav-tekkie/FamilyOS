import { handle, param, requireUserId } from './request.js';
import type { EmergencyContactWrite } from '../dto/emergency-contacts.dto.js';
import { EmergencyContactService } from '../service/emergency-contacts.service.js';

export class EmergencyContactController {
  constructor(private readonly contacts: EmergencyContactService) {}

  list = handle(async (req, res) => {
    const contacts = await this.contacts.list(param(req, 'familyId'), requireUserId(req), req.query.includeDeleted === 'true');
    res.status(200).json(contacts);
  });

  create = handle(async (req, res) => {
    const contact = await this.contacts.create(param(req, 'familyId'), requireUserId(req), req.body as EmergencyContactWrite);
    res.status(201).json(contact);
  });

  update = handle(async (req, res) => {
    const contact = await this.contacts.update(
      param(req, 'familyId'),
      param(req, 'contactId'),
      requireUserId(req),
      req.body as EmergencyContactWrite,
    );
    res.status(200).json(contact);
  });

  remove = handle(async (req, res) => {
    await this.contacts.remove(param(req, 'familyId'), param(req, 'contactId'), requireUserId(req));
    res.status(204).send();
  });
}
