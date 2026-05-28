const express = require('express');
const { query } = require('../config/database');
const logger = require('../config/logger');

const router = express.Router();

// Public endpoint: customer submits internal feedback
router.post('/:customerId/feedback', async (req, res) => {
  const { customerId } = req.params;
  const { feedback } = req.body;

  if (!feedback?.trim()) {
    return res.status(400).json({ error: 'Feedback requis' });
  }

  try {
    const { rows } = await query(
      `UPDATE customers SET feedback = $1, status = 'completed'
       WHERE id = $2 RETURNING id, user_id`,
      [feedback.trim(), customerId]
    );

    if (!rows.length) return res.status(404).json({ error: 'Lien invalide' });

    await query(
      `INSERT INTO review_events (customer_id, user_id, event_type, metadata)
       VALUES ($1, $2, 'feedback_submitted', $3)`,
      [rows[0].id, rows[0].user_id, JSON.stringify({ feedback: feedback.trim() })]
    );

    logger.info('Feedback submitted', { customerId });
    res.json({ success: true });
  } catch (err) {
    logger.error('Feedback error', { error: err.message });
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
