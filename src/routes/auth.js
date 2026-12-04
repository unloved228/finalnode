const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../db');
const { signTokens, auth, wrap, REFRESH_SECRET } = require('../middleware/auth');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Нужны name, email, password' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Неверный email' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль минимум 6 символов' });
  if (await User.findOne({ where: { email } })) return res.status(409).json({ error: 'Email уже занят' });
  // Через регистрацию всегда создаётся клиент
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 8), role: 'client' });
  res.status(201).json(publicUser(user));
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const user = email && (await User.findOne({ where: { email } }));
  if (!user || !(await bcrypt.compare(password || '', user.passwordHash)))
    return res.status(401).json({ error: 'Неверный email или пароль' });
  const tokens = signTokens(user);
  await user.update({ refreshToken: tokens.refreshToken });
  res.json({ ...tokens, user: publicUser(user) });
}));

router.post('/refresh', wrap(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ error: 'Нужен refreshToken' });
  try {
    const p = jwt.verify(refreshToken, REFRESH_SECRET());
    const user = await User.findByPk(p.id);
    if (!user || user.refreshToken !== refreshToken) throw new Error('bad');
    const tokens = signTokens(user);
    await user.update({ refreshToken: tokens.refreshToken });
    res.json(tokens);
  } catch {
    res.status(401).json({ error: 'Неверный refresh-токен' });
  }
}));

router.post('/logout', auth, wrap(async (req, res) => {
  await User.update({ refreshToken: null }, { where: { id: req.user.id } });
  res.status(204).end();
}));

module.exports = router;
