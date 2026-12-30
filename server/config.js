// Everything private comes from the .env file. Nothing secret is written in the code.
const e = process.env, on = (...k) => k.every(x => e[x]);
export const cfg = {
  port: +e.PORT || 8925, site: (e.SITE_URL || 'http://localhost:8925').replace(/\/$/, ''), data: e.DATA_DIR || './data', proxy: e.TRUST_PROXY === '1', samples: e.SAMPLE_CATALOGUE === 'show',
  managers: (e.MANAGER_PHONES || '').split(',').map(s => s.trim()).filter(Boolean),
  // With a password of 10 letters or more, the shop manager signs in with it, and phone numbers no longer open the manager
  manager: { user: (e.MANAGER_USER || 'admin').trim().toLowerCase(), pass: e.MANAGER_PASSWORD || '', on: (e.MANAGER_PASSWORD || '').length >= 10 },
  sms: on('MSG91_AUTHKEY', 'MSG91_OTP_TEMPLATE') ? 'msg91' : e.SMS_MODE === 'log' ? 'log' : 'off',
  msg91: { url: e.MSG91_URL || 'https://control.msg91.com/api/v5', key: e.MSG91_AUTHKEY, otp: e.MSG91_OTP_TEMPLATE, placed: e.MSG91_FLOW_PLACED, shipped: e.MSG91_FLOW_SHIPPED },
  online: on('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'),
  rz: { url: e.RAZORPAY_URL || 'https://api.razorpay.com/v1', id: e.RAZORPAY_KEY_ID, secret: e.RAZORPAY_KEY_SECRET, hook: e.RAZORPAY_WEBHOOK_SECRET },
  courier: on('SHIPROCKET_EMAIL', 'SHIPROCKET_PASSWORD', 'SHIPROCKET_PICKUP', 'SHIPROCKET_PIN'),
  sr: { url: e.SHIPROCKET_URL || 'https://apiv2.shiprocket.in/v1/external', email: e.SHIPROCKET_EMAIL, password: e.SHIPROCKET_PASSWORD, pickup: e.SHIPROCKET_PICKUP, pin: e.SHIPROCKET_PIN, hook: e.SHIPROCKET_HOOK_KEY },
};
