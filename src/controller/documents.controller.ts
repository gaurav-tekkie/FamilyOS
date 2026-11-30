import type { DocumentCategory } from '@prisma/client';
import { handle, param, requireUserId } from './request.js';
import type { DocumentCreate, DocumentUpdate } from '../dto/documents.dto.js';
import { DocumentService } from '../service/documents.service.js';

export class DocumentController {
  constructor(private readonly documents: DocumentService) {}

  list = handle(async (req, res) => {
    const documents = await this.documents.list(
      param(req, 'familyId'),
      requireUserId(req),
      req.query.includeDeleted === 'true',
      req.query.documentType as DocumentCategory | undefined,
    );
    res.status(200).json(documents);
  });

  create = handle(async (req, res) => {
    const document = await this.documents.create(param(req, 'familyId'), requireUserId(req), req.body as DocumentCreate);
    res.status(201).json(document);
  });

  get = handle(async (req, res) => {
    const document = await this.documents.get(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    res.status(200).json(document);
  });

  content = handle(async (req, res) => {
    const url = await this.documents.contentUrl(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    res.redirect(302, url);
  });

  update = handle(async (req, res) => {
    const document = await this.documents.update(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req), req.body as DocumentUpdate);
    res.status(200).json(document);
  });

  remove = handle(async (req, res) => {
    await this.documents.remove(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    res.status(204).send();
  });
}
