import crypto from 'crypto';
import { WEBHOOK_CONFIG } from '../state.js';

export async function sendWebhookNotification (event: string, data: any) {
  const payload = JSON.stringify({ event, data, timestamp: Date.now() });

  const signature = crypto
    .createHmac('sha256', WEBHOOK_CONFIG.secret)
    .update(payload)
    .digest('hex');

  console.log(`[Webhook] Envoi de la notification vers ${WEBHOOK_CONFIG.url}...`);

  try {
    const response = await fetch(WEBHOOK_CONFIG.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-LogiTrack-Signature': signature, // Le header standard de sécurité
      },
      body: payload,
    });

    if (response.ok) {
      console.log(`[Webhook] Livré avec succès ! Code: ${response.status}`);
    } else {
      console.error(`[Webhook] Échec de livraison. Code: ${response.status}`);
    }
  } catch (err) {
    console.error('[Webhook] Erreur réseau lors de l\'envoi :', err);
  }
}
