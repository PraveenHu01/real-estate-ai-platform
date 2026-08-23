const express = require('express');
const router = express.Router();
const { getAgencySettings, updateAgencySettings } = require('../db/agency');
const { authMiddleware } = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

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
    const {
      agencyName,
      tagline,
      logoUrl,
      primaryColor,
      phone,
      whatsapp,
      email,
      address,
      licenseNumber,
      customDomain,
      features,
    } = req.body || {};

    const updated = await updateAgencySettings({
      agencyName,
      tagline,
      logoUrl,
      primaryColor,
      phone,
      whatsapp,
      email,
      address,
      licenseNumber,
      customDomain,
      features,
    });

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
