import crypto from 'crypto';

const SECRET = 'super_secret_key_12345';

Bun.serve({
  port: 3001,
  async fetch (req) {
    if (req.method === 'POST' && req.url.endsWith('/webhook-receiver')) {
      const signatureReceived = req.headers.get('x-logitrack-signature');
      const rawBody = await req.text();

      // Vérification de la signature
      const expectedSignature = crypto
        .createHmac('sha256', SECRET)
        .update(rawBody)
        .digest('hex');

      if (signatureReceived === expectedSignature) {
        console.log('📥 [Receiver] Webhook REÇU et VALIDÉ ! Payload :', JSON.parse(rawBody));
        return new Response('OK', { status: 200 });
      } else {
        console.log('🚨 [Receiver] Signature invalide ! Requête rejetée.');
        return new Response('Bad Signature', { status: 401 });
      }
    }
    return new Response('Not Found', { status: 404 });
  }
});

console.log("👂 Serveur client à l'écoute des webhooks sur http://localhost:3001/webhook-receiver");
