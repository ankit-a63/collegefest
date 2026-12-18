import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { HomePage } from './pages/HomePage';
import { ActivatePage } from './pages/ActivatePage';
import { StarNightPage } from './pages/StarNightPage';
import { EventsPage } from './pages/EventsPage';
import { FoodCourtPublicPage } from './pages/FoodCourtPublicPage';
import { LoginPage } from './pages/LoginPage';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { VendorPortalPage } from './pages/VendorPortalPage';
import { GatePortalPage } from './pages/GatePortalPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { UserRole } from './types';

function ProtectedRoute({
  allowedRoles,
  children
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="py-24 text-center text-sm text-slate-400">Verifying session...</div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold text-rose-300">403 — Access Restricted</h1>
        <p className="text-sm text-slate-300">
          Your role (<strong>{user.role}</strong>) is not authorized for this module.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

const ADMIN_ROLES: UserRole[] = [
  'super_admin',
  'event_coordinator',
  'finance_manager',
  'registration_manager',
  'cultural_team',
  'technical_team',
  'gate_volunteer'
];

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-[#050814] text-slate-100">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/activate" element={<ActivatePage />} />
              <Route path="/star-night" element={<StarNightPage />} />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/food-court" element={<FoodCourtPublicPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/student"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentPortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/vendor"
                element={
                  <ProtectedRoute allowedRoles={['food_vendor', 'super_admin']}>
                    <VendorPortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/gate"
                element={
                  <ProtectedRoute
                    allowedRoles={['gate_volunteer', 'super_admin', 'event_coordinator', 'registration_manager']}
                  >
                    <GatePortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLES}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
