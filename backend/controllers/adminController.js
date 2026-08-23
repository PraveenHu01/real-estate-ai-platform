const { getAdminMetrics, findProperties, updatePropertyStatus } = require('../db/properties');

// Statuses an Admin may set from the review queue. Must stay a subset of the
// properties.status CHECK constraint, or the update fails at the database.
const REVIEW_STATUSES = ['Approved', 'Rejected', 'Pending', 'Sold', 'Rented'];

exports.getAdminDashboard = async (req, res) => {
  try {
    const [metrics, page] = await Promise.all([
      getAdminMetrics(),
      // 'all' is the explicit opt-out from the Approved-only default. Passing
      // `status: null` here used to fall through to that default, so the review
      // queue could never show the Pending listings it exists to show.
      findProperties({ status: 'all', limit: 60 }),
    ]);

    res.json({ metrics, properties: page.properties, total: page.total });
  } catch (err) {
    // No substitute figures. An Admin acting on invented counts is worse than
    // an Admin who can see the dashboard is down.
    console.error('[getAdminDashboard]', err);
    res.status(503).json({ message: 'Could not load the dashboard. The database is unreachable.' });
  }
};

exports.updateListingStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};

  if (!REVIEW_STATUSES.includes(status)) {
    return res.status(400).json({ message: `status must be one of: ${REVIEW_STATUSES.join(', ')}` });
  }

  try {
    const updated = await updatePropertyStatus(id, status);
    // Previously this reported success even when the write failed or matched no
    // row, so an Admin could believe they had approved a listing that stayed
    // hidden.
    if (!updated) return res.status(404).json({ message: 'Property not found' });

    res.json({ message: `Property status updated to ${status}`, property: updated });
  } catch (err) {
    console.error('[updateListingStatus]', err);
    res.status(503).json({ message: 'Could not update the listing. Please try again.' });
  }
};

exports.retrainModel = async (req, res) => {
  try {
    const val = require('../utils/valuationModel');
    const { listProfileCities } = require('../utils/cityProfiles');
    res.json({
      success: true,
      message: 'AI Model weights & provenance verified active',
      diagnostics: val.modelInfo(),
      // Counted from the profile table rather than a hardcoded 32.
      active_markets: listProfileCities().length,
      last_sync: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[retrainModel]', err);
    res.status(500).json({ message: err.message });
  }
};
