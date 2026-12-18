/**
 * Database queries for user accounts.
 * All queries are parameterised to prevent SQL injection.
 */

function findUserByEmail(db, email) {
  return db
    .prepare('SELECT id, email, password_hash, role, created_at FROM users WHERE email = ?')
    .get(email.toLowerCase().trim());
}

function findUserById(db, id) {
  return db
    .prepare('SELECT id, email, role, created_at FROM users WHERE id = ?')
    .get(id);
}

/**
 * Creates a user account along with its empty role-specific profile inside one transaction.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {{ email: string, passwordHash: string, role: 'seeker' | 'employer' }} data
 */
function createUserWithProfile(db, { email, passwordHash, role }) {
  const normalizedEmail = email.toLowerCase().trim();

  const createTx = db.transaction(() => {
    const result = db
      .prepare('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)')
      .run(normalizedEmail, passwordHash, role);

    const userId = Number(result.lastInsertRowid);

    if (role === 'seeker') {
      db.prepare('INSERT INTO seeker_profiles (user_id) VALUES (?)').run(userId);
    } else {
      db.prepare('INSERT INTO employer_profiles (user_id) VALUES (?)').run(userId);
    }

    return { id: userId, email: normalizedEmail, role };
  });

  return createTx();
}

module.exports = {
  findUserByEmail,
  findUserById,
  createUserWithProfile,
};
