import express from "express";
import controller from "../controllers/authorizedMember.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
router.use(authMiddleware, requireRole("manager"));
router.get("/", controller.list);
router.post("/preview", controller.preview);
router.post("/confirm", controller.confirm);
router.patch("/:id", controller.update);
router.delete("/:id", controller.revoke);

export default router;
