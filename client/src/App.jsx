import { Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import ProtectedRoute, { PublicOnlyRoute } from './components/ProtectedRoute.jsx';
import { RequireRole } from './components/RoleGuard.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import AuthCallbackPage from './pages/AuthCallbackPage.jsx';
import { PrivacyPage, TermsPage } from './pages/LegalPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ClassesPage from './pages/ClassesPage.jsx';
import ClassDetailPage from './pages/ClassDetailPage.jsx';
import MySessionsPage from './pages/MySessionsPage.jsx';
import BookingsPage from './pages/BookingsPage.jsx';
import RoomsPage from './pages/RoomsPage.jsx';
import MembersPage from './pages/MembersPage.jsx';
import AlertsPage from './pages/AlertsPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />

      <Route
        path="/register"
        element={
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        }
      />

      {/* Always processed, even if an older session is still active: the
          incoming token must replace it, not be skipped by PublicOnlyRoute. */}
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route
          path="/classes"
          element={
            <RequireRole roles={['STAFF']}>
              <ClassesPage />
            </RequireRole>
          }
        />
        <Route
          path="/my-sessions"
          element={
            <RequireRole roles={['INSTRUCTOR']}>
              <MySessionsPage />
            </RequireRole>
          }
        />
        <Route
          path="/classes/:id"
          element={
            <RequireRole roles={['STAFF']}>
              <ClassDetailPage />
            </RequireRole>
          }
        />
        <Route
          path="/alerts"
          element={
            <RequireRole roles={['STAFF']}>
              <AlertsPage />
            </RequireRole>
          }
        />
        <Route
          path="/rooms"
          element={
            <RequireRole roles={['STAFF']}>
              <RoomsPage />
            </RequireRole>
          }
        />
        <Route
          path="/members"
          element={
            <RequireRole roles={['STAFF']}>
              <MembersPage />
            </RequireRole>
          }
        />
        <Route
          path="/team"
          element={
            <RequireRole roles={['STAFF']}>
              <UsersPage />
            </RequireRole>
          }
        />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
