// Shared slot/table helpers used by both admin booking and the customer portal.

export const STATUSES = ['pending', 'booked', 'seated', 'cancelled', 'no_show', 'completed'];
export const ACTIVE_STATUSES = ['pending', 'booked', 'seated'];

export const isPositiveInt = v => Number.isInteger(Number(v)) && Number(v) > 0;
export const isDateTime = v => typeof v === 'string'
  && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(v);
export const cleanText = v => (typeof v === 'string' ? v.trim() : v);

export function branchId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function validateSlot(res_start, res_end, party_size) {
  if (!isPositiveInt(party_size)) return 'Party size must be a positive whole number';
  if (!isDateTime(res_start) || !isDateTime(res_end)) return 'Enter valid start and end date-times';
  const start = res_start.replace(' ', 'T');
  const end = res_end.replace(' ', 'T');
  if (new Date(end) <= new Date(start)) return 'End time must be after start time';
  return null;
}

export function slotRange(res_start, res_end) {
  return {
    start: res_start.replace(' ', 'T'),
    end: res_end.replace(' ', 'T'),
  };
}

// Returns a free table that fits the party, either the explicitly selected one
// or the smallest suitable table available for the slot.
export async function findTableForSlot(conn, { party, branch, start, end, tableId = null }) {
  const activePlaceholders = ACTIVE_STATUSES.map(() => '?').join(',');

  if (isPositiveInt(tableId)) {
    const [rows] = await conn.query(`
      SELECT t.* FROM restaurant_tables t
      WHERE t.table_id=? AND t.is_active=TRUE AND t.capacity >= ?
        AND (? IS NULL OR t.branch_id = ?)
        AND NOT EXISTS (
          SELECT 1 FROM reservations r
          WHERE r.table_id = t.table_id
            AND (? IS NULL OR r.branch_id = ?)
            AND r.status IN (${activePlaceholders})
            AND ? < r.res_end AND ? > r.res_start)`,
      [Number(tableId), party, branch, branch, branch, branch,
        ...ACTIVE_STATUSES, start, end]);
    return rows[0] || null;
  }

  const [rows] = await conn.query(`
    SELECT t.* FROM restaurant_tables t
    WHERE t.is_active=TRUE AND t.capacity >= ?
      AND (? IS NULL OR t.branch_id = ?)
      AND t.table_id NOT IN (
        SELECT table_id FROM reservations
        WHERE (? IS NULL OR branch_id = ?)
          AND status IN (${activePlaceholders})
          AND ? < res_end AND ? > res_start)
    ORDER BY t.capacity ASC, t.table_id ASC
    LIMIT 1`,
    [party, branch, branch, branch, branch, ...ACTIVE_STATUSES, start, end]);
  return rows[0] || null;
}
