const express = require("express");
const router  = express.Router();
const { protect } = require("../middleware/auth");
const {
  getAlerts, getUnreadCount, markRead, resolveAlert,
} = require("../controllers/alertController");

router.use(protect);

router.get("/",              getAlerts);
router.get("/unread-count",  getUnreadCount);
router.put("/:id/read",      markRead);
router.put("/:id/resolve",   resolveAlert);

module.exports = router;
