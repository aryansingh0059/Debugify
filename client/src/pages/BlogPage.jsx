import React from 'react';
import { motion } from 'framer-motion';

const categoryColors = {
  Engineering:  { bg: 'rgba(26,60,43,0.08)',  text: '#1A3C2B', border: 'rgba(26,60,43,0.2)' },
  Trends:       { bg: 'rgba(244,211,94,0.12)', text: '#8B6F00', border: 'rgba(244,211,94,0.4)' },
  Security:     { bg: 'rgba(255,140,105,0.1)', text: '#C04A20', border: 'rgba(255,140,105,0.35)' },
  AI:           { bg: 'rgba(26,60,43,0.08)',  text: '#1A3C2B', border: 'rgba(26,60,43,0.2)' },
  Updates:      { bg: 'rgba(158,255,191,0.15)',text: '#0D6E30', border: 'rgba(158,255,191,0.4)' },
  Productivity: { bg: 'rgba(244,211,94,0.12)', text: '#8B6F00', border: 'rgba(244,211,94,0.4)' },
};

const BlogPost = ({ title, category, date, readTime, excerpt, index }) => {
  const cat = categoryColors[category] || categoryColors.Engineering;

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.08, duration: 0.4, ease: 'easeOut' }}
      className="bg-paper border border-grid/20 p-8 hover:border-forest/35 transition-all duration-200 group cursor-pointer flex flex-col relative overflow-hidden"
    >
      {/* Top accent line */}
      <div className="absolute top-0 left-0 right-0 h-px bg-grid/10 group-hover:bg-forest/30 transition-colors duration-200" />

      {/* Category + meta */}
      <div className="flex items-center gap-3 mb-5">
        <span
          className="px-2.5 py-1 font-mono text-[10px] tracking-widest border"
          style={{ background: cat.bg, color: cat.text, borderColor: cat.border }}
        >
          {category.toUpperCase()}
        </span>
        <span className="font-mono text-[10px] tracking-widest" style={{ color: '#3A3A38', opacity: 0.5 }}>
          {date} · {readTime}
        </span>
      </div>

      {/* Title */}
      <h2
        className="font-grotesk font-bold text-xl mb-4 leading-tight group-hover:text-forest transition-colors duration-200 flex-1"
        style={{ color: '#1A3C2B', letterSpacing: '-0.02em' }}
      >
        {title}
      </h2>

      {/* Excerpt */}
      <p
        className="font-sans text-sm leading-relaxed mb-6"
        style={{ color: '#3A3A38', opacity: 0.85 }}
      >
        {excerpt}
      </p>

      {/* Read link */}
      <div className="flex items-center gap-2 pt-4 border-t border-grid/12">
        <span className="font-mono text-xs tracking-widest font-bold" style={{ color: '#1A3C2B' }}>
          READ FULL ARTICLE
        </span>
        <span
          className="font-mono text-xs text-forest group-hover:translate-x-1 transition-transform duration-150"
        >
          →
        </span>
      </div>
    </motion.article>
  );
};

const BlogPage = () => {
  const posts = [
    {
      title: 'Complexity Metrics: How AI Analyzes Big O Efficiency',
      category: 'Engineering',
      date: 'APR 15, 2026',
      readTime: '8 MIN READ',
      excerpt:
        'Go under the hood of our complexity analysis engine. Learn how we use LLMs to predict algorithmic behavior across 40+ languages.',
    },
    {
      title: 'Why Strict Bug Reporting Outperforms Standard Linting',
      category: 'Trends',
      date: 'APR 12, 2026',
      readTime: '5 MIN READ',
      excerpt:
        'Drowning in naming convention flags? Discover why focusing solely on functional integrity leads to 10x faster shipping cycles.',
    },
    {
      title: 'Detecting SQL Injection with AI Pattern Matching',
      category: 'Security',
      date: 'APR 08, 2026',
      readTime: '12 MIN READ',
      excerpt:
        "Security vulnerabilities are getting smarter. Learn how Debugify's security audit keeps you 10 steps ahead of potential threats.",
    },
    {
      title: 'The Future of Autonomous Code Reviews',
      category: 'AI',
      date: 'APR 03, 2026',
      readTime: '6 MIN READ',
      excerpt:
        'Will AI eventually replace manual peer reviews? We explore the symbiotic relationship between humans and machine-led analysis.',
    },
    {
      title: 'Announcing Language Mismatch Detection',
      category: 'Updates',
      date: 'MAR 28, 2026',
      readTime: '3 MIN READ',
      excerpt:
        'Never waste a scan on the wrong environment again. Our new cross-language detection engine is now live in the latest version.',
    },
    {
      title: 'Optimizing Your Engineering Workflow',
      category: 'Productivity',
      date: 'MAR 22, 2026',
      readTime: '7 MIN READ',
      excerpt:
        'Tips and tricks for the Debugify ecosystem to help your team ship production-ready code with confidence and speed.',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-14"
      >
        <div className="flex items-center gap-3 mb-5">
          <span className="font-mono text-2xs tracking-widest text-forest">INSIGHTS</span>
          <div className="flex-1 h-px bg-grid/15 max-w-xs" />
        </div>

        <h1
          className="font-grotesk font-bold mb-5"
          style={{ color: '#1A3C2B', fontSize: 'clamp(36px, 5vw, 60px)', letterSpacing: '-0.04em', lineHeight: 0.95 }}
        >
          Developer Blog.
        </h1>
        <p
          className="font-sans text-lg leading-relaxed max-w-2xl"
          style={{ color: '#3A3A38', opacity: 0.75 }}
        >
          Deep dives into code quality, AI engineering, and technical best practices from the
          Debugify team.
        </p>
      </motion.div>

      {/* Category filter pills */}
      <div className="flex flex-wrap gap-2 mb-10">
        {['ALL', 'ENGINEERING', 'SECURITY', 'AI', 'TRENDS', 'UPDATES', 'PRODUCTIVITY'].map((cat) => (
          <button
            key={cat}
            className="px-3 py-1.5 border border-grid/20 font-mono text-[10px] tracking-widest hover:bg-forest hover:text-paper hover:border-forest transition-all duration-150"
            style={{ color: '#1A3C2B' }}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Post grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
        {posts.map((p, i) => (
          <BlogPost key={i} {...p} index={i} />
        ))}
      </div>

      {/* Newsletter strip */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4 }}
        className="border border-grid/20 p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
        style={{ background: '#FFFFFF' }}
      >
        <div>
          <div className="font-mono text-2xs tracking-widest text-forest mb-1">STAY UPDATED</div>
          <h3 className="font-grotesk font-bold text-xl" style={{ color: '#1A3C2B', letterSpacing: '-0.02em' }}>
            Get weekly developer insights.
          </h3>
          <p className="font-sans text-sm mt-1" style={{ color: '#3A3A38', opacity: 0.7 }}>
            No spam. Only technical deep-dives worth your time.
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0 w-full sm:w-auto">
          <input
            type="email"
            placeholder="you@company.com"
            className="flex-1 sm:w-52 border border-grid/20 px-4 py-2.5 font-sans text-sm outline-none focus:border-forest/50 transition-colors duration-150"
            style={{ color: '#3A3A38', borderRadius: 0 }}
          />
          <button className="px-5 py-2.5 bg-forest text-paper font-mono text-xs tracking-widest hover:bg-forest-light transition-colors duration-150 whitespace-nowrap">
            SUBSCRIBE →
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default BlogPage;
