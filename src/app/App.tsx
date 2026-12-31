import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthModeProvider } from './AuthModeProvider';
import { ThemeProvider } from './ThemeProvider';
import { AppLayout } from '@/components/layout/AppLayout';
import { LandingPage } from '@/features/landing/LandingPage';
import { StudentDashboardPage } from '@/features/dashboard/StudentDashboardPage';
import { BrowsePage } from '@/features/browse/BrowsePage';
import { ReportItemPage } from '@/features/report/ReportItemPage';
import { ItemDetailPage } from '@/features/item-detail/ItemDetailPage';
import { ClaimsPage } from '@/features/claims/ClaimsPage';
import { ActivityPage } from '@/features/activity/ActivityPage';
import { StaffDashboardPage } from '@/features/staff/StaffDashboardPage';
import { AuthPage } from '@/features/auth/AuthPage';

export function App() {
  return (
    <ThemeProvider>
      <AuthModeProvider>
        <BrowserRouter>
          <AppLayout>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/dashboard" element={<StudentDashboardPage />} />
              <Route path="/browse" element={<BrowsePage />} />
              <Route path="/report" element={<ReportItemPage />} />
              <Route path="/items/:itemId" element={<ItemDetailPage />} />
              <Route path="/claims" element={<ClaimsPage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/staff" element={<StaffDashboardPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
        </BrowserRouter>
      </AuthModeProvider>
    </ThemeProvider>
  );
}

export default App;
