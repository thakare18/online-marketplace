const express = require("express");
const cookie = require("cookie");
const jwt = require("jsonwebtoken");
const Notification = require("./models/notification.model");
const router = express.Router();
router.use((req, res, next) => {
  let claims;
  try {
    const token =
      cookie.parse(req.headers.cookie || "").token ||
      req.headers.authorization?.split(" ")[1];
    claims = jwt.verify(token, process.env.JWT_SECRET);
    if (!claims.email || !claims.id) throw new Error();
  } catch {
    return res.status(401).json({ message: "Sign in to view notifications." });
  }
  req.recipient = claims.email;
  next();
});
router.get("/unread-count", async (req, res, next) => {
  try {
    const count = await Notification.countDocuments({
      recipient: req.recipient,
      readAt: null,
    });
    res.json({ count });
  } catch (error) {
    next(error);
  }
});
router.patch("/:id/read", async (req, res, next) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.sendStatus(400);
  try {
    await Notification.updateOne(
      { _id: req.params.id, recipient: req.recipient, readAt: null },
      { $set: { readAt: new Date() } },
    );
    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
});
router.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1),
      limit = 20;
    const rows = await Notification.find({ recipient: req.recipient })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit + 1)
      .select("subject body event createdAt readAt")
      .lean();
    return res.json({
      notifications: rows.slice(0, limit),
      hasMore: rows.length > limit,
    });
  } catch (e) {
    next(e);
  }
});
module.exports = router;
