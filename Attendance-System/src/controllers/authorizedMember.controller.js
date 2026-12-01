import {
  confirmAuthorizations, listAuthorizations, previewAuthorizations, updateAuthorization,
} from "../services/authorizedMember.service.js";

export default {
  async list(req, res) {
    res.json(await listAuthorizations(req.query));
  },
  async preview(req, res) {
    res.json(await previewAuthorizations(req.body));
  },
  async confirm(req, res) {
    res.json(await confirmAuthorizations(req.body, req.userId));
  },
  async update(req, res) {
    res.json({ data: await updateAuthorization(req.params.id, req.body, req.userId) });
  },
};
