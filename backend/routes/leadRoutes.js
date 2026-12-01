const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { createLead, findLeads, updateLeadStatus, getLeadMetrics } = require('../db/leads');
const { authMiddleware } = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const leadCreateSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  phone: z.string().trim().min(5, 'Valid phone number is required').max(30),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
  propertyId: z.string().trim().nullish(),
  propertyTitle: z.string().trim().max(200).optional(),
  inquiryType: z.enum(['Site_Visit', 'Price_Quote', 'WhatsApp_Click', 'General_Inquiry', 'Brochure_Request']).default('Site_Visit'),
  preferredDate: z.string().trim().max(50).optional(),
  message: z.string().trim().max(1000).optional(),
  budgetRange: z.string().trim().max(100).optional(),
  assignedAgentId: z.string().trim().nullish(),
});

// Public: Submit a lead / inquiry / site visit booking
router.post('/', async (req, res) => {
  try {
    const parsed = leadCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message || 'Invalid lead submission';
      return res.status(400).json({ message: issue });
    }

    const lead = await createLead(parsed.data);
    res.status(201).json({
      success: true,
      message: 'Inquiry received. Our agent will contact you shortly.',
      lead,
    });
  } catch (err) {
    console.error('[leadRoutes:POST]', err);
    res.status(500).json({ message: 'Failed to record inquiry. Please try again.' });
  }
});

// Protected (Admin & Agent): List leads
router.get('/', authMiddleware, roleMiddleware(['Admin', 'Agent']), async (req, res) => {
  try {
    const { status, propertyId, assignedAgentId, limit, offset } = req.query;
    // If agent, default to their assigned leads or all if admin
    const agentFilter = req.user.role === 'Agent' ? req.user.id : assignedAgentId;

    const [page, metrics] = await Promise.all([
      findLeads({
        status,
        propertyId,
        assignedAgentId: agentFilter,
        limit,
        offset,
      }),
      getLeadMetrics(),
    ]);

    res.json({
      success: true,
      total: page.total,
      leads: page.leads,
      metrics,
    });
  } catch (err) {
    console.error('[leadRoutes:GET]', err);
    res.status(500).json({ message: 'Failed to retrieve leads.' });
  }
});

const leadUpdateSchema = z.object({
  status: z.enum(['New', 'Contacted', 'Visit_Scheduled', 'Negotiating', 'Closed', 'Lost']).optional(),
  notes: z.string().trim().max(2000).optional(),
  assignedAgentId: z.string().trim().max(100).nullish(),
}).refine(
  (d) => d.status !== undefined || d.notes !== undefined || d.assignedAgentId !== undefined,
  'At least one field (status, notes, or assignedAgentId) is required'
);

// Protected (Admin & Agent): Update lead status & notes
router.patch('/:id/status', authMiddleware, roleMiddleware(['Admin', 'Agent']), async (req, res) => {
  try {
    const parsed = leadUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message || 'Invalid lead update';
      return res.status(400).json({ message: issue });
    }

    const { id } = req.params;
    const isAgent = req.user.role === 'Agent';
    const patch = isAgent
      ? { status: parsed.data.status, notes: parsed.data.notes }
      : parsed.data;

    const updated = await updateLeadStatus(id, patch, isAgent ? req.user.id : null);
    if (!updated) {
      return res.status(404).json({ message: 'Lead not found' });
    }

    res.json({
      success: true,
      message: 'Lead updated successfully',
      lead: updated,
    });
  } catch (err) {
    console.error('[leadRoutes:PATCH]', err);
    res.status(500).json({ message: 'Failed to update lead status' });
  }
});

module.exports = router;
