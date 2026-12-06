import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import PwaInstallPrompt from './components/ui/PwaInstallPrompt';

// Route-level Code Splitting: each page loads on demand for 5x-10x faster PWA & Web startup
const Login = lazy(() => import('./pages/Login'));
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));
const EmployeeLayout = lazy(() => import('./layouts/EmployeeLayout'));

// Admin Pages
const Users = lazy(() => import('./pages/admin/Users'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const Attendance = lazy(() => import('./pages/admin/Attendance'));
const Tasks = lazy(() => import('./pages/admin/Tasks'));
const Products = lazy(() => import('./pages/admin/Products'));
const Companies = lazy(() => import('./pages/admin/Companies'));
const WorkDetails = lazy(() => import('./pages/admin/WorkDetails'));
const AdminTaskDetails = lazy(() => import('./pages/admin/TaskDetails'));
const AdminInventory = lazy(() => import('./pages/admin/Inventory'));
const AdminTracking = lazy(() => import('./pages/admin/Tracking'));
const AdminLiveTracking = lazy(() => import('./pages/admin/LiveTracking'));
const AdminResources = lazy(() => import('./pages/admin/AdminResources'));
const Payroll = lazy(() => import('./pages/admin/Payroll'));
const PasswordManager = lazy(() => import('./pages/admin/PasswordManager'));

// Employee Pages
const EmployeeDashboard = lazy(() => import('./pages/employee/Dashboard'));
const EmployeeAttendance = lazy(() => import('./pages/employee/Attendance'));
const EmployeeTasks = lazy(() => import('./pages/employee/Tasks'));
const TaskDetails = lazy(() => import('./pages/employee/TaskDetails'));
const EmployeeWorkLog = lazy(() => import('./pages/employee/WorkLog'));
const EmployeePasswordManager = lazy(() => import('./pages/employee/PasswordManager'));
const EmployeeResources = lazy(() => import('./pages/employee/Resources'));
const MySalary = lazy(() => import('./pages/employee/MySalary'));

// Shared Pages
const Quotations = lazy(() => import('./pages/shared/Quotations'));
const Reminders = lazy(() => import('./pages/shared/Reminders'));

const PageLoader = () => (
  <div className="min-h-[60dvh] flex flex-col items-center justify-center gap-3 text-slate-300">
    <div className="w-9 h-9 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 animate-spin" />
    <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Loading...</span>
  </div>
);

const ProtectedRoute = ({ children, allowedRole }) => {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) return <PageLoader />;

  if (!isAuthenticated) return <Navigate to="/login" />;

  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/employee'} />;
  }

  return children;
};

const AppRoutes = () => {
  const { isAuthenticated, user } = useAuth();

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={
          isAuthenticated ? <Navigate to={user.role === 'admin' ? '/admin' : '/employee'} /> : <Login />
        } />

        <Route path="/" element={<Navigate to="/login" />} />

        {/* Admin Routes */}
        <Route path="/admin/*" element={
          <ProtectedRoute allowedRole="admin">
            <AdminLayout />
          </ProtectedRoute>
        }>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<Users />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="tasks/:id" element={<AdminTaskDetails />} />
          <Route path="resources" element={<AdminResources />} />
          <Route path="products" element={<Products />} />
          <Route path="companies" element={<Companies />} />
          <Route path="work-details" element={<WorkDetails />} />
          <Route path="inventory" element={<AdminInventory />} />
          <Route path="tracking" element={<AdminTracking />} />
          <Route path="live-tracking" element={<AdminLiveTracking />} />
          <Route path="payroll" element={<Payroll />} />
          <Route path="password-manager" element={<PasswordManager />} />
          <Route path="quotations" element={<Quotations />} />
          <Route path="reminders" element={<Reminders />} />
        </Route>

        {/* Employee Routes */}
        <Route path="/employee/*" element={
          <ProtectedRoute allowedRole="employee">
            <EmployeeLayout />
          </ProtectedRoute>
        }>
          <Route index element={<EmployeeDashboard />} />
          <Route path="attendance" element={<EmployeeAttendance />} />
          <Route path="tasks" element={<EmployeeTasks />} />
          <Route path="tasks/:id" element={<TaskDetails />} />
          <Route path="work-log" element={<EmployeeWorkLog />} />
          <Route path="quotations" element={<Quotations />} />
          <Route path="reminders" element={<Reminders />} />
          <Route path="password-manager" element={<EmployeePasswordManager />} />
          <Route path="resources" element={
            user?.permissions?.canAccessResources ? <EmployeeResources /> : <Navigate to="/employee" replace />
          } />
          <Route path="salary" element={<MySalary />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-white bg-slate-900 min-h-screen">
          <h1 className="text-2xl font-bold text-red-500 mb-4">Something went wrong.</h1>
          <pre className="bg-black/30 p-4 rounded text-sm overflow-auto">
            {this.state.error && this.state.error.toString()}
          </pre>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <ErrorBoundary>
          <AppRoutes />
          <PwaInstallPrompt />
        </ErrorBoundary>
      </AuthProvider>
    </Router>
  );
}

export default App;
