import 'dotenv/config';
const e = process.env;
const prod = e.NODE_ENV === 'production';
if (prod && (!e.JWT_SECRET || e.JWT_SECRET.length < 32)) throw new Error('JWT_SECRET (32+ characters) is required in production');
export const env = {
  prod,
  port: Number(e.PORT) || 5000,
  mongoUri: e.MONGODB_URI || 'mongodb://127.0.0.1:27017/vyra?replicaSet=rs0',
  jwtSecret: e.JWT_SECRET || 'dev-only-secret-change-me',
  clientUrl: (e.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  cloudinary: { cloud_name: e.CLOUDINARY_CLOUD_NAME, api_key: e.CLOUDINARY_API_KEY, api_secret: e.CLOUDINARY_API_SECRET },
  razorpay: { keyId: e.RAZORPAY_KEY_ID, keySecret: e.RAZORPAY_KEY_SECRET, webhookSecret: e.RAZORPAY_WEBHOOK_SECRET },
  shiprocket: { email: e.SHIPROCKET_EMAIL, password: e.SHIPROCKET_PASSWORD, pickupLocation: e.SHIPROCKET_PICKUP_LOCATION, pickupPincode: e.SHIPROCKET_PICKUP_PINCODE, webhookToken: e.SHIPROCKET_WEBHOOK_TOKEN },
  brevo: { apiKey: e.BREVO_API_KEY, senderEmail: e.BREVO_SENDER_EMAIL, senderName: e.BREVO_SENDER_NAME || 'VYRA' },
  whatsapp: { token: e.WHATSAPP_ACCESS_TOKEN, phoneId: e.WHATSAPP_PHONE_NUMBER_ID, lang: e.WHATSAPP_TEMPLATE_LANG || 'en', version: e.WHATSAPP_API_VERSION || 'v21.0' },
};
