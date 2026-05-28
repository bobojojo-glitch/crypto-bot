const SMS_LIMITS = {
  trial: 10,
  basic: 100,
  pro: 300,
  business: Infinity,
};

function requireActiveSubscription(req, res, next) {
  const { plan } = req.user;
  if (!plan || plan === 'cancelled') {
    return res.status(403).json({ error: 'Abonnement inactif. Veuillez souscrire à un plan.' });
  }
  next();
}

function checkSmsLimit(req, res, next) {
  const { plan, sms_used_this_month } = req.user;
  const limit = SMS_LIMITS[plan] ?? 0;
  if (sms_used_this_month >= limit) {
    return res.status(403).json({
      error: `Limite SMS atteinte pour votre plan (${limit}/mois). Passez à un plan supérieur.`,
      upgrade_required: true,
    });
  }
  next();
}

module.exports = { requireActiveSubscription, checkSmsLimit, SMS_LIMITS };
