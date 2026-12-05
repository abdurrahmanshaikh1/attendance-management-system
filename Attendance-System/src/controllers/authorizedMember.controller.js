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
    const result = await confirmAuthorizations(req.body, req.userId);
    if (result.counts.saved) console.info("Authorized member batch saved", {
      actorId: req.userId, role: req.body.role, saved: result.counts.saved,
    });
    res.json(result);
  },
  async update(req, res) {
    const data = await updateAuthorization(req.params.id, req.body, req.userId);
    console.info("Member authorization updated", { actorId: req.userId, authorizationId: req.params.id, state: data.state });
    res.json({ data });
  },
  async revoke(req, res) {
    await updateAuthorization(req.params.id, { state: "inactive" }, req.userId, { revoke: true });
    console.info("Member authorization revoked", { actorId: req.userId, authorizationId: req.params.id });
    res.sendStatus(204);
  },
};
