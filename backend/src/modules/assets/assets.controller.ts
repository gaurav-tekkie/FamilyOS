import type { AssetStatus, AssetType } from '@prisma/client';
import { handle, param, queryFlag, requireUserId } from '../../utils/http.js';
import type { AssetWrite, NomineeWrite } from './assets.types.js';
import type { AssetService } from './assets.service.js';

export class AssetController {
  constructor(private readonly assets: AssetService) {}

  list = handle(async (req, res) => {
    res.status(200).json(await this.assets.list(param(req, 'familyId'), requireUserId(req), {
      includeDeleted: queryFlag(req.query.includeDeleted),
      assetType: req.query.assetType as AssetType | undefined,
      assetStatus: req.query.assetStatus as AssetStatus | undefined,
    }));
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.assets.create(param(req, 'familyId'), requireUserId(req), req.body as AssetWrite));
  });

  get = handle(async (req, res) => {
    res.status(200).json(await this.assets.get(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req)));
  });

  update = handle(async (req, res) => {
    res.status(200).json(await this.assets.update(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req), req.body as AssetWrite));
  });

  remove = handle(async (req, res) => {
    await this.assets.remove(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req));
    res.status(204).send();
  });

  restore = handle(async (req, res) => {
    res.status(200).json(await this.assets.restore(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req)));
  });

  purge = handle(async (req, res) => {
    await this.assets.purge(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req));
    res.status(204).send();
  });

  listNominees = handle(async (req, res) => {
    res.status(200).json(await this.assets.listNominees(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req)));
  });

  addNominee = handle(async (req, res) => {
    res.status(201).json(await this.assets.addNominee(param(req, 'familyId'), param(req, 'assetId'), requireUserId(req), req.body as NomineeWrite));
  });

  updateNominee = handle(async (req, res) => {
    res.status(200).json(await this.assets.updateNominee(param(req, 'familyId'), param(req, 'assetId'), param(req, 'nomineeId'), requireUserId(req), req.body as NomineeWrite));
  });

  removeNominee = handle(async (req, res) => {
    await this.assets.removeNominee(param(req, 'familyId'), param(req, 'assetId'), param(req, 'nomineeId'), requireUserId(req));
    res.status(204).send();
  });
}
