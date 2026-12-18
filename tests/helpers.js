const request = require('supertest');

/**
 * Extracts the CSRF token from a rendered HTML form's hidden `_csrf` input.
 */
function extractCsrf(html) {
  const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
  return match ? match[1] : '';
}

/**
 * Registers a user via GET -> POST /auth/register (simulating HTTPS proxy when headers passed)
 * and returns the authenticated Supertest agent.
 */
async function registerAgent(app, { email, password = 'Password123!', role = 'seeker', proxyHttps = false }) {
  const agent = request.agent(app);
  const headers = proxyHttps ? { 'X-Forwarded-Proto': 'https' } : {};

  const getRes = await agent.get('/auth/register').set(headers);
  const csrf = extractCsrf(getRes.text);

  const postRes = await agent
    .post('/auth/register')
    .set(headers)
    .type('form')
    .send({
      _csrf: csrf,
      email,
      role,
      password,
      confirm_password: password,
    });

  return { agent, postRes, csrf };
}

/**
 * Creates a minimal valid PDF buffer (%PDF-1.4 header).
 */
function makePdfBuffer(text = 'JobBridge Test Resume') {
  return Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Title (${text}) >>\nendobj\n%%EOF\n`, 'utf8');
}

module.exports = {
  extractCsrf,
  registerAgent,
  makePdfBuffer,
};
