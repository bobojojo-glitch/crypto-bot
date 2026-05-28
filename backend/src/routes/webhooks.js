const express = require('express');
const { query } = require('../config/database');
const { sendFollowUpSms } = require('../services/twilio');
const logger = require('../config/logger');

const router = express.Router();

// Twilio inbound SMS webhook
router.post('/twilio/inbound', express.urlencoded({ extended: false }), async (req, res) => {
  const { From, Body } = req.body;
  if (!From || !Body) return res.sendStatus(204);

  const phone = From.trim();
  const ratingText = Body.trim();
  const rating = parseInt(ratingText, 10);

  logger.info('Inbound SMS', { phone, body: Body });

  // Reply with TwiML (empty = no auto-reply, we send programmatically)
  res.set('Content-Type', 'text/xml');
  res.send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');

  if (isNaN(rating) || rating < 1 || rating > 5) {
    return; // Ignore non-rating messages
  }

  try {
    // Find the most recent pending customer with this phone
    const { rows } = await query(
      `SELECT c.*, u.google_review_url, u.business_name, u.language as business_lang
       FROM customers c
       JOIN users u ON c.user_id = u.id
       WHERE c.phone = $1 AND c.status = 'sms_sent'
       ORDER BY c.sms_sent_at DESC LIMIT 1`,
      [phone]
    );

    if (!rows.length) return;

    const customer = rows[0];
    const lang = customer.language || customer.business_lang || 'fr';

    await query(
      `UPDATE customers SET rating = $1, status = $2 WHERE id = $3`,
      [rating, 'rating_received', customer.id]
    );

    await query(
      `INSERT INTO review_events (customer_id, user_id, event_type, metadata)
       VALUES ($1, $2, 'rating_received', $3)`,
      [customer.id, customer.user_id, JSON.stringify({ rating })]
    );

    await sendFollowUpSms(customer, rating, lang);
  } catch (err) {
    logger.error('Error processing inbound SMS', { error: err.message, phone });
  }
});

module.exports = router;
