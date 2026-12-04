const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { sequelize, User } = require('../src/db');

let admin, ivan, petr; // { token, refresh, id }
let ivanCarId, ivanOrderId;

async function login(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return { token: res.body.accessToken, refresh: res.body.refreshToken, id: res.body.user?.id };
}
const bearer = (u) => ({ Authorization: `Bearer ${u.token}` });

beforeAll(async () => {
  await sequelize.sync({ force: true });
  await User.create({ name: 'Admin', email: 'admin@test.com', role: 'admin', passwordHash: await bcrypt.hash('admin123', 4) });
  await request(app).post('/api/auth/register').send({ name: 'Ivan', email: 'ivan@test.com', password: '123456' });
  await request(app).post('/api/auth/register').send({ name: 'Petr', email: 'petr@test.com', password: '123456' });
  admin = await login('admin@test.com', 'admin123');
  ivan = await login('ivan@test.com', '123456');
  petr = await login('petr@test.com', '123456');
});

afterAll(() => sequelize.close());

describe('Регистрация и логин', () => {
  test('регистрация создаёт клиента и не возвращает пароль', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Anna', email: 'anna@test.com', password: 'secret1' });
    expect(res.status).toBe(201);
    expect(res.body.role).toBe('client');
    expect(res.body.passwordHash).toBeUndefined();
  });

  test('повторная регистрация с тем же email — 409', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Anna', email: 'anna@test.com', password: 'secret1' });
    expect(res.status).toBe(409);
  });

  test('регистрация с коротким паролем — 400', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'X', email: 'x@test.com', password: '1' });
    expect(res.status).toBe(400);
  });

  test('логин возвращает access и refresh токены', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ivan@test.com', password: '123456' });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
  });

  test('логин с неверным паролем — 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ivan@test.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  test('refresh выдаёт новую пару токенов', async () => {
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: ivan.refresh });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    ivan.refresh = res.body.refreshToken;
  });

  test('refresh с неверным токеном — 401', async () => {
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: 'bad.token' });
    expect(res.status).toBe(401);
  });
});

describe('Доступ и роли', () => {
  test('без токена — 401', async () => {
    const res = await request(app).get('/api/cars');
    expect(res.status).toBe(401);
  });

  test('клиент не может смотреть список пользователей — 403', async () => {
    const res = await request(app).get('/api/users').set(bearer(ivan));
    expect(res.status).toBe(403);
  });

  test('админ видит список пользователей', async () => {
    const res = await request(app).get('/api/users').set(bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(3);
  });
});

describe('CRUD автомобилей + владелец', () => {
  test('клиент создаёт автомобиль (Create)', async () => {
    const res = await request(app).post('/api/cars').set(bearer(ivan))
      .send({ brand: 'Toyota', model: 'Camry', year: 2018, plate: 'A111AA' });
    expect(res.status).toBe(201);
    expect(res.body.userId).toBe(ivan.id);
    ivanCarId = res.body.id;
  });

  test('создание без обязательных полей — 400', async () => {
    const res = await request(app).post('/api/cars').set(bearer(ivan)).send({ brand: 'Toyota' });
    expect(res.status).toBe(400);
  });

  test('клиент получает свой автомобиль (Read)', async () => {
    const res = await request(app).get(`/api/cars/${ivanCarId}`).set(bearer(ivan));
    expect(res.status).toBe(200);
    expect(res.body.plate).toBe('A111AA');
  });

  test('чужой клиент не может читать, менять и удалять автомобиль — 403', async () => {
    const get = await request(app).get(`/api/cars/${ivanCarId}`).set(bearer(petr));
    const put = await request(app).put(`/api/cars/${ivanCarId}`).set(bearer(petr)).send({ brand: 'Hack' });
    const del = await request(app).delete(`/api/cars/${ivanCarId}`).set(bearer(petr));
    expect([get.status, put.status, del.status]).toEqual([403, 403, 403]);
  });

  test('владелец обновляет автомобиль (Update)', async () => {
    const res = await request(app).put(`/api/cars/${ivanCarId}`).set(bearer(ivan)).send({ year: 2020 });
    expect(res.status).toBe(200);
    expect(res.body.year).toBe(2020);
  });

  test('фильтрация и пагинация списка автомобилей', async () => {
    for (let i = 0; i < 4; i++) {
      await request(app).post('/api/cars').set(bearer(ivan))
        .send({ brand: i % 2 ? 'BMW' : 'Audi', model: 'M', year: 2015, plate: `B00${i}BB` });
    }
    const page = await request(app).get('/api/cars?page=1&limit=2').set(bearer(ivan));
    expect(page.body.data).toHaveLength(2);
    expect(page.body.meta.total).toBe(5);
    expect(page.body.meta.pages).toBe(3);

    const filtered = await request(app).get('/api/cars?brand=BMW').set(bearer(ivan));
    expect(filtered.body.data.length).toBe(2);
    expect(filtered.body.data.every((c) => c.brand === 'BMW')).toBe(true);
  });

  test('клиент видит в списке только свои автомобили, админ — все', async () => {
    const mine = await request(app).get('/api/cars').set(bearer(petr));
    const all = await request(app).get('/api/cars?limit=100').set(bearer(admin));
    expect(mine.body.meta.total).toBe(0);
    expect(all.body.meta.total).toBe(5);
  });
});

describe('CRUD заказов', () => {
  test('клиент создаёт заказ на свой автомобиль', async () => {
    const res = await request(app).post('/api/orders').set(bearer(ivan))
      .send({ carId: ivanCarId, description: 'Замена масла' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('new');
    ivanOrderId = res.body.id;
  });

  test('нельзя создать заказ на чужой автомобиль — 403', async () => {
    const res = await request(app).post('/api/orders').set(bearer(petr))
      .send({ carId: ivanCarId, description: 'Чужая машина' });
    expect(res.status).toBe(403);
  });

  test('клиент не может менять статус и цену — 403', async () => {
    const res = await request(app).put(`/api/orders/${ivanOrderId}`).set(bearer(ivan)).send({ status: 'done', price: 1 });
    expect(res.status).toBe(403);
  });

  test('чужой клиент не видит заказ — 403', async () => {
    const res = await request(app).get(`/api/orders/${ivanOrderId}`).set(bearer(petr));
    expect(res.status).toBe(403);
  });

  test('админ меняет статус и цену', async () => {
    const res = await request(app).put(`/api/orders/${ivanOrderId}`).set(bearer(admin))
      .send({ status: 'in_progress', price: 5000 });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('in_progress');
  });

  test('клиент не может править заказ, который уже в работе — 403', async () => {
    const res = await request(app).put(`/api/orders/${ivanOrderId}`).set(bearer(ivan)).send({ description: 'новое' });
    expect(res.status).toBe(403);
  });

  test('фильтр заказов по статусу', async () => {
    const res = await request(app).get('/api/orders?status=in_progress').set(bearer(ivan));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    const none = await request(app).get('/api/orders?status=done').set(bearer(ivan));
    expect(none.body.data).toHaveLength(0);
  });

  test('клиент не может удалить заказ в работе, админ может', async () => {
    const byClient = await request(app).delete(`/api/orders/${ivanOrderId}`).set(bearer(ivan));
    expect(byClient.status).toBe(403);
    const byAdmin = await request(app).delete(`/api/orders/${ivanOrderId}`).set(bearer(admin));
    expect(byAdmin.status).toBe(204);
  });

  test('владелец удаляет автомобиль (Delete)', async () => {
    const res = await request(app).delete(`/api/cars/${ivanCarId}`).set(bearer(ivan));
    expect(res.status).toBe(204);
    const check = await request(app).get(`/api/cars/${ivanCarId}`).set(bearer(ivan));
    expect(check.status).toBe(404);
  });
});

describe('Swagger', () => {
  test('/api/docs доступен', async () => {
    const res = await request(app).get('/api/docs/').redirects(1);
    expect(res.status).toBe(200);
  });
});
