import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import { PageLoader } from './components/ui';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import Home from './pages/Home';
import About from './pages/About';
import Membership from './pages/Membership';
import Classes from './pages/Classes';
import Trainers from './pages/Trainers';
import Contact from './pages/Contact';
import Shop from './pages/Shop';
import Gallery from './pages/Gallery';
import Login from './pages/Login';
import Register from './pages/Register';
import NotFound from './pages/NotFound';
import './index.css';

const MemberDashboard = lazy(() => import('./pages/member/Dashboard'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));

function PublicLayout() {
  const { pathname } = useLocation();
  // Block body on purpose: newer Chrome returns a Promise from scrollTo, which React would treat as a cleanup.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col bg-paper text-fg">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded focus:bg-brand focus:px-3 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="flex-1">
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
    <Router>
      <AuthProvider>
        <SettingsProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<About />} />
                <Route path="/membership" element={<Membership />} />
                <Route path="/classes" element={<Classes />} />
                <Route path="/trainers" element={<Trainers />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/gallery" element={<Gallery />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="*" element={<NotFound />} />
              </Route>
              <Route path="/member/*" element={<MemberDashboard />} />
              <Route path="/admin/*" element={<AdminDashboard />} />
            </Routes>
          </Suspense>
          <Toaster
            position="top-right"
            toastOptions={{
              style: { background: '#ffffff', color: '#111111', border: '1px solid #e4e4e0' },
              success: { iconTheme: { primary: '#eba51e', secondary: '#111111' } },
            }}
          />
        </SettingsProvider>
      </AuthProvider>
    </Router>
    </ErrorBoundary>
  );
}

export default App;
