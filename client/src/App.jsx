import React, { useState, lazy, Suspense } from 'react';
import SharedLayout from './components/SharedLayout';
import ProfileModal from './components/ProfileModal';
import SettingsModal from './components/SettingsModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AnimatePresence, motion } from 'framer-motion';

// ─── Lazy Loaded Pages ──────────────────────────────────────────────────────
const LandingPage = lazy(() => import('./pages/LandingPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ReviewPage = lazy(() => import('./pages/ReviewPage'));
const FeaturesPage = lazy(() => import('./pages/FeaturesPage'));
const DocsPage = lazy(() => import('./pages/DocsPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));

/**
 * Premium Loading Fallback for Suspense & Auth Validation.
 */
const LuxuryLoading = () => (
  <div className="fixed inset-0 flex items-center justify-center bg-paper z-[999]">
    <div className="flex flex-col items-center gap-4">
      <div className="w-10 h-10 bg-forest flex items-center justify-center">
        <motion.span
          animate={{ opacity: [1, 0.3, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          className="font-mono text-paper text-sm font-bold"
        >
          &lt;/&gt;
        </motion.span>
      </div>
      <span className="font-mono text-2xs tracking-widest text-grid/35">AUTHENTICATING...</span>
    </div>
  </div>
);

/**
 * Inner Application Component.
 * Consumes AuthContext to handle route navigation, authentication persistence, and protected routes.
 */
const AppContent = () => {
  const { user, isAuthenticated, loading, login, logout, updateUser } = useAuth();

  const [page, setPage] = useState(() => {
    const hash = window.location.hash.replace('#', '');
    return ['landing', 'auth', 'review', 'features', 'docs', 'blog'].includes(hash) ? hash : 'landing';
  });

  const [activeModal, setActiveModal] = useState(null);
  const [code, setCode] = useState('// Paste your code here...\n\nfunction example() {\n  return "Happy coding!";\n}');
  const [language, setLanguage] = useState('javascript');

  const navigateTo = (destination) => {
    if (destination === 'profile' || destination === 'settings') {
      setActiveModal(destination);
    } else {
      setPage(destination);
      window.location.hash = destination;
      window.scrollTo(0, 0);
    }
  };

  const handleAuthSuccess = (token, userData) => {
    login(token, userData);
    navigateTo('landing');
  };

  const handleLogout = () => {
    logout();
    navigateTo('auth');
  };

  // While validating token on initial mount or page refresh, show loading screen
  if (loading) {
    return <LuxuryLoading />;
  }

  const renderPage = () => {
    switch (page) {
      case 'landing':
        return (
          <LandingPage
            onGetStarted={() => navigateTo(isAuthenticated ? 'review' : 'auth')}
            onLogin={() => navigateTo('auth')}
            onHowItWorks={() => navigateTo('docs')}
            onNavigate={navigateTo}
            user={user}
          />
        );
      case 'auth':
        return (
          <AuthPage
            onAuthSuccess={handleAuthSuccess}
            onBackToLanding={() => navigateTo('landing')}
          />
        );
      case 'review':
        // Protected Route Protection
        if (!isAuthenticated) {
          return (
            <AuthPage
              onAuthSuccess={handleAuthSuccess}
              onBackToLanding={() => navigateTo('landing')}
            />
          );
        }
        return (
          <ReviewPage
            code={code}
            setCode={setCode}
            language={language}
            setLanguage={setLanguage}
            onBackToLanding={() => navigateTo('landing')}
          />
        );
      case 'features':
        return <FeaturesPage />;
      case 'docs':
        return <DocsPage />;
      case 'blog':
        return <BlogPage />;
      default:
        return (
          <LandingPage
            onGetStarted={() => navigateTo(isAuthenticated ? 'review' : 'auth')}
            onLogin={() => navigateTo('auth')}
            user={user}
          />
        );
    }
  };

  return (
    <>
      <SharedLayout
        onNavigate={navigateTo}
        currentPage={page}
        user={user}
        onLogout={handleLogout}
      >
        <Suspense fallback={<LuxuryLoading />}>
          {renderPage()}
        </Suspense>
      </SharedLayout>

      {/* Profile & Settings Modals */}
      <AnimatePresence>
        {activeModal === 'profile' && (
          <ProfileModal
            user={user}
            onClose={() => setActiveModal(null)}
            onSave={(updated) => updateUser(updated)}
          />
        )}
        {activeModal === 'settings' && (
          <SettingsModal
            onClose={() => setActiveModal(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
};

/**
 * Main App wrapped in AuthProvider
 */
const App = () => (
  <AuthProvider>
    <AppContent />
  </AuthProvider>
);

export default App;
