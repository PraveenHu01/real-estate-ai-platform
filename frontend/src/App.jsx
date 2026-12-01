import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { WishlistProvider } from './context/WishlistContext';
import { ThemeProvider } from './context/ThemeContext';
import { AgencyProvider } from './context/AgencyContext';

import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AIChatbotWidget from './components/AIChatbotWidget';
import FloatingPostPropertyButton from './components/FloatingPostPropertyButton';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import PropertiesPage from './pages/PropertiesPage';
import NotFoundPage from './pages/NotFoundPage';

const PropertyDetailsPage = lazy(() => import('./pages/PropertyDetailsPage'));
const AddPropertyPage = lazy(() => import('./pages/AddPropertyPage'));
const AIRecommendationsPage = lazy(() => import('./pages/AIRecommendationsPage'));
const PricePredictorPage = lazy(() => import('./pages/PricePredictorPage'));
const InvestmentAnalysisPage = lazy(() => import('./pages/InvestmentAnalysisPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const LoanCalculatorPage = lazy(() => import('./pages/LoanCalculatorPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const MfaSetupPage = lazy(() => import('./pages/MfaSetupPage'));
const MyListingsPage = lazy(() => import('./pages/MyListingsPage'));

function PageLoader() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-24 text-center text-sm text-slate-400">
      Loading page...
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AgencyProvider>
        <AuthProvider>
          <WishlistProvider>
            <Router>
              <div className="min-h-screen flex flex-col transition-colors duration-200 overflow-x-hidden">
                <Navbar />

              <main className="flex-1">
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/properties" element={<PropertiesPage />} />
                  <Route path="/property/:id" element={<PropertyDetailsPage />} />
                  {/* Accessible to any authenticated user (Owner, Buyer, Seller, Agent, Admin) */}
                  <Route path="/add-property" element={<ProtectedRoute><AddPropertyPage /></ProtectedRoute>} />
                  {/* The other half of the listing flow: without this a seller
                      could submit a property and never see it again. */}
                  <Route path="/my-listings" element={<ProtectedRoute><MyListingsPage /></ProtectedRoute>} />
                  <Route path="/ai-recommendations" element={<AIRecommendationsPage />} />
                  <Route path="/price-predictor" element={<PricePredictorPage />} />
                  <Route path="/investment-analysis" element={<InvestmentAnalysisPage />} />
                  <Route path="/compare" element={<ComparePage />} />
                  <Route path="/wishlist" element={<WishlistPage />} />
                  <Route path="/emi-calculator" element={<LoanCalculatorPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />

                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/verify-email" element={<VerifyEmailPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  <Route path="/mfa-setup" element={<ProtectedRoute><MfaSetupPage /></ProtectedRoute>} />

                  <Route path="/admin" element={<ProtectedRoute requiredRole="Admin"><AdminDashboard /></ProtectedRoute>} />

                  {/* Catch-all, must stay last. Without it an unknown URL
                      rendered an empty <main> with no message. */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
                </Suspense>
              </main>

              <Footer />

              {/* Floating Bottom Action Buttons - available everywhere */}
              <FloatingPostPropertyButton />
              <AIChatbotWidget />
            </div>
          </Router>
        </WishlistProvider>
      </AuthProvider>
    </AgencyProvider>
    </ThemeProvider>
  );
}

