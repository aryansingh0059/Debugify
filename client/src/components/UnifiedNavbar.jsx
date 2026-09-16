import React, { useState } from 'react';
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from 'framer-motion';

/**
 * UnifiedNavbar — Technical Minimalist Design
 * 72px height, paper background, 1px bottom border
 * JetBrains Mono navigation, Space Grotesk logo
 */
const UnifiedNavbar = ({ onNavigate, currentPage, user, onLogout }) => {
  const [hidden, setHidden] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, 'change', (latest) => {
    const prev = scrollY.getPrevious() || 0;
    setHidden(latest > prev && latest > 100);
  });

  const navItems = [
    { id: '01', label: 'PRODUCT',  page: 'landing' },
    { id: '02', label: 'FEATURES', page: 'features' },
    { id: '03', label: 'DOCS',     page: 'docs' },
    { id: '04', label: 'BLOG',     page: 'blog' },
  ];

  const isActive = (page) =>
    currentPage === page || (page === 'landing' && currentPage === 'landing');

  return (
    <motion.nav
      variants={{ visible: { y: 0 }, hidden: { y: '-100%' } }}
      animate={hidden ? 'hidden' : 'visible'}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="fixed top-0 left-0 right-0 z-[100] bg-paper border-b border-grid/20"
      style={{ height: '72px' }}
    >
      <div className="max-w-7xl mx-auto h-full px-6 flex items-center justify-between">

        {/* ── LEFT: Logo ── */}
        <button
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-3 group flex-shrink-0"
          style={{ textDecoration: 'none' }}
        >
          {/* Forest green square logo */}
          <motion.div
            whileHover={{ rotate: 2, scale: 1.03 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="flex items-center justify-center bg-forest flex-shrink-0"
            style={{ width: 36, height: 36 }}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              {/* </> symbol */}
              <text x="1" y="14" fontFamily="JetBrains Mono, monospace" fontSize="11" fill="white" fontWeight="700">&lt;/&gt;</text>
            </svg>
          </motion.div>
          <span
            className="font-grotesk font-bold text-forest tracking-tight group-hover:text-forest-light transition-colors duration-150"
            style={{ fontSize: 18, letterSpacing: '-0.02em' }}
          >
            DEBUGIFY
          </span>
        </button>

        {/* ── CENTER: Navigation (desktop) ── */}
        <div className="hidden md:flex items-center gap-8">
          {navItems.map(({ id, label, page }) => (
            <button
              key={id}
              onClick={() => onNavigate(page)}
              className={`nav-link font-mono text-2xs tracking-widest transition-colors duration-150 ${
                isActive(page)
                  ? 'text-forest active'
                  : 'text-grid/50 hover:text-forest'
              }`}
            >
              <span className="text-grid/30 mr-1">{id}.</span>{label}
            </button>
          ))}
        </div>

        {/* ── RIGHT: Actions ── */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <div className="relative">
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 px-3 py-1.5 border border-grid/20 font-mono text-2xs tracking-widest text-grid/60 hover:border-forest/40 hover:text-forest transition-all duration-150"
              >
                <div className="w-5 h-5 bg-forest flex items-center justify-center text-paper font-bold" style={{ fontSize: 9 }}>
                  {user.name?.charAt(0).toUpperCase()}
                </div>
                {user.name?.split(' ')[0].toUpperCase()}
                <span className={`text-[8px] transition-transform duration-150 ${profileOpen ? 'rotate-180' : ''}`}>▾</span>
              </button>
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-full mt-1 bg-paper border border-grid/20 w-44 z-50"
                  >
                    {[
                      { label: 'MY ACCOUNT', action: () => onNavigate('profile') },
                      { label: 'SETTINGS',   action: () => onNavigate('settings') },
                      { label: 'REVIEW CODE', action: () => { onNavigate('review'); setProfileOpen(false); } },
                    ].map(({ label, action }) => (
                      <button
                        key={label}
                        onClick={() => { action(); setProfileOpen(false); }}
                        className="w-full text-left px-4 py-2.5 font-mono text-2xs tracking-widest text-grid/50 hover:text-forest hover:bg-forest/5 transition-colors duration-150 border-b border-grid/10 last:border-0"
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      onClick={() => { onLogout(); setProfileOpen(false); }}
                      className="w-full text-left px-4 py-2.5 font-mono text-2xs tracking-widest text-coral hover:bg-coral/5 transition-colors duration-150"
                    >
                      SIGN OUT
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              onClick={() => onNavigate('auth')}
              className="px-4 py-2 border border-grid/25 font-mono text-2xs tracking-widest text-grid/60 hover:border-forest/50 hover:text-forest transition-all duration-150"
            >
              LOG IN
            </button>
          )}

          <button
            onClick={() => onNavigate(user ? 'review' : 'auth')}
            className="px-4 py-2 bg-forest text-paper font-mono text-2xs tracking-widest hover:bg-forest-light transition-colors duration-150 flex items-center gap-1.5"
          >
            START REVIEWING <span>→</span>
          </button>
        </div>

        {/* ── Mobile Hamburger ── */}
        <button
          className="md:hidden flex flex-col gap-1 p-2"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <span className={`block w-5 h-px bg-forest transition-all duration-200 ${mobileOpen ? 'rotate-45 translate-y-1.5' : ''}`} />
          <span className={`block w-5 h-px bg-forest transition-all duration-200 ${mobileOpen ? 'opacity-0' : ''}`} />
          <span className={`block w-5 h-px bg-forest transition-all duration-200 ${mobileOpen ? '-rotate-45 -translate-y-1.5' : ''}`} />
        </button>
      </div>

      {/* ── Mobile Menu ── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="md:hidden bg-paper border-t border-grid/15 overflow-hidden"
          >
            <div className="px-6 py-4 space-y-1">
              {navItems.map(({ id, label, page }) => (
                <button
                  key={id}
                  onClick={() => { onNavigate(page); setMobileOpen(false); }}
                  className="block w-full text-left py-2.5 font-mono text-2xs tracking-widest text-grid/50 hover:text-forest border-b border-grid/10 transition-colors duration-150"
                >
                  <span className="text-grid/25 mr-2">{id}.</span>{label}
                </button>
              ))}
              <div className="pt-3 flex gap-2">
                <button
                  onClick={() => { onNavigate('auth'); setMobileOpen(false); }}
                  className="flex-1 py-2 border border-grid/20 font-mono text-2xs tracking-widest text-grid/60 hover:border-forest/50 text-center"
                >
                  LOG IN
                </button>
                <button
                  onClick={() => { onNavigate(user ? 'review' : 'auth'); setMobileOpen(false); }}
                  className="flex-1 py-2 bg-forest text-paper font-mono text-2xs tracking-widest text-center hover:bg-forest-light transition-colors duration-150"
                >
                  START →
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  );
};

export default UnifiedNavbar;
