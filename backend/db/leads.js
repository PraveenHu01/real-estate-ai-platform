const crypto = require('crypto');
const { query, queryOne } = require('./postgres');

// In-memory fallback if Postgres is temporarily unreachable
const memoryLeads = [];

function toLead(row) {
  if (!row) return null;
  return {
    id: row.id,
    propertyId: row.property_id || null,
    propertyTitle: row.property_title || '',
    name: row.name,
    phone: row.phone,
    email: row.email || '',
    inquiryType: row.inquiry_type || 'Site_Visit',
    preferredDate: row.preferred_date || '',
    message: row.message || '',
    budgetRange: row.budget_range || '',
    status: row.status || 'New',
    assignedAgentId: row.assigned_agent_id || null,
    notes: row.notes || '',
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Date.now(),
  };
}

async function createLead({
  propertyId = null,
  propertyTitle = '',
  name,
  phone,
  email = '',
  inquiryType = 'Site_Visit',
  preferredDate = '',
  message = '',
  budgetRange = '',
  assignedAgentId = null,
  notes = '',
}) {
  const id = `lead-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const now = Date.now();

  const lead = {
    id,
    property_id: propertyId,
    property_title: propertyTitle,
    name,
    phone,
    email,
    inquiry_type: inquiryType,
    preferred_date: preferredDate,
    message,
    budget_range: budgetRange,
    status: 'New',
    assigned_agent_id: assignedAgentId,
    notes,
    created_at: now,
    updated_at: now,
  };

  try {
    const row = await queryOne(
      `INSERT INTO leads (
        id, property_id, property_title, name, phone, email, inquiry_type,
        preferred_date, message, budget_range, status, assigned_agent_id, notes,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *`,
      [
        id, propertyId, propertyTitle, name, phone, email, inquiryType,
        preferredDate, message, budgetRange, 'New', assignedAgentId, notes,
        now, now
      ]
    );
    return toLead(row);
  } catch (err) {
    console.warn('[leads] Fallback to memory store:', err.message);
    const converted = toLead(lead);
    memoryLeads.unshift(converted);
    return converted;
  }
}

async function findLeads({ status, propertyId, assignedAgentId, limit = 50, offset = 0 } = {}) {
  try {
    const conditions = [];
    const params = [];

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    if (propertyId) {
      params.push(propertyId);
      conditions.push(`property_id = $${params.length}`);
    }

    if (assignedAgentId) {
      params.push(assignedAgentId);
      conditions.push(`assigned_agent_id = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    
    const countSql = `SELECT COUNT(*)::int AS n FROM leads ${whereClause}`;
    const countRow = await queryOne(countSql, params);
    const total = countRow ? countRow.n : 0;

    const listParams = [...params, Math.min(Number(limit) || 50, 100), Math.max(Number(offset) || 0, 0)];
    const listSql = `
      SELECT * FROM leads
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `;

    const { rows } = await query(listSql, listParams);
    return {
      total,
      leads: rows.map(toLead),
    };
  } catch (err) {
    console.warn('[leads] findLeads fallback to memory:', err.message);
    let filtered = [...memoryLeads];
    if (status && status !== 'all') filtered = filtered.filter(l => l.status === status);
    if (propertyId) filtered = filtered.filter(l => l.propertyId === propertyId);
    if (assignedAgentId) filtered = filtered.filter(l => l.assignedAgentId === assignedAgentId);
    return {
      total: filtered.length,
      leads: filtered.slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || 50)),
    };
  }
}

async function updateLeadStatus(id, { status, notes, assignedAgentId }, agentScopeId = null) {
  const now = Date.now();
  try {
    const updates = ['updated_at = $2'];
    const params = [id, now];

    if (status) {
      params.push(status);
      updates.push(`status = $${params.length}`);
    }
    if (notes !== undefined) {
      params.push(notes);
      updates.push(`notes = $${params.length}`);
    }
    if (assignedAgentId !== undefined) {
      params.push(assignedAgentId);
      updates.push(`assigned_agent_id = $${params.length}`);
    }

    let scopeClause = '';
    if (agentScopeId) {
      params.push(agentScopeId);
      scopeClause = ` AND assigned_agent_id = $${params.length}`;
    }

    const sql = `UPDATE leads SET ${updates.join(', ')} WHERE id = $1${scopeClause} RETURNING *`;
    const row = await queryOne(sql, params);
    return toLead(row);
  } catch (err) {
    console.warn('[leads] updateLeadStatus fallback:', err.message);
    const lead = memoryLeads.find(l => l.id === id && (!agentScopeId || l.assignedAgentId === agentScopeId));
    if (lead) {
      if (status) lead.status = status;
      if (notes !== undefined) lead.notes = notes;
      if (assignedAgentId !== undefined) lead.assignedAgentId = assignedAgentId;
      lead.updatedAt = now;
      return lead;
    }
    return null;
  }
}

async function getLeadMetrics() {
  try {
    const totalRow = await queryOne('SELECT COUNT(*)::int AS n FROM leads');
    const newRow = await queryOne("SELECT COUNT(*)::int AS n FROM leads WHERE status = 'New'");
    const scheduledRow = await queryOne("SELECT COUNT(*)::int AS n FROM leads WHERE status = 'Visit_Scheduled'");
    const closedRow = await queryOne("SELECT COUNT(*)::int AS n FROM leads WHERE status = 'Closed'");
    return {
      total: totalRow?.n || 0,
      new: newRow?.n || 0,
      scheduled: scheduledRow?.n || 0,
      closed: closedRow?.n || 0,
    };
  } catch (err) {
    return {
      total: memoryLeads.length,
      new: memoryLeads.filter(l => l.status === 'New').length,
      scheduled: memoryLeads.filter(l => l.status === 'Visit_Scheduled').length,
      closed: memoryLeads.filter(l => l.status === 'Closed').length,
    };
  }
}

module.exports = {
  createLead,
  findLeads,
  updateLeadStatus,
  getLeadMetrics,
};
