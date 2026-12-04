const bcrypt = require('bcryptjs');
const app = require('./app');
const { sequelize, User } = require('./db');

async function start() {
  await sequelize.sync();
  // Создаём администратора, если его нет
  const email = process.env.ADMIN_EMAIL || 'admin@autoservice.com';
  if (!(await User.findOne({ where: { email } }))) {
    await User.create({
      name: 'Admin', email, role: 'admin',
      passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin123', 8),
    });
    console.log('Создан администратор', email);
  }
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Server: http://localhost:${port}  Docs: /api/docs`));
}

start().catch((e) => { console.error(e); process.exit(1); });
