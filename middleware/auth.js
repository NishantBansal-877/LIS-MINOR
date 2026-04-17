const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'lis-secret-change-in-production';

function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  // Also accept token from query string (needed for PDF download in new tab)
  const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;

  if (!token) {
    return res.status(401).json({ error: 'No token provided. Please log in.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, patient_id, role, full_name }
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired token. Please log in again.' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

module.exports = { authMiddleware, adminOnly };
