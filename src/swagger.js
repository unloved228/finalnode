// Swagger / OpenAPI 3.0 описание API
const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const body = (schema, example) => ({ required: true, content: { 'application/json': { schema, example } } });
const ok = (description, schema) => ({ description, content: { 'application/json': { schema } } });
const err = (description) => ({ description, content: { 'application/json': { schema: ref('Error') } } });
const secure = [{ bearerAuth: [] }];

const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer' }, description: 'ID ресурса' };
const pageParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', default: 1 }, description: 'Номер страницы' },
  { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, maximum: 100 }, description: 'Размер страницы' },
];
const list = (name) => ({
  type: 'object',
  properties: { data: { type: 'array', items: ref(name) }, meta: ref('PageMeta') },
});
const common = {
  401: err('Нет токена или он недействителен'),
  403: err('Недостаточно прав / не владелец ресурса'),
};

module.exports = {
  openapi: '3.0.0',
  info: {
    title: 'Autoservice API',
    version: '1.0.0',
    description: 'API автомастерской: клиенты, автомобили, заказы на ремонт.',
  },
  servers: [{ url: '/' }],
  tags: [
    { name: 'Auth' }, { name: 'Users' }, { name: 'Cars' }, { name: 'Orders' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string', example: 'Сообщение об ошибке' } } },
      PageMeta: {
        type: 'object',
        properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, pages: { type: 'integer' } },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 }, name: { type: 'string', example: 'Иван' },
          email: { type: 'string', example: 'ivan@mail.com' }, role: { type: 'string', enum: ['client', 'admin'] },
        },
      },
      RegisterInput: {
        type: 'object', required: ['name', 'email', 'password'],
        properties: { name: { type: 'string' }, email: { type: 'string' }, password: { type: 'string', minLength: 6 } },
      },
      LoginInput: {
        type: 'object', required: ['email', 'password'],
        properties: { email: { type: 'string' }, password: { type: 'string' } },
      },
      Tokens: {
        type: 'object',
        properties: { accessToken: { type: 'string' }, refreshToken: { type: 'string' } },
      },
      LoginResponse: {
        type: 'object',
        properties: { accessToken: { type: 'string' }, refreshToken: { type: 'string' }, user: ref('User') },
      },
      RefreshInput: { type: 'object', required: ['refreshToken'], properties: { refreshToken: { type: 'string' } } },
      Car: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, brand: { type: 'string', example: 'Toyota' }, model: { type: 'string', example: 'Camry' },
          year: { type: 'integer', example: 2018 }, plate: { type: 'string', example: 'A123BC' },
          userId: { type: 'integer', description: 'Владелец' },
        },
      },
      CarInput: {
        type: 'object', required: ['brand', 'model', 'year', 'plate'],
        properties: {
          brand: { type: 'string' }, model: { type: 'string' }, year: { type: 'integer' }, plate: { type: 'string' },
          userId: { type: 'integer', description: 'Только для админа: владелец авто' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, description: { type: 'string', example: 'Замена масла и фильтров' },
          status: { type: 'string', enum: ['new', 'in_progress', 'done', 'cancelled'] },
          price: { type: 'number', nullable: true, example: 5000 },
          carId: { type: 'integer' }, userId: { type: 'integer' },
        },
      },
      OrderCreateInput: {
        type: 'object', required: ['carId', 'description'],
        properties: { carId: { type: 'integer' }, description: { type: 'string' } },
      },
      OrderUpdateInput: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          status: { type: 'string', enum: ['new', 'in_progress', 'done', 'cancelled'], description: 'Только админ' },
          price: { type: 'number', description: 'Только админ' },
        },
      },
    },
  },
  paths: {
    '/api/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Регистрация клиента',
        requestBody: body(ref('RegisterInput'), { name: 'Иван', email: 'ivan@mail.com', password: '123456' }),
        responses: { 201: ok('Пользователь создан', ref('User')), 400: err('Ошибка валидации'), 409: err('Email уже занят') },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Вход (access + refresh токены)',
        requestBody: body(ref('LoginInput'), { email: 'admin@autoservice.com', password: 'admin123' }),
        responses: { 200: ok('Успешный вход', ref('LoginResponse')), 401: err('Неверный email или пароль') },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'], summary: 'Обновить пару токенов по refresh-токену',
        requestBody: body(ref('RefreshInput')),
        responses: { 200: ok('Новая пара токенов', ref('Tokens')), 400: err('Нет refreshToken'), 401: err('Неверный refresh-токен') },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'], summary: 'Выход (refresh-токен аннулируется)', security: secure,
        responses: { 204: { description: 'Выход выполнен' }, 401: common[401] },
      },
    },
    '/api/users': {
      get: {
        tags: ['Users'], summary: 'Список пользователей (только админ)', security: secure,
        parameters: [...pageParams, { name: 'role', in: 'query', schema: { type: 'string', enum: ['client', 'admin'] }, description: 'Фильтр по роли' }],
        responses: { 200: ok('Список', list('User')), ...common },
      },
    },
    '/api/cars': {
      post: {
        tags: ['Cars'], summary: 'Добавить автомобиль', security: secure,
        requestBody: body(ref('CarInput'), { brand: 'Toyota', model: 'Camry', year: 2018, plate: 'A123BC' }),
        responses: { 201: ok('Создан', ref('Car')), 400: err('Ошибка валидации'), 404: err('Пользователь не найден'), 409: err('Номер уже есть'), 401: common[401] },
      },
      get: {
        tags: ['Cars'], summary: 'Список автомобилей (клиент — свои, админ — все)', security: secure,
        parameters: [
          ...pageParams,
          { name: 'brand', in: 'query', schema: { type: 'string' }, description: 'Фильтр по марке (частичное совпадение)' },
          { name: 'year', in: 'query', schema: { type: 'integer' }, description: 'Фильтр по году' },
          { name: 'userId', in: 'query', schema: { type: 'integer' }, description: 'Только админ: фильтр по владельцу' },
        ],
        responses: { 200: ok('Список', list('Car')), 401: common[401] },
      },
    },
    '/api/cars/{id}': {
      get: {
        tags: ['Cars'], summary: 'Получить автомобиль', security: secure, parameters: [idParam],
        responses: { 200: ok('Автомобиль', ref('Car')), ...common, 404: err('Не найден') },
      },
      put: {
        tags: ['Cars'], summary: 'Изменить автомобиль (владелец или админ)', security: secure, parameters: [idParam],
        requestBody: body(ref('CarInput')),
        responses: { 200: ok('Обновлён', ref('Car')), 400: err('Ошибка валидации'), ...common, 404: err('Не найден') },
      },
      delete: {
        tags: ['Cars'], summary: 'Удалить автомобиль (владелец или админ)', security: secure, parameters: [idParam],
        responses: { 204: { description: 'Удалён' }, ...common, 404: err('Не найден') },
      },
    },
    '/api/orders': {
      post: {
        tags: ['Orders'], summary: 'Создать заказ на ремонт', security: secure,
        requestBody: body(ref('OrderCreateInput'), { carId: 1, description: 'Замена масла' }),
        responses: { 201: ok('Создан', ref('Order')), 400: err('Ошибка валидации'), ...common, 404: err('Автомобиль не найден') },
      },
      get: {
        tags: ['Orders'], summary: 'Список заказов (клиент — свои, админ — все)', security: secure,
        parameters: [
          ...pageParams,
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['new', 'in_progress', 'done', 'cancelled'] }, description: 'Фильтр по статусу' },
          { name: 'carId', in: 'query', schema: { type: 'integer' }, description: 'Фильтр по автомобилю' },
          { name: 'userId', in: 'query', schema: { type: 'integer' }, description: 'Только админ: фильтр по клиенту' },
        ],
        responses: { 200: ok('Список', list('Order')), 400: err('Неверный status'), 401: common[401] },
      },
    },
    '/api/orders/{id}': {
      get: {
        tags: ['Orders'], summary: 'Получить заказ', security: secure, parameters: [idParam],
        responses: { 200: ok('Заказ', ref('Order')), ...common, 404: err('Не найден') },
      },
      put: {
        tags: ['Orders'], summary: 'Изменить заказ', security: secure, parameters: [idParam],
        description: 'Клиент: только description и только пока статус new. Админ: description, status, price.',
        requestBody: body(ref('OrderUpdateInput'), { status: 'in_progress', price: 5000 }),
        responses: { 200: ok('Обновлён', ref('Order')), 400: err('Ошибка валидации'), ...common, 404: err('Не найден') },
      },
      delete: {
        tags: ['Orders'], summary: 'Удалить заказ', security: secure, parameters: [idParam],
        description: 'Клиент: только свой и только со статусом new. Админ: любой.',
        responses: { 204: { description: 'Удалён' }, ...common, 404: err('Не найден') },
      },
    },
  },
};
