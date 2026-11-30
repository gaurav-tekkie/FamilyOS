import type { Request, Response } from 'express';
import { handle, param, requireUserId } from './request.js';
import type { AssetWrite, NomineeWrite } from '../dto/assets.dto.js';
import type { AssetStatus, AssetType } from '@prisma/client';
import { AssetService } from '../service/assets.service.js';

export class AssetController {
  constructor(private readonly assets: AssetService) {}

  list = handle(async (req, res) => {
    const assets = await this.assets.list(param(req, 'familyId'), requireUserId(req), {
      includeDeleted: req.query.includeDeleted === 'true',
      assetType: req.query.assetType as AssetType | undefined,
      assetStatus: req.query.assetStatus as AssetStatus | undefined,
    });
    res.status(200).json(assets);
  });

  create = handle(async (req, res) => {
    const asset = await this.assets.create(param(req, 'familyId'), requireUserId(req), req.body as AssetWrite);
    res.status(201).json(asset);
  });

  get = handle(async (req, res) => {
    const asset = await this.assets.get(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req));
    res.status(200).json(asset);
  });

  update = handle(async (req, res) => {
    const asset = await this.assets.update(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req), req.body as AssetWrite);
    res.status(200).json(asset);
  });

  remove = handle(async (req, res) => {
    await this.assets.remove(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req));
    res.status(204).send();
  });

  listNominees = handle(async (req, res) => {
    const nominees = await this.assets.listNominees(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req));
    res.status(200).json(nominees);
  });

  addNominee = handle(async (req, res) => {
    const nominee = await this.assets.addNominee(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req), req.body as NomineeWrite);
    res.status(201).json(nominee);
  });

  updateNominee = handle(async (req, res) => {
    const nominee = await this.assets.updateNominee(
      param(req, 'familyId'),
      param(req, 'assetId'),
      param(req, 'nomineeId'),
      requireUserId(req),
      req.body as NomineeWrite,
    );
    res.status(200).json(nominee);
  });

  removeNominee = handle(async (req: Request, res: Response) => {
    await this.assets.removeNominee(param(req, 'familyId'), param(req, 'assetId'), param(req, 'nomineeId'), requireUserId(req));
    res.status(204).send();
  });
}
