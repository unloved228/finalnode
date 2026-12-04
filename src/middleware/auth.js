const jwt = require('jsonwebtoken');

const ACCESS_SECRET = () => process.env.JWT_ACCESS_SECRET || 'dev_access_secret';
const REFRESH_SECRET = () => process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret';

function signTokens(user) {
  const payload = { id: user.id, role: user.role };
  return {
    accessToken: jwt.sign(payload, ACCESS_SECRET(), { expiresIn: '15m' }),
    refreshToken: jwt.sign(payload, REFRESH_SECRET(), { expiresIn: '7d' }),
  };
}

// Проверка access-токена
function auth(req, res, next) {
  const [type, token] = (req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !token) return res.status(401).json({ error: 'Требуется токен авторизации' });
  try {
    const p = jwt.verify(token, ACCESS_SECRET());
    req.user = { id: p.id, role: p.role };
    next();
  } catch {
    res.status(401).json({ error: 'Неверный или просроченный токен' });
  }
}

// Проверка роли
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Недостаточно прав' });

// Обёртка для async-обработчиков
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Пагинация: ?page=1&limit=10
function paginate(q) {
  const page = Math.max(parseInt(q.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(q.limit) || 10, 1), 100);
  return { page, limit, offset: (page - 1) * limit };
}
const meta = (page, limit, total) => ({ page, limit, total, pages: Math.ceil(total / limit) });

module.exports = { signTokens, auth, requireRole, wrap, paginate, meta, REFRESH_SECRET };
