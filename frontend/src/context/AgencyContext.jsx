import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const DEFAULT_AGENCY = {
  agencyName: 'Apex Realty Advisory',
  tagline: 'AI-Powered Premier Property & Investment Consulting',
  logoUrl: '',
  primaryColor: '#d4af37',
  phone: '+91 98765 43210',
  whatsapp: '919876543210',
  email: 'contact@apexrealty.com',
  address: 'Floor 4, Cyber City Skyline, Sector 29, Gurugram, India',
  licenseNumber: 'RERA-HR-2024-8849',
  customDomain: '',
  features: {
    whatsapp_inquiry: true,
    brochure_download: true,
    ai_valuation: true,
    agent_routing: true,
    site_visit_booking: true,
  },
};

const AgencyContext = createContext({
  agency: DEFAULT_AGENCY,
  loading: true,
  updateAgency: async () => {},
  refreshAgency: async () => {},
});

export const useAgency = () => useContext(AgencyContext);

export const AgencyProvider = ({ children }) => {
  const [agency, setAgency] = useState(DEFAULT_AGENCY);
  const [loading, setLoading] = useState(true);

  const fetchAgencyBranding = async () => {
    try {
      const res = await api.get('/agency/branding');
      if (res.data?.agency) {
        setAgency(res.data.agency);
      }
    } catch (err) {
      console.warn('[AgencyProvider] Using default agency config:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAgencyBranding();
  }, []);

  const updateAgency = async (newSettings) => {
    const res = await api.put('/agency/branding', newSettings);
    if (res.data?.agency) {
      setAgency(res.data.agency);
      return res.data.agency;
    }
    return null;
  };

  return (
    <AgencyContext.Provider
      value={{
        agency,
        loading,
        updateAgency,
        refreshAgency: fetchAgencyBranding,
      }}
    >
      {children}
    </AgencyContext.Provider>
  );
};
