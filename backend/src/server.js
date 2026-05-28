require('dotenv').config();
const app = require('./app');
const { startScheduler } = require('./services/scheduler');
const logger = require('./config/logger');

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT} [${process.env.NODE_ENV}]`);
  startScheduler();
});
