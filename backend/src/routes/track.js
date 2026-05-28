const express = require('express');
const { query } = require('../config/database');
const logger = require('../config/logger');

const router = express.Router();

// Google review click tracking redirect
router.get('/:token', async (req, res) => {
  const { token } = req.params;
  try {
    const { rows } = await query(
      `SELECT c.id, c.user_id, u.google_review_url
       FROM customers c
       JOIN users u ON c.user_id = u.id
       WHERE c.click_token = $1`,
      [token]
    );

    if (!rows.length) {
      return res.status(404).send('Lien invalide ou expiré.');
    }

    const { id, user_id, google_review_url } = rows[0];

    await query(
      `UPDATE customers SET clicked_google = true, google_clicked_at = NOW(), status = 'completed'
       WHERE id = $1`,
      [id]
    );

    await query(
      `INSERT INTO review_events (customer_id, user_id, event_type) VALUES ($1, $2, 'google_clicked')`,
      [id, user_id]
    );

    logger.info('Google review click tracked', { customerId: id });

    const destination = google_review_url || 'https://www.google.com/maps';
    res.redirect(302, destination);
  } catch (err) {
    logger.error('Track error', { error: err.message });
    res.redirect(302, 'https://www.google.com/maps');
  }
});

module.exports = router;
