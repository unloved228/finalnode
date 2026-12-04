const router = require('express').Router();
const { User } = require('../db');
const { auth, requireRole, wrap, paginate, meta } = require('../middleware/auth');

// Только админ: список пользователей
router.get('/', auth, requireRole('admin'), wrap(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const where = {};
  if (req.query.role) where.role = req.query.role;
  const { rows, count } = await User.findAndCountAll({
    where, limit, offset, order: [['id', 'ASC']],
    attributes: ['id', 'name', 'email', 'role'],
  });
  res.json({ data: rows, meta: meta(page, limit, count) });
}));

module.exports = router;
