const { Sequelize, DataTypes } = require('sequelize');

const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, {
      dialect: 'postgres',
      logging: false,
      dialectOptions: process.env.DB_SSL === 'true' ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    })
  : new Sequelize({
      dialect: 'sqlite',
      storage: process.env.NODE_ENV === 'test' ? ':memory:' : 'dev.sqlite',
      logging: false,
    });

// Пользователь (клиент или администратор)
const User = sequelize.define('User', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('client', 'admin'), allowNull: false, defaultValue: 'client' },
  refreshToken: { type: DataTypes.TEXT, allowNull: true },
});

// Автомобиль клиента
const Car = sequelize.define('Car', {
  brand: { type: DataTypes.STRING, allowNull: false },
  model: { type: DataTypes.STRING, allowNull: false },
  year: { type: DataTypes.INTEGER, allowNull: false },
  plate: { type: DataTypes.STRING, allowNull: false, unique: true },
});

// Заказ-наряд на ремонт
const Order = sequelize.define('Order', {
  description: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('new', 'in_progress', 'done', 'cancelled'), allowNull: false, defaultValue: 'new' },
  price: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
});

User.hasMany(Car, { foreignKey: 'userId', onDelete: 'CASCADE' });
Car.belongsTo(User, { foreignKey: 'userId' });
Car.hasMany(Order, { foreignKey: 'carId', onDelete: 'CASCADE' });
Order.belongsTo(Car, { foreignKey: 'carId' });
User.hasMany(Order, { foreignKey: 'userId', onDelete: 'CASCADE' });
Order.belongsTo(User, { foreignKey: 'userId' });

module.exports = { sequelize, User, Car, Order };
