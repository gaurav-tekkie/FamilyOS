import { createReadStream } from 'node:fs';
import type { DocumentCategory } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import { handle, param, queryFlag, requireUserId } from '../../utils/http.js';
import type { DocumentCreate, DocumentUpdate } from './documents.types.js';
import type { DocumentService } from './documents.service.js';

export class DocumentController {
  constructor(private readonly documents: DocumentService) {}

  list = handle(async (req, res) => {
    res.status(200).json(await this.documents.list(
      param(req, 'familyId'),
      requireUserId(req),
      queryFlag(req.query.includeDeleted),
      req.query.documentType as DocumentCategory | undefined,
    ));
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.documents.create(param(req, 'familyId'), requireUserId(req), req.body as DocumentCreate));
  });

  get = handle(async (req, res) => {
    res.status(200).json(await this.documents.get(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req)));
  });

  upload = handle(async (req, res) => {
    const file = req.file;
    if (!file) throw new AppError(400, 'Bad Request', 'Choose a file to upload');
    const document = await this.documents.upload(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req), file);
    res.status(200).json(document);
  });

  download = handle(async (req, res, next) => {
    const file = await this.documents.download(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    if (file.kind === 'redirect') {
      res.redirect(302, file.url);
      return;
    }
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (file.kind === 'bytes') {
      res.status(200).send(file.bytes);
      return;
    }
    const stream = createReadStream(file.path);
    stream.on('error', next);
    stream.pipe(res);
  });

  content = handle(async (req, res) => {
    const url = await this.documents.contentUrl(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    res.redirect(302, url);
  });

  update = handle(async (req, res) => {
    res.status(200).json(await this.documents.update(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req), req.body as DocumentUpdate));
  });

  remove = handle(async (req, res) => {
    await this.documents.remove(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    res.status(204).send();
  });

  restore = handle(async (req, res) => {
    res.status(200).json(await this.documents.restore(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req)));
  });

  purge = handle(async (req, res) => {
    await this.documents.purge(param(req, 'familyId'), param(req, 'documentId'), requireUserId(req));
    res.status(204).send();
  });
}
