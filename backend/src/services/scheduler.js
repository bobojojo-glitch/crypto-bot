const cron = require('node-cron');
const { query } = require('../config/database');
const { sendInitialSms } = require('./twilio');
const logger = require('../config/logger');

async function processScheduledSms() {
  logger.info('Scheduler: checking pending SMS...');
  try {
    // Reset monthly SMS counter for users whose reset date has passed
    await query(
      `UPDATE users SET sms_used_this_month = 0, sms_reset_date = CURRENT_DATE
       WHERE sms_reset_date < CURRENT_DATE`
    );

    // Fetch customers due for their initial SMS
    const { rows: customers } = await query(
      `SELECT c.*, u.business_name, u.language as business_lang, u.plan,
              u.sms_used_this_month, u.google_review_url
       FROM customers c
       JOIN users u ON c.user_id = u.id
       WHERE c.status = 'pending'
         AND c.scheduled_at <= NOW()
         AND u.plan NOT IN ('cancelled')
       LIMIT 50`
    );

    if (!customers.length) {
      logger.info('Scheduler: no pending SMS to send');
      return;
    }

    logger.info(`Scheduler: sending ${customers.length} SMS`);

    for (const customer of customers) {
      try {
        const lang = customer.language || customer.business_lang || 'fr';
        await sendInitialSms(customer, customer.business_name, lang);
        logger.info('Scheduler: SMS sent', { customerId: customer.id, phone: customer.phone });
      } catch (err) {
        logger.error('Scheduler: SMS failed', { customerId: customer.id, error: err.message });
        // Mark as failed to avoid infinite retry
        await query(
          `UPDATE customers SET status = 'failed' WHERE id = $1`,
          [customer.id]
        );
      }
    }
  } catch (err) {
    logger.error('Scheduler error', { error: err.message });
  }
}

function startScheduler() {
  // Run every 2 minutes
  cron.schedule('*/2 * * * *', processScheduledSms);
  logger.info('SMS scheduler started (every 2 minutes)');
}

module.exports = { startScheduler, processScheduledSms };
