const router = require('express').Router();
const { Op } = require('sequelize');
const { Car, User } = require('../db');
const { auth, wrap, paginate, meta } = require('../middleware/auth');

router.use(auth);

function validate(b, partial = false) {
  const need = ['brand', 'model', 'year', 'plate'];
  if (!partial) for (const f of need) if (!b[f]) return `Поле ${f} обязательно`;
  if (b.year !== undefined) {
    const y = Number(b.year);
    if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear() + 1) return 'Неверный год';
  }
  return null;
}

// Найти авто и проверить владельца (админ видит всё)
async function getOwned(req, res) {
  const car = await Car.findByPk(req.params.id);
  if (!car) { res.status(404).json({ error: 'Автомобиль не найден' }); return null; }
  if (req.user.role !== 'admin' && car.userId !== req.user.id) {
    res.status(403).json({ error: 'Это не ваш автомобиль' }); return null;
  }
  return car;
}

router.post('/', wrap(async (req, res) => {
  const e = validate(req.body);
  if (e) return res.status(400).json({ error: e });
  let userId = req.user.id;
  if (req.user.role === 'admin' && req.body.userId) {
    if (!(await User.findByPk(req.body.userId))) return res.status(404).json({ error: 'Пользователь не найден' });
    userId = req.body.userId;
  }
  if (await Car.findOne({ where: { plate: req.body.plate } })) return res.status(409).json({ error: 'Гос. номер уже есть' });
  const { brand, model, year, plate } = req.body;
  res.status(201).json(await Car.create({ brand, model, year, plate, userId }));
}));

router.get('/', wrap(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const where = {};
  if (req.user.role !== 'admin') where.userId = req.user.id; // клиент видит только свои
  else if (req.query.userId) where.userId = req.query.userId;
  if (req.query.brand) where.brand = { [Op.like]: `%${req.query.brand}%` };
  if (req.query.year) where.year = req.query.year;
  const { rows, count } = await Car.findAndCountAll({ where, limit, offset, order: [['id', 'ASC']] });
  res.json({ data: rows, meta: meta(page, limit, count) });
}));

router.get('/:id', wrap(async (req, res) => {
  const car = await getOwned(req, res);
  if (car) res.json(car);
}));

router.put('/:id', wrap(async (req, res) => {
  const car = await getOwned(req, res);
  if (!car) return;
  const e = validate(req.body, true);
  if (e) return res.status(400).json({ error: e });
  const { brand, model, year, plate } = req.body;
  await car.update({ brand, model, year, plate });
  res.json(car);
}));

router.delete('/:id', wrap(async (req, res) => {
  const car = await getOwned(req, res);
  if (!car) return;
  await car.destroy();
  res.status(204).end();
}));

module.exports = router;
