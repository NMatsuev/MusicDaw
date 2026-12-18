import nodemailer from 'nodemailer';
import { config } from '../config.js';

// Интеграция с почтовым сервисом по SMTP (любой провайдер; для разработки — Mailpit из docker-compose).
// Если SMTP_HOST не задан, письма не отправляются, а приложение работает как обычно.
let transporter = null;

export const isEnabled = () => Boolean(config.smtp.host);

function getTransporter() {
  if (!transporter) {
    const { host, port, secure, user, pass } = config.smtp;
    transporter = nodemailer.createTransport({
      host, port, secure,
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
    });
  }
  return transporter;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function send({ to, subject, text, html }) {
  if (!isEnabled()) return false;
  try {
    await getTransporter().sendMail({ from: config.smtp.from, to, subject, text, html });
    return true;
  } catch (err) {
    console.error('[mail]', err.message); // сбой почты не должен ломать регистрацию
    return false;
  }
}

export const sendWelcome = ({ login, email }) => send({
  to: email,
  subject: 'Добро пожаловать в Студию',
  text: `Здравствуйте, ${login}!\n\nВаш аккаунт создан. Откройте студию и создайте первый проект: ${config.appUrl}\n`,
  html: `<p>Здравствуйте, <b>${esc(login)}</b>!</p><p>Ваш аккаунт создан. <a href="${esc(config.appUrl)}">Откройте студию</a> и создайте первый проект.</p>`,
});
