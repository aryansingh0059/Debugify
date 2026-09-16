import React from 'react';
import UnifiedNavbar from './UnifiedNavbar';

/**
 * SharedLayout — Technical Minimalist Wrapper
 * Paper background with mosaic grid overlay, no glassmorphism
 */
const SharedLayout = ({ children, onNavigate, currentPage, user, onLogout }) => {
  const isAuthPage   = currentPage === 'auth';
  const isReviewPage = currentPage === 'review';

  return (
    <div className={`min-h-screen bg-paper mosaic-bg relative ${isAuthPage ? '' : 'pt-[72px]'}`}>

      {/* Navbar — hidden on auth page */}
      {!isAuthPage && (
        <UnifiedNavbar
          onNavigate={onNavigate}
          currentPage={currentPage}
          user={user}
          onLogout={onLogout}
        />
      )}

      {/* Page Content */}
      <main className="relative z-10">
        {children}
      </main>
    </div>
  );
};

export default SharedLayout;
