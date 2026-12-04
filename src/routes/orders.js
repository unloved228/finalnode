const router = require('express').Router();
const { Car, Order } = require('../db');
const { auth, wrap, paginate, meta } = require('../middleware/auth');

router.use(auth);
const STATUSES = ['new', 'in_progress', 'done', 'cancelled'];
const isAdmin = (req) => req.user.role === 'admin';

async function getOwned(req, res) {
  const order = await Order.findByPk(req.params.id);
  if (!order) { res.status(404).json({ error: 'Заказ не найден' }); return null; }
  if (!isAdmin(req) && order.userId !== req.user.id) {
    res.status(403).json({ error: 'Это не ваш заказ' }); return null;
  }
  return order;
}

router.post('/', wrap(async (req, res) => {
  const { carId, description } = req.body;
  if (!carId || !description) return res.status(400).json({ error: 'Нужны carId и description' });
  const car = await Car.findByPk(carId);
  if (!car) return res.status(404).json({ error: 'Автомобиль не найден' });
  if (!isAdmin(req) && car.userId !== req.user.id) return res.status(403).json({ error: 'Это не ваш автомобиль' });
  const order = await Order.create({ carId, description, userId: car.userId });
  res.status(201).json(order);
}));

router.get('/', wrap(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const where = {};
  if (!isAdmin(req)) where.userId = req.user.id;
  else if (req.query.userId) where.userId = req.query.userId;
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) return res.status(400).json({ error: 'Неверный status' });
    where.status = req.query.status;
  }
  if (req.query.carId) where.carId = req.query.carId;
  const { rows, count } = await Order.findAndCountAll({ where, limit, offset, order: [['id', 'DESC']] });
  res.json({ data: rows, meta: meta(page, limit, count) });
}));

router.get('/:id', wrap(async (req, res) => {
  const order = await getOwned(req, res);
  if (order) res.json(order);
}));

router.put('/:id', wrap(async (req, res) => {
  const order = await getOwned(req, res);
  if (!order) return;
  const { description, status, price } = req.body;
  if (!isAdmin(req)) {
    // Клиент: только описание и только пока заказ новый
    if (status !== undefined || price !== undefined) return res.status(403).json({ error: 'Статус и цену меняет только админ' });
    if (order.status !== 'new') return res.status(403).json({ error: 'Заказ уже в работе, менять нельзя' });
    if (description) await order.update({ description });
    return res.json(order);
  }
  if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ error: 'Неверный status' });
  if (price !== undefined && (isNaN(price) || Number(price) < 0)) return res.status(400).json({ error: 'Неверная цена' });
  await order.update({ description, status, price });
  res.json(order);
}));

router.delete('/:id', wrap(async (req, res) => {
  const order = await getOwned(req, res);
  if (!order) return;
  if (!isAdmin(req) && order.status !== 'new') return res.status(403).json({ error: 'Удалить можно только новый заказ' });
  await order.destroy();
  res.status(204).end();
}));

module.exports = router;
