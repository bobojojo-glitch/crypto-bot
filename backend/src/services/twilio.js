const twilio = require('twilio');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../config/database');
const logger = require('../config/logger');

const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const FROM = process.env.TWILIO_PHONE_NUMBER;
const BASE_URL = process.env.APP_BASE_URL;

const MESSAGES = {
  fr: {
    initial: (businessName) =>
      `Bonjour ! Merci de votre visite chez ${businessName}. Comment évaluez-vous votre expérience ? Répondez avec un chiffre de 1 à 5 (1 = mauvais, 5 = excellent). Merci !`,
    positive: (link) =>
      `Super ! 🌟 Merci pour votre avis positif ! Partagez-le sur Google pour aider d'autres clients : ${link}`,
    negative: (link) =>
      `Merci pour votre retour. Votre opinion nous aide à nous améliorer. Partagez vos remarques ici : ${link}`,
  },
  de: {
    initial: (businessName) =>
      `Hallo! Danke für Ihren Besuch bei ${businessName}. Wie bewerten Sie Ihre Erfahrung? Antworten Sie mit einer Zahl von 1 bis 5 (1 = schlecht, 5 = ausgezeichnet). Danke!`,
    positive: (link) =>
      `Wunderbar! 🌟 Vielen Dank für Ihre positive Bewertung! Teilen Sie sie auf Google: ${link}`,
    negative: (link) =>
      `Vielen Dank für Ihr Feedback. Ihre Meinung hilft uns, uns zu verbessern. Teilen Sie uns Ihre Anmerkungen mit: ${link}`,
  },
};

function getMessages(lang) {
  return MESSAGES[lang] || MESSAGES.fr;
}

async function sendSms(to, body, customerId, userId) {
  try {
    const message = await client.messages.create({ from: FROM, to, body });
    await query(
      `INSERT INTO sms_logs (customer_id, user_id, phone, message, direction, twilio_sid, status)
       VALUES ($1, $2, $3, $4, 'outbound', $5, $6)`,
      [customerId, userId, to, body, message.sid, message.status]
    );
    logger.info('SMS sent', { to, sid: message.sid });
    return message;
  } catch (err) {
    await query(
      `INSERT INTO sms_logs (customer_id, user_id, phone, message, direction, status, error_message)
       VALUES ($1, $2, $3, $4, 'outbound', 'failed', $5)`,
      [customerId, userId, to, body, err.message]
    );
    logger.error('SMS send failed', { to, error: err.message });
    throw err;
  }
}

async function sendInitialSms(customer, businessName, lang) {
  const msgs = getMessages(lang);
  const body = msgs.initial(businessName);
  await sendSms(customer.phone, body, customer.id, customer.user_id);

  await query(
    `UPDATE customers SET status = 'sms_sent', sms_sent_at = NOW() WHERE id = $1`,
    [customer.id]
  );

  await query(
    `UPDATE users SET sms_used_this_month = sms_used_this_month + 1 WHERE id = $1`,
    [customer.user_id]
  );

  await query(
    `INSERT INTO review_events (customer_id, user_id, event_type) VALUES ($1, $2, 'sms_sent')`,
    [customer.id, customer.user_id]
  );
}

async function sendFollowUpSms(customer, rating, lang) {
  const msgs = getMessages(lang);
  let body;
  let newStatus;

  if (rating >= 4) {
    // Generate unique click-tracking token
    const token = uuidv4();
    await query(`UPDATE customers SET click_token = $1 WHERE id = $2`, [token, customer.id]);
    const trackingUrl = `${BASE_URL}/r/${token}`;
    body = msgs.positive(trackingUrl);
    newStatus = 'google_sent';
  } else {
    // Internal feedback form link
    const feedbackUrl = `${BASE_URL}/feedback/${customer.id}`;
    body = msgs.negative(feedbackUrl);
    newStatus = 'feedback_sent';
  }

  await sendSms(customer.phone, body, customer.id, customer.user_id);
  await query(`UPDATE customers SET status = $1 WHERE id = $2`, [newStatus, customer.id]);

  const eventType = rating >= 4 ? 'google_link_sent' : 'feedback_link_sent';
  await query(
    `INSERT INTO review_events (customer_id, user_id, event_type, metadata) VALUES ($1, $2, $3, $4)`,
    [customer.id, customer.user_id, eventType, JSON.stringify({ rating })]
  );
}

module.exports = { sendInitialSms, sendFollowUpSms };
