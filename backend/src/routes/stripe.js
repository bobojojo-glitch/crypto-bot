const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { query } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const logger = require('../config/logger');

const router = express.Router();

const PLANS = {
  basic: {
    name: 'Basic',
    priceId: process.env.STRIPE_PRICE_BASIC,
    price: 89,
    sms: 100,
  },
  pro: {
    name: 'Pro',
    priceId: process.env.STRIPE_PRICE_PRO,
    price: 149,
    sms: 300,
  },
  business: {
    name: 'Business',
    priceId: process.env.STRIPE_PRICE_BUSINESS,
    price: 299,
    sms: 'Illimité',
  },
};

// Create Stripe checkout session
router.post('/create-checkout', requireAuth, async (req, res) => {
  const { plan } = req.body;
  if (!PLANS[plan]) return res.status(400).json({ error: 'Plan invalide' });

  try {
    let customerId = req.user.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: req.user.email,
        name: req.user.business_name,
        metadata: { userId: req.user.id },
      });
      customerId = customer.id;
      await query('UPDATE users SET stripe_customer_id = $1 WHERE id = $2', [customerId, req.user.id]);
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      mode: 'subscription',
      currency: 'chf',
      line_items: [{ price: PLANS[plan].priceId, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}/dashboard?payment=success`,
      cancel_url: `${process.env.FRONTEND_URL}/pricing?payment=cancelled`,
      metadata: { userId: req.user.id, plan },
      subscription_data: { metadata: { userId: req.user.id, plan } },
    });

    res.json({ url: session.url });
  } catch (err) {
    logger.error('Stripe checkout error', { error: err.message });
    res.status(500).json({ error: 'Erreur lors de la création du paiement' });
  }
});

// Create billing portal session
router.post('/portal', requireAuth, async (req, res) => {
  if (!req.user.stripe_customer_id) {
    return res.status(400).json({ error: 'Aucun abonnement actif' });
  }
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: req.user.stripe_customer_id,
      return_url: `${process.env.FRONTEND_URL}/dashboard`,
    });
    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Stripe webhook
router.post('/webhook', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    logger.warn('Stripe webhook signature failed', { error: err.message });
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Idempotency check
  const already = await query('SELECT id FROM stripe_events WHERE stripe_event_id = $1', [event.id]);
  if (already.rows.length) return res.json({ received: true });

  try {
    await query(
      `INSERT INTO stripe_events (stripe_event_id, event_type, payload) VALUES ($1, $2, $3)`,
      [event.id, event.type, JSON.stringify(event.data)]
    );

    const subscription = event.data.object;
    const userId = subscription.metadata?.userId;

    if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
      const plan = subscription.metadata?.plan || 'basic';
      const status = subscription.status;
      const activePlan = ['active', 'trialing'].includes(status) ? plan : 'cancelled';

      if (userId) {
        await query(
          `UPDATE users SET plan = $1, stripe_subscription_id = $2 WHERE id = $3`,
          [activePlan, subscription.id, userId]
        );
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      if (userId) {
        await query('UPDATE users SET plan = $1 WHERE id = $2', ['cancelled', userId]);
      }
    }

    res.json({ received: true });
  } catch (err) {
    logger.error('Webhook processing error', { error: err.message });
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

router.get('/plans', (_req, res) => {
  res.json({ plans: PLANS });
});

module.exports = router;
