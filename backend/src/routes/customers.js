const express = require('express');
const { query } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { requireActiveSubscription, checkSmsLimit } = require('../middleware/subscription');

const router = express.Router();

router.use(requireAuth);

// List customers with pagination
router.get('/', async (req, res) => {
  const { page = 1, limit = 50, status } = req.query;
  const offset = (page - 1) * limit;

  try {
    const conditions = ['user_id = $1'];
    const params = [req.user.id];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const where = conditions.join(' AND ');
    const [dataResult, countResult] = await Promise.all([
      query(
        `SELECT id, phone, name, language, status, rating, feedback, clicked_google,
                sms_sent_at, created_at
         FROM customers WHERE ${where}
         ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      query(`SELECT COUNT(*) FROM customers WHERE ${where}`, params),
    ]);

    res.json({
      customers: dataResult.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Add a single customer (schedules SMS in 60 min)
router.post('/', requireActiveSubscription, checkSmsLimit, async (req, res) => {
  const { phone, name, language } = req.body;
  if (!phone) return res.status(400).json({ error: 'Numéro de téléphone requis' });

  const normalizedPhone = phone.replace(/\s/g, '');
  if (!/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) {
    return res.status(400).json({ error: 'Numéro de téléphone invalide' });
  }

  const delayMinutes = parseInt(process.env.SMS_DELAY_MINUTES) || 60;
  const scheduledAt = new Date(Date.now() + delayMinutes * 60 * 1000);
  const lang = language || req.user.language || 'fr';

  try {
    const { rows } = await query(
      `INSERT INTO customers (user_id, phone, name, language, scheduled_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.id, normalizedPhone, name, lang, scheduledAt]
    );
    res.status(201).json({ customer: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Bulk add customers
router.post('/bulk', requireActiveSubscription, async (req, res) => {
  const { customers } = req.body;
  if (!Array.isArray(customers) || !customers.length) {
    return res.status(400).json({ error: 'Liste de clients requise' });
  }
  if (customers.length > 500) {
    return res.status(400).json({ error: 'Maximum 500 clients par import' });
  }

  const delayMinutes = parseInt(process.env.SMS_DELAY_MINUTES) || 60;
  const scheduledAt = new Date(Date.now() + delayMinutes * 60 * 1000);

  try {
    const values = customers
      .filter((c) => c.phone)
      .map((c, i) => {
        const base = i * 5;
        return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
      })
      .join(', ');

    const params = customers
      .filter((c) => c.phone)
      .flatMap((c) => [
        req.user.id,
        c.phone.replace(/\s/g, ''),
        c.name || null,
        c.language || req.user.language || 'fr',
        scheduledAt,
      ]);

    const { rows } = await query(
      `INSERT INTO customers (user_id, phone, name, language, scheduled_at)
       VALUES ${values} RETURNING id`,
      params
    );
    res.status(201).json({ created: rows.length });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get single customer
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT * FROM customers WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Client introuvable' });
    res.json({ customer: rows[0] });
  } catch {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Delete customer
router.delete('/:id', async (req, res) => {
  try {
    const { rowCount } = await query(
      'DELETE FROM customers WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Client introuvable' });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
