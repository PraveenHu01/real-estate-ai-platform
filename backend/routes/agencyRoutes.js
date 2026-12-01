const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { getAgencySettings, updateAgencySettings } = require('../db/agency');
const { authMiddleware } = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const agencyUpdateSchema = z.object({
  agencyName: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(240).optional(),
  logoUrl: z.string().trim().max(500).refine(
    (u) => u === '' || /^https:\/\/[^\s]+$/i.test(u),
    'logoUrl must be empty or an https:// URL'
  ).optional(),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'primaryColor must be a 6-digit hex color').optional(),
  phone: z.string().trim().max(40).optional(),
  whatsapp: z.string().trim().max(40).optional(),
  email: z.string().trim().email('Invalid agency email').or(z.literal('')).optional(),
  address: z.string().trim().max(300).optional(),
  licenseNumber: z.string().trim().max(100).optional(),
  customDomain: z.string().trim().max(200).optional(),
  features: z.record(z.string().max(40), z.boolean()).optional(),
});

// Public route: Get agency branding configuration
router.get('/branding', async (req, res) => {
  try {
    const settings = await getAgencySettings();
    res.json({
      success: true,
      agency: settings,
    });
  } catch (err) {
    console.error('[agencyRoutes:GET]', err);
    res.status(500).json({ message: 'Failed to load agency branding' });
  }
});

// Protected route (Admin only): Update agency branding configuration
router.put('/branding', authMiddleware, roleMiddleware(['Admin']), async (req, res) => {
  try {
    const parsed = agencyUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message || 'Invalid agency settings';
      return res.status(400).json({ message: issue });
    }

    const updated = await updateAgencySettings(parsed.data);

    res.json({
      success: true,
      message: 'Agency branding and settings updated successfully',
      agency: updated,
    });
  } catch (err) {
    console.error('[agencyRoutes:PUT]', err);
    res.status(500).json({ message: 'Failed to update agency branding' });
  }
});

module.exports = router;
