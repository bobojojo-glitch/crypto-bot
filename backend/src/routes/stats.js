const express = require('express');
const { query } = require('../config/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const userId = req.user.id;
  try {
    const [overview, ratingDist, trend, recent] = await Promise.all([
      // Overview counts
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status != 'pending') AS total_sent,
           COUNT(*) FILTER (WHERE rating IS NOT NULL) AS total_responses,
           COUNT(*) FILTER (WHERE clicked_google = true) AS google_clicks,
           ROUND(AVG(rating) FILTER (WHERE rating IS NOT NULL), 2) AS avg_rating,
           COUNT(*) FILTER (WHERE rating >= 4) AS positive_reviews,
           COUNT(*) FILTER (WHERE rating < 4 AND rating IS NOT NULL) AS negative_reviews,
           COUNT(*) FILTER (WHERE status = 'pending') AS pending
         FROM customers WHERE user_id = $1`,
        [userId]
      ),
      // Rating distribution
      query(
        `SELECT rating, COUNT(*) AS count
         FROM customers
         WHERE user_id = $1 AND rating IS NOT NULL
         GROUP BY rating ORDER BY rating`,
        [userId]
      ),
      // Weekly trend (last 12 weeks)
      query(
        `SELECT
           DATE_TRUNC('week', created_at) AS week,
           COUNT(*) FILTER (WHERE rating IS NOT NULL) AS responses,
           ROUND(AVG(rating) FILTER (WHERE rating IS NOT NULL), 2) AS avg_rating,
           COUNT(*) FILTER (WHERE clicked_google = true) AS google_clicks
         FROM customers
         WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '12 weeks'
         GROUP BY week ORDER BY week`,
        [userId]
      ),
      // Recent activity (last 10)
      query(
        `SELECT phone, name, rating, feedback, clicked_google, status, created_at
         FROM customers WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 10`,
        [userId]
      ),
    ]);

    const ov = overview.rows[0];
    const totalSent = parseInt(ov.total_sent) || 0;
    const totalResponses = parseInt(ov.total_responses) || 0;

    res.json({
      overview: {
        total_sent: totalSent,
        total_responses: totalResponses,
        response_rate: totalSent > 0 ? Math.round((totalResponses / totalSent) * 100) : 0,
        google_clicks: parseInt(ov.google_clicks) || 0,
        click_rate: totalResponses > 0
          ? Math.round((parseInt(ov.google_clicks) / totalResponses) * 100)
          : 0,
        avg_rating: parseFloat(ov.avg_rating) || 0,
        positive_reviews: parseInt(ov.positive_reviews) || 0,
        negative_reviews: parseInt(ov.negative_reviews) || 0,
        pending: parseInt(ov.pending) || 0,
      },
      rating_distribution: ratingDist.rows.map((r) => ({
        rating: r.rating,
        count: parseInt(r.count),
      })),
      weekly_trend: trend.rows,
      recent_activity: recent.rows,
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
