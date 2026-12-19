const { HttpError } = require('../utils/response');

function matchesFilter(row, filter) {
  if (!filter || Object.keys(filter).length === 0) return true;
  return Object.entries(filter).every(([k, v]) => row[k] === v);
}

/**
 * Scope checking only applies to API-key callers (AI agents, MCP clients).
 * JWT users and anonymous requests are governed by the route's own
 * requireAuth / requireRole middleware — unchanged from before scope work.
 */
exports.canAccess = (req, resource, action, row) => {
  // No API key → not a scoped caller → allow. Route-level auth decides.
  if (!req.apiKey) return true;

  return req.apiKey.scopes.some((s) =>
    s.resource === resource &&
    Array.isArray(s.actions) && s.actions.includes(action) &&
    matchesFilter(row || {}, s.filter)
  );
};

exports.assertAccess = (req, resource, action, row) => {
  if (!exports.canAccess(req, resource, action, row)) {
    throw new HttpError(403, 'Permission denied for this resource', 'FORBIDDEN');
  }
};

exports.filterRows = (req, resource, action, rows) => {
  // No API key → return all rows. Route-level auth decides.
  if (!req.apiKey) return rows;
  return rows.filter((row) => exports.canAccess(req, resource, action, row));
};