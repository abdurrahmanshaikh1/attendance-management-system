import axios from "axios";
import config from "../../config/environment.js";

export async function sendVerificationEmail({ email, token }) {
  const url = new URL(`/user-verification/${encodeURIComponent(token)}`, config.FRONTEND_URL);
  if (!config.BREVO_SENDER_EMAIL) throw new Error("Set BREVO_SENDER_EMAIL to your verified Brevo sender.");
  await axios.post("https://api.brevo.com/v3/smtp/email", {
    sender: { name: "Attendance Management System", email: config.BREVO_SENDER_EMAIL },
    to: [{ email }],
    subject: "Verify your email address",
    textContent: `Confirm your address to finish setting up your attendance account. This link expires in 24 hours.\n\n${url.href}`,
    htmlContent: `<p>Confirm your address to finish setting up your attendance account.</p><p><a href="${url.href}">Verify email</a></p><p>This link expires in 24 hours.</p>`,
  }, { timeout: 10000, headers: { "api-key": config.BREVO_API_KEY } });
}
