import React, { useState, useEffect, useRef } from 'react';
import {
  Phone, Mail, MapPin, Menu, X, ArrowRight, ArrowUpRight, Check, ChevronRight,
  Hammer, Home, Bath, Trees, Plus, Utensils,
  Inbox, Trash2, Calendar, Shield, Award, Mountain,
  Loader2, AlertCircle, Sparkles, Eye
} from 'lucide-react';

// =================================================================
// BRAND TOKENS — pulled from Kory's brand guide
// Color palette: White / Gold / Charcoal + Forest Green (logo)
// Font: Montserrat Bold
// =================================================================
const BRAND = {
  charcoal:   '#0F0F0F',
  ink:        '#171A18',
  forest:     '#1F3D2C',
  forestDark: '#163024',
  gold:       '#C9941F',
  goldBright: '#E0AB35',
  cream:      '#F4EFE7',
  creamWarm:  '#EAE3D6',
  graphite:   '#5C5C5C',
  stone:      '#9A958C',
};

// =================================================================
// Topographic background — proper isolines via marching squares
// Sums Gaussian peaks into a height field, then traces contour lines.
// Lines branch and merge through saddles like a real USGS topo map.
// Computed once at module load, then reused by every TopoBackground.
// =================================================================
const TOPO_PATH_DATA = (() => {
  const W = 1200, H = 900;
  const COLS = 100, ROWS = 75;
  const cellW = W / COLS, cellH = H / ROWS;

  const peaks = [
    { x: 220,  y: 340, h: 100, sx: 260, sy: 220 },
    { x: 720,  y: 220, h: 110, sx: 240, sy: 200 },
    { x: 1050, y: 580, h: 90,  sx: 260, sy: 240 },
    { x: 360,  y: 720, h: 80,  sx: 240, sy: 200 },
    { x: 920,  y: 760, h: 75,  sx: 220, sy: 180 },
    { x: 100,  y: 110, h: 60,  sx: 240, sy: 200 },
    { x: 1180, y: 100, h: 70,  sx: 220, sy: 200 },
    { x: 580,  y: 480, h: 50,  sx: 180, sy: 160 },
  ];

  const heightAt = (x, y) => {
    let h = 0;
    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const dx = (x - p.x) / p.sx;
      const dy = (y - p.y) / p.sy;
      h += p.h * Math.exp(-(dx * dx + dy * dy));
    }
    // Subtle ripples to break up perfect ellipses → ridge feel
    h += 4 * Math.sin(x * 0.018 + y * 0.011);
    h += 3 * Math.sin(x * 0.029 - y * 0.022 + 1.7);
    return h;
  };

  // Sample height field on a grid
  const grid = [];
  let mn = Infinity, mx = -Infinity;
  for (let r = 0; r <= ROWS; r++) {
    const row = [];
    for (let c = 0; c <= COLS; c++) {
      const v = heightAt(c * cellW, r * cellH);
      row.push(v);
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    grid.push(row);
  }

  // Distribute elevation levels evenly across the height range
  const NUM_LEVELS = 16;
  const levels = [];
  for (let i = 1; i <= NUM_LEVELS; i++) {
    levels.push(mn + (mx - mn) * (i / (NUM_LEVELS + 1)));
  }

  const lerp = (v1, v2, level) => (v2 === v1 ? 0.5 : (level - v1) / (v2 - v1));

  // Marching squares: classify each cell's 4 corners against the level,
  // then connect the edge crossings according to the case index.
  let d = '';
  for (let li = 0; li < levels.length; li++) {
    const level = levels[li];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const a = grid[r][c];
        const b = grid[r][c + 1];
        const cv = grid[r + 1][c + 1];
        const dd = grid[r + 1][c];

        let idx = 0;
        if (a >= level)  idx |= 1;
        if (b >= level)  idx |= 2;
        if (cv >= level) idx |= 4;
        if (dd >= level) idx |= 8;
        if (idx === 0 || idx === 15) continue;

        const x = c * cellW, y = r * cellH;
        const tX = x + cellW * lerp(a, b, level),  tY = y;
        const rX = x + cellW,                       rY = y + cellH * lerp(b, cv, level);
        const bX = x + cellW * lerp(dd, cv, level), bY = y + cellH;
        const lX = x,                               lY = y + cellH * lerp(a, dd, level);

        const seg = (x1, y1, x2, y2) =>
          `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`;

        switch (idx) {
          case 1:  d += seg(lX, lY, tX, tY); break;
          case 2:  d += seg(tX, tY, rX, rY); break;
          case 3:  d += seg(lX, lY, rX, rY); break;
          case 4:  d += seg(rX, rY, bX, bY); break;
          case 5:  d += seg(lX, lY, tX, tY) + seg(rX, rY, bX, bY); break;
          case 6:  d += seg(tX, tY, bX, bY); break;
          case 7:  d += seg(lX, lY, bX, bY); break;
          case 8:  d += seg(lX, lY, bX, bY); break;
          case 9:  d += seg(tX, tY, bX, bY); break;
          case 10: d += seg(tX, tY, rX, rY) + seg(lX, lY, bX, bY); break;
          case 11: d += seg(rX, rY, bX, bY); break;
          case 12: d += seg(lX, lY, rX, rY); break;
          case 13: d += seg(tX, tY, rX, rY); break;
          case 14: d += seg(lX, lY, tX, tY); break;
        }
      }
    }
  }
  return d;
})();

const TopoBackground = ({ opacity = 0.4, stroke = '#0F0F0F', className = '' }) => (
  <svg
    className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
    style={{ opacity }}
    viewBox="0 0 1200 900"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <path d={TOPO_PATH_DATA} fill="none" stroke={stroke} strokeWidth="1" vectorEffect="non-scaling-stroke" />
  </svg>
);

// =================================================================
// Trupeak Mark — pentagon container with mountain peaks
// THE primary brand mark, matching what's on Kory's truck doors.
// =================================================================
const TrupeakMark = ({ className = '', variant = 'default' }) => {
  let stroke, bg, peak;
  switch (variant) {
    case 'mono-light':
      stroke = BRAND.cream; bg = 'transparent'; peak = BRAND.cream; break;
    case 'on-dark':
      stroke = BRAND.gold; bg = 'transparent'; peak = BRAND.cream; break;
    case 'on-forest':
      stroke = BRAND.gold; bg = 'transparent'; peak = BRAND.cream; break;
    default:
      stroke = BRAND.gold; bg = BRAND.forest; peak = BRAND.cream;
  }
  return (
    <svg viewBox="0 0 200 220" className={className} aria-hidden="true">
      {/* Pentagon / arched-house container */}
      <path
        d="M 28 78 L 100 22 L 172 78 L 172 196 L 28 196 Z"
        fill={bg}
        stroke={stroke}
        strokeWidth="6"
        strokeLinejoin="miter"
      />
      {/* Mountain peaks inside — solid fill, two peaks with notch */}
      <path
        d="M 42 174 L 88 82 L 112 120 L 134 96 L 162 174 Z"
        fill={peak}
      />
    </svg>
  );
};

// =================================================================
// Circle Badge — secondary mark, mountain peaks inside a ring
// Matches the apparel hoodie patch from the brand assets.
// =================================================================
const TrupeakCircleBadge = ({ className = '', variant = 'default' }) => {
  const innerBg = variant === 'on-dark' ? BRAND.charcoal : BRAND.forest;
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <defs>
        <path id="topArc" d="M 32 100 A 68 68 0 0 1 168 100" />
        <path id="bottomArc" d="M 36 100 A 64 64 0 0 0 164 100" />
      </defs>
      {/* Outer gold ring */}
      <circle cx="100" cy="100" r="94" fill="none" stroke={BRAND.gold} strokeWidth="3" />
      {/* Inner filled disc with thin gold border */}
      <circle cx="100" cy="100" r="84" fill={innerBg} stroke={BRAND.gold} strokeWidth="1.5" />
      {/* "TRUPEAK" curved on top */}
      <text
        fill={BRAND.cream}
        fontSize="16"
        fontWeight="800"
        letterSpacing="3.5"
        textAnchor="middle"
        style={{ fontFamily: 'Montserrat, sans-serif' }}
      >
        <textPath href="#topArc" startOffset="50%">TRUPEAK</textPath>
      </text>
      {/* "CONSTRUCTION" curved on bottom */}
      <text
        fill={BRAND.gold}
        fontSize="10"
        fontWeight="700"
        letterSpacing="2.8"
        textAnchor="middle"
        style={{ fontFamily: 'Montserrat, sans-serif' }}
      >
        <textPath href="#bottomArc" startOffset="50%">CONSTRUCTION</textPath>
      </text>
      {/* Decorative gold dots flanking */}
      <circle cx="32" cy="100" r="2.5" fill={BRAND.gold} />
      <circle cx="168" cy="100" r="2.5" fill={BRAND.gold} />
      {/* Mountain peaks centered — same geometry as the primary mark */}
      <g transform="translate(35, 30) scale(0.65)">
        <path
          d="M 42 174 L 88 82 L 112 120 L 134 96 L 162 174 Z"
          fill={BRAND.cream}
        />
      </g>
    </svg>
  );
};

// =================================================================
// Primary Lockup — Pentagon mountain mark + TRUPEAK CONSTRUCTION wordmark
// Matches Kory's truck-door branding exactly.
// =================================================================
const TrupeakLockup = ({ light = false, size = 'md' }) => {
  const sizes = {
    sm: { mark: 'w-7 h-8', title: 'text-base', sub: 'text-[8px]' },
    md: { mark: 'w-10 h-11', title: 'text-xl', sub: 'text-[10px]' },
    lg: { mark: 'w-16 h-18', title: 'text-3xl lg:text-4xl', sub: 'text-xs' },
  }[size];
  const variant = light ? 'on-dark' : 'default';
  return (
    <div className="flex items-center gap-3">
      <TrupeakMark className={sizes.mark} variant={variant} />
      <div className="flex flex-col leading-none">
        <span
          className={`font-extrabold tracking-tight ${sizes.title}`}
          style={{ color: light ? BRAND.cream : BRAND.charcoal }}
        >
          TRUPEAK
        </span>
        <span
          className={`tracking-[0.28em] uppercase font-bold ${sizes.sub} mt-1`}
          style={{ color: BRAND.gold }}
        >
          Construction
        </span>
      </div>
    </div>
  );
};

// =================================================================
// Main app
// =================================================================
export default function TrupeakSite() {
  const [view, setView] = useState('site');
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,600&display=swap';
    document.head.appendChild(link);

    const style = document.createElement('style');
    style.innerHTML = `
      .trupeak-root, .trupeak-root h1, .trupeak-root h2, .trupeak-root h3, .trupeak-root button, .trupeak-root input, .trupeak-root select, .trupeak-root textarea {
        font-family: 'Montserrat', system-ui, -apple-system, sans-serif;
      }
      .trupeak-root { font-feature-settings: 'kern', 'liga'; -webkit-font-smoothing: antialiased; }
      .grain::before {
        content: '';
        position: absolute; inset: 0;
        background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.4 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>");
        opacity: 0.45; mix-blend-mode: multiply; pointer-events: none;
      }
      .reveal { animation: reveal 0.9s cubic-bezier(0.16, 1, 0.3, 1) both; }
      @keyframes reveal {
        from { opacity: 0; transform: translateY(18px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      .reveal-1 { animation-delay: 0.05s; }
      .reveal-2 { animation-delay: 0.18s; }
      .reveal-3 { animation-delay: 0.32s; }
      .reveal-4 { animation-delay: 0.45s; }
      .gold-link {
        position: relative;
        background-image: linear-gradient(currentColor, currentColor);
        background-size: 0% 1px;
        background-repeat: no-repeat;
        background-position: 0 100%;
        transition: background-size 0.3s ease;
      }
      .gold-link:hover { background-size: 100% 1px; }
    `;
    document.head.appendChild(style);

    const checkHash = () => {
      if (typeof window !== 'undefined') {
        if (window.location.hash === '#admin') setView('admin');
        else setView('site');
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => {
      window.removeEventListener('hashchange', checkHash);
      try { document.head.removeChild(link); } catch {}
      try { document.head.removeChild(style); } catch {}
    };
  }, []);

  return (
    <div className="trupeak-root min-h-screen" style={{ backgroundColor: BRAND.cream, color: BRAND.charcoal }}>
      {view === 'admin'
        ? <AdminDashboard onExit={() => { window.location.hash = ''; }} />
        : <PublicSite navOpen={navOpen} setNavOpen={setNavOpen} />}
    </div>
  );
}

// =================================================================
// PUBLIC-FACING SITE
// =================================================================
function PublicSite({ navOpen, setNavOpen }) {
  const quoteRef = useRef(null);
  const portfolioRef = useRef(null);
  const servicesRef = useRef(null);
  const aboutRef = useRef(null);

  const scrollTo = (ref) => {
    setNavOpen(false);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {/* ============== HEADER ============== */}
      <header
        className="sticky top-0 z-40 backdrop-blur-md border-b"
        style={{ backgroundColor: `${BRAND.cream}D9`, borderColor: `${BRAND.charcoal}14` }}
      >
        <div className="max-w-7xl mx-auto px-5 lg:px-10 h-16 lg:h-20 flex items-center justify-between">
          <a href="#" className="flex items-center"><TrupeakLockup size="md" /></a>

          <nav className="hidden lg:flex items-center gap-9">
            <button onClick={() => scrollTo(servicesRef)} className="text-xs uppercase tracking-[0.22em] font-semibold gold-link">Services</button>
            <button onClick={() => scrollTo(portfolioRef)} className="text-xs uppercase tracking-[0.22em] font-semibold gold-link">Portfolio</button>
            <button onClick={() => scrollTo(aboutRef)} className="text-xs uppercase tracking-[0.22em] font-semibold gold-link">About</button>
            <a href="tel:7196446228" className="text-xs uppercase tracking-[0.22em] font-semibold gold-link flex items-center gap-2">
              <Phone className="w-3.5 h-3.5" /> 719.644.6228
            </a>
            <button
              onClick={() => scrollTo(quoteRef)}
              className="text-xs uppercase tracking-[0.22em] font-bold flex items-center gap-2 px-5 py-3 transition-colors"
              style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.gold}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = BRAND.charcoal}
            >
              Request Quote <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </nav>

          <button onClick={() => setNavOpen(!navOpen)} className="lg:hidden p-2" aria-label="Menu">
            {navOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {navOpen && (
          <div className="lg:hidden border-t" style={{ borderColor: `${BRAND.charcoal}1A`, backgroundColor: BRAND.cream }}>
            <div className="px-5 py-6 flex flex-col gap-5">
              <button onClick={() => scrollTo(servicesRef)} className="text-left text-sm uppercase tracking-[0.22em] font-semibold">Services</button>
              <button onClick={() => scrollTo(portfolioRef)} className="text-left text-sm uppercase tracking-[0.22em] font-semibold">Portfolio</button>
              <button onClick={() => scrollTo(aboutRef)} className="text-left text-sm uppercase tracking-[0.22em] font-semibold">About</button>
              <a href="tel:7196446228" className="text-sm uppercase tracking-[0.22em] font-semibold flex items-center gap-2">
                <Phone className="w-4 h-4" /> 719.644.6228
              </a>
              <button
                onClick={() => scrollTo(quoteRef)}
                className="text-xs uppercase tracking-[0.22em] font-bold flex items-center justify-center gap-2 px-5 py-3 w-full"
                style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream }}
              >
                Request Quote <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ============== HERO ============== */}
      <section className="relative overflow-hidden" style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream }}>
        <TopoBackground opacity={0.28} stroke={BRAND.cream} />
        <div className="grain absolute inset-0" />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10 pt-16 lg:pt-28 pb-20 lg:pb-32">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-16 items-end">
            <div className="lg:col-span-8">
              <div className="reveal reveal-1 flex items-center gap-3 mb-7">
                <span className="w-10 h-px" style={{ backgroundColor: BRAND.gold }} />
                <span className="uppercase tracking-[0.32em] text-[11px] font-bold" style={{ color: BRAND.gold }}>
                  Colorado Springs · Pikes Peak Region
                </span>
              </div>

              <h1 className="reveal reveal-2 font-black uppercase leading-[0.88] tracking-[-0.02em] text-[clamp(3rem,8.5vw,7rem)]">
                Built right. <br />
                <span style={{ color: BRAND.gold }}>Built to last.</span> <br />
                <span className="font-light italic" style={{ color: BRAND.stone }}>For the long haul home.</span>
              </h1>

              <p className="reveal reveal-3 mt-9 text-base lg:text-lg max-w-xl leading-relaxed" style={{ color: BRAND.stone }}>
                Trupeak Construction delivers home remodels and additions across Colorado's Front Range — held to a single standard from the first walkthrough to the final punch list.
              </p>

              <div className="reveal reveal-4 mt-10 flex flex-wrap gap-4">
                <button
                  onClick={() => quoteRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="group px-7 py-4 text-xs uppercase tracking-[0.22em] font-bold flex items-center gap-3 transition-colors"
                  style={{ backgroundColor: BRAND.gold, color: BRAND.charcoal }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.goldBright}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = BRAND.gold}
                >
                  Get a Free Quote
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <button
                  onClick={() => portfolioRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="border px-7 py-4 text-xs uppercase tracking-[0.22em] font-bold flex items-center gap-3 transition-colors"
                  style={{ borderColor: `${BRAND.cream}40`, color: BRAND.cream }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = BRAND.cream; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = `${BRAND.cream}40`; }}
                >
                  See Our Work
                </button>
              </div>
            </div>

            <div className="reveal reveal-3 lg:col-span-4 lg:pl-8 lg:border-l" style={{ borderColor: `${BRAND.cream}26` }}>
              <p className="italic font-light text-2xl lg:text-3xl leading-snug" style={{ color: BRAND.cream }}>
                "Integrity is our Highest Standard."
              </p>
              <div className="mt-6 flex items-center gap-4">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: `${BRAND.gold}26`, border: `1px solid ${BRAND.gold}50` }}
                >
                  <span className="font-extrabold text-base" style={{ color: BRAND.gold }}>KS</span>
                </div>
                <div>
                  <p className="font-semibold text-sm">Kory Schmidt</p>
                  <p className="text-[10px] uppercase tracking-[0.26em] font-semibold" style={{ color: BRAND.gold }}>Owner / Builder</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mountain mark watermark */}
        <div className="absolute bottom-8 right-8 lg:bottom-14 lg:right-14 opacity-15 pointer-events-none">
          <TrupeakMark variant="mono-light" className="w-32 h-36 lg:w-44 lg:h-48" />
        </div>
      </section>

      {/* ============== BRAND PILLARS — forest green band ============== */}
      <section className="relative overflow-hidden" style={{ backgroundColor: BRAND.forest, color: BRAND.cream }}>
        <TopoBackground opacity={0.18} stroke={BRAND.cream} />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10 py-20 lg:py-24">
          <div className="grid md:grid-cols-3 gap-10 lg:gap-14">
            {[
              { icon: Shield, title: 'Built With Integrity', body: 'Honest scopes, honest schedules, honest pricing. We say what we mean and we do what we said.' },
              { icon: Hammer, title: 'Quality Craftsmanship', body: 'Self-performed work where it counts. Trusted partners where it doesn\'t. Always built to last.' },
              { icon: Mountain, title: 'Strong. Reliable. Built to Last.', body: 'Colorado-tough construction. We finish projects, hit punch lists at zero, and stand behind the work.' },
            ].map((p, i) => {
              const Icon = p.icon;
              return (
                <div key={i} className="flex flex-col">
                  <div className="flex items-center gap-4 mb-5">
                    <div
                      className="w-12 h-12 flex items-center justify-center"
                      style={{ backgroundColor: `${BRAND.gold}1F`, border: `1px solid ${BRAND.gold}66` }}
                    >
                      <Icon className="w-5 h-5" style={{ color: BRAND.gold }} strokeWidth={1.7} />
                    </div>
                    <span
                      className="text-[10px] uppercase tracking-[0.32em] font-bold"
                      style={{ color: BRAND.gold }}
                    >
                      0{i + 1}
                    </span>
                  </div>
                  <h3 className="font-extrabold uppercase text-2xl lg:text-3xl tracking-tight leading-tight mb-3">
                    {p.title}
                  </h3>
                  <p className="text-sm lg:text-base leading-relaxed" style={{ color: BRAND.stone }}>
                    {p.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ============== SERVICES ============== */}
      <section ref={servicesRef} className="relative py-24 lg:py-36 overflow-hidden" style={{ backgroundColor: BRAND.cream }}>
        <TopoBackground opacity={0.06} />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10">
          <div className="grid lg:grid-cols-12 gap-10 mb-16">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3 mb-5">
                <span className="font-extrabold text-sm" style={{ color: BRAND.gold }}>01 —</span>
                <span className="uppercase tracking-[0.3em] text-[10px] font-bold" style={{ color: BRAND.graphite }}>What We Build</span>
              </div>
              <h2 className="font-black uppercase text-5xl lg:text-7xl leading-[0.9] tracking-[-0.02em]">
                Remodels, additions <br />
                & <span className="italic font-medium" style={{ color: BRAND.gold }}>real</span> craftsmanship.
              </h2>
            </div>
            <div className="lg:col-span-6 lg:col-start-7 flex items-end">
              <p className="leading-relaxed text-base lg:text-lg" style={{ color: BRAND.graphite }}>
                From a single-room refresh to a full second-story addition, Trupeak handles your project end-to-end. We self-perform the work that matters and bring in trusted partners only when the project calls for it.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px" style={{ backgroundColor: `${BRAND.charcoal}1F` }}>
            {[
              { icon: Utensils, title: 'Kitchen Remodels', desc: 'Custom cabinetry, hard-surface counters, and layouts that work the way you actually cook.' },
              { icon: Bath, title: 'Bathroom Remodels', desc: 'Tile work, custom vanities, and walk-in showers built waterproof from the studs out.' },
              { icon: Plus, title: 'Additions & Pop-Tops', desc: 'Bonus rooms, master suites, and second-story additions that match the original home.' },
              { icon: Home, title: 'Whole-Home Remodels', desc: 'Top-to-bottom transformations. One contractor, one schedule, one point of accountability.' },
              { icon: Hammer, title: 'Custom Carpentry', desc: 'Built-ins, mantels, accent walls, and finish work that turns a house into your house.' },
              { icon: Trees, title: 'Outdoor Living', desc: 'Decks, pergolas, covered patios. Make the most of every Colorado season outside.' },
            ].map((s, i) => (
              <ServiceCard key={i} icon={s.icon} title={s.title} desc={s.desc} />
            ))}
          </div>
        </div>
      </section>

      {/* ============== PORTFOLIO ============== */}
      <section ref={portfolioRef} className="relative py-24 lg:py-36 overflow-hidden" style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream }}>
        <TopoBackground opacity={0.16} stroke={BRAND.cream} />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8 mb-16">
            <div>
              <div className="flex items-center gap-3 mb-5">
                <span className="font-extrabold text-sm" style={{ color: BRAND.gold }}>02 —</span>
                <span className="uppercase tracking-[0.3em] text-[10px] font-bold" style={{ color: BRAND.stone }}>Recent Work</span>
              </div>
              <h2 className="font-black uppercase text-5xl lg:text-7xl leading-[0.9] tracking-[-0.02em]">
                The <span className="italic font-medium" style={{ color: BRAND.gold }}>portfolio</span>.
              </h2>
            </div>
            <p className="max-w-md leading-relaxed" style={{ color: BRAND.stone }}>
              A look at recent projects across the Front Range. Every photo is real work, on a real schedule, finished by Trupeak.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { title: 'Black Forest Kitchen', category: 'Kitchen Remodel', year: '2025',
                img: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=900&q=80&auto=format&fit=crop' },
              { title: 'Briargate Master Bath', category: 'Bathroom Remodel', year: '2025',
                img: 'https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?w=900&q=80&auto=format&fit=crop' },
              { title: 'Skyway Deck & Pergola', category: 'Outdoor Living', year: '2024',
                img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900&q=80&auto=format&fit=crop' },
              { title: 'Rockrimmon Pop-Top', category: 'Second-Story Addition', year: '2024',
                img: 'https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?w=900&q=80&auto=format&fit=crop' },
              { title: 'Old Colorado City Reno', category: 'Whole-Home Remodel', year: '2024',
                img: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=900&q=80&auto=format&fit=crop' },
              { title: 'Manitou Built-Ins', category: 'Custom Carpentry', year: '2024',
                img: 'https://images.unsplash.com/photo-1505691938895-1758d7feb511?w=900&q=80&auto=format&fit=crop' },
            ].map((p, i) => (
              <div key={i} className="group relative overflow-hidden aspect-[4/5] cursor-pointer" style={{ backgroundColor: BRAND.ink }}>
                <img
                  src={p.img}
                  alt={p.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
                  loading="lazy"
                />
                <div
                  className="absolute inset-0"
                  style={{ background: `linear-gradient(to top, ${BRAND.charcoal}, ${BRAND.charcoal}40 50%, transparent)` }}
                />
                <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-7">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-[10px] uppercase tracking-[0.28em] font-bold" style={{ color: BRAND.gold }}>{p.category}</span>
                    <span className="w-1 h-1 rounded-full" style={{ backgroundColor: BRAND.stone }} />
                    <span className="text-[10px] uppercase tracking-[0.28em] font-bold" style={{ color: BRAND.stone }}>{p.year}</span>
                  </div>
                  <h3 className="font-extrabold uppercase text-2xl lg:text-3xl tracking-tight">{p.title}</h3>
                </div>
                <div
                  className="absolute top-5 right-5 w-9 h-9 flex items-center justify-center transition-all duration-500 -translate-y-1 group-hover:translate-y-0 opacity-0 group-hover:opacity-100"
                  style={{ backgroundColor: BRAND.gold }}
                >
                  <ArrowUpRight className="w-4 h-4" style={{ color: BRAND.charcoal }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============== ABOUT / WHY TRUPEAK ============== */}
      <section ref={aboutRef} className="relative py-24 lg:py-36 overflow-hidden" style={{ backgroundColor: BRAND.cream }}>
        <TopoBackground opacity={0.07} />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3 mb-5">
                <span className="font-extrabold text-sm" style={{ color: BRAND.gold }}>03 —</span>
                <span className="uppercase tracking-[0.3em] text-[10px] font-bold" style={{ color: BRAND.graphite }}>Why Trupeak</span>
              </div>
              <h2 className="font-black uppercase text-5xl lg:text-6xl leading-[0.9] tracking-[-0.02em] mb-7">
                Built on a <span className="italic font-medium" style={{ color: BRAND.gold }}>handshake</span>—finished with a punch list.
              </h2>
              <p className="leading-relaxed mb-6" style={{ color: BRAND.graphite }}>
                Most homeowners have a contractor horror story. We started Trupeak to be the antidote: clear scopes, weekly walk-throughs, real timelines, and a final product we'd put our name on—because we did.
              </p>
              <p className="leading-relaxed" style={{ color: BRAND.graphite }}>
                We work on a small number of projects at a time so yours gets our actual attention. That's not a marketing line. It's how the schedule is built.
              </p>

              <div className="mt-9 inline-flex items-center gap-4 p-4 pr-7" style={{ backgroundColor: BRAND.forest, color: BRAND.cream }}>
                <TrupeakMark variant="on-forest" className="w-10 h-12 flex-shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.28em] font-bold" style={{ color: BRAND.gold }}>The Trupeak Promise</p>
                  <p className="text-base font-semibold mt-0.5">Integrity is our Highest Standard.</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 lg:col-start-7 grid sm:grid-cols-2 gap-px" style={{ backgroundColor: `${BRAND.charcoal}1A` }}>
              {[
                { icon: Shield, title: 'Licensed & Insured', desc: 'Fully licensed in El Paso & Teller counties. General liability + workers comp on every job.' },
                { icon: Award, title: 'Built to Code', desc: 'Permits pulled. Inspections passed. We don\'t cut corners that matter.' },
                { icon: Calendar, title: 'On Schedule', desc: 'A real schedule with milestones, not a vague "few weeks." You\'ll always know what\'s next.' },
                { icon: Sparkles, title: 'Punch-List Discipline', desc: 'We don\'t leave until the punch list is at zero. Period.' },
              ].map((v, i) => {
                const Icon = v.icon;
                return (
                  <div key={i} className="p-7" style={{ backgroundColor: BRAND.cream }}>
                    <Icon className="w-7 h-7 mb-5" style={{ color: BRAND.gold }} strokeWidth={1.5} />
                    <h3 className="font-extrabold uppercase text-xl tracking-tight mb-2">{v.title}</h3>
                    <p className="text-sm leading-relaxed" style={{ color: BRAND.graphite }}>{v.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ============== QUOTE FORM ============== */}
      <section ref={quoteRef} className="relative overflow-hidden" style={{ backgroundColor: BRAND.ink, color: BRAND.cream }}>
        <TopoBackground opacity={0.18} stroke={BRAND.cream} />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10 py-24 lg:py-36">
          <div className="grid lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3 mb-5">
                <span className="font-extrabold text-sm" style={{ color: BRAND.gold }}>04 —</span>
                <span className="uppercase tracking-[0.3em] text-[10px] font-bold" style={{ color: BRAND.stone }}>Request a Quote</span>
              </div>
              <h2 className="font-black uppercase text-5xl lg:text-6xl leading-[0.9] tracking-[-0.02em] mb-7">
                Tell us about <br />
                your <span className="italic font-medium" style={{ color: BRAND.gold }}>project</span>.
              </h2>
              <p className="leading-relaxed mb-10 max-w-md" style={{ color: BRAND.stone }}>
                Walkthroughs and quotes are always free. Fill out the form and we'll reach out within one business day to set up a visit.
              </p>

              <div className="space-y-5">
                <ContactRow
                  icon={Phone}
                  label="Direct Line"
                  value={<span className="text-2xl font-extrabold tracking-tight">719.644.6228</span>}
                  href="tel:7196446228"
                />
                <ContactRow
                  icon={Mail}
                  label="Email"
                  value="kory@trupeakconstruction.com"
                  href="mailto:kory@trupeakconstruction.com"
                />
                <ContactRow
                  icon={MapPin}
                  label="Service Area"
                  value="Colorado Springs · Pikes Peak Region"
                />
              </div>
            </div>

            <div className="lg:col-span-7">
              <QuoteForm />
            </div>
          </div>
        </div>
      </section>

      {/* ============== FOOTER ============== */}
      <footer className="relative overflow-hidden" style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream }}>
        <TopoBackground opacity={0.10} stroke={BRAND.cream} />
        <div className="relative max-w-7xl mx-auto px-5 lg:px-10 py-14">
          <div className="grid md:grid-cols-12 gap-10 mb-12">
            <div className="md:col-span-5">
              <TrupeakLockup light size="md" />
              <p className="italic font-light mt-5 text-lg" style={{ color: BRAND.cream }}>"Integrity is our Highest Standard."</p>
              <p className="mt-3 text-xs uppercase tracking-[0.28em] font-bold" style={{ color: BRAND.gold }}>Built Right. Built to Last.</p>
              {/* Trust badges row — echoes the brand-guide pillars */}
              <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3">
                {['Built With Integrity', 'Quality Craftsmanship', 'Built To Last'].map((t) => (
                  <div key={t} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5" style={{ color: BRAND.gold }} strokeWidth={3} />
                    <span className="text-[10px] uppercase tracking-[0.24em] font-bold" style={{ color: BRAND.stone }}>{t}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="md:col-span-3">
              <p className="text-[10px] uppercase tracking-[0.32em] font-bold mb-4" style={{ color: BRAND.gold }}>Contact</p>
              <div className="text-sm leading-relaxed space-y-1.5" style={{ color: BRAND.stone }}>
                <a href="tel:7196446228" className="hover:opacity-100 block transition-opacity opacity-90">719.644.6228</a>
                <a href="mailto:kory@trupeakconstruction.com" className="hover:opacity-100 block transition-opacity opacity-90">kory@trupeakconstruction.com</a>
                <span className="block mt-2">trupeakconstruction.net</span>
              </div>
              <p className="mt-7 text-[10px] uppercase tracking-[0.32em] font-bold mb-3" style={{ color: BRAND.gold }}>Service Area</p>
              <p className="text-sm leading-relaxed" style={{ color: BRAND.stone }}>
                Colorado Springs · Monument · Black Forest · Manitou Springs · Woodland Park · Falcon
              </p>
            </div>
            {/* Circle badge as a "patch" — matches Kory's hoodie / brand guide secondary logo */}
            <div className="md:col-span-4 flex md:justify-end items-start">
              <div className="relative">
                <TrupeakCircleBadge variant="on-dark" className="w-44 h-44 lg:w-52 lg:h-52" />
                <p className="text-center text-[10px] uppercase tracking-[0.28em] font-bold mt-4" style={{ color: BRAND.gold }}>Est. Colorado · 719</p>
              </div>
            </div>
          </div>
          <div className="pt-7 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-t" style={{ borderColor: `${BRAND.cream}1A` }}>
            <p className="text-xs" style={{ color: BRAND.graphite }}>© {new Date().getFullYear()} Trupeak Construction. Licensed & insured. All rights reserved.</p>
            <p className="text-xs" style={{ color: BRAND.graphite }}>Built in Colorado.</p>
          </div>
        </div>
      </footer>
    </>
  );
}

// =================================================================
// Service Card with hover state
// =================================================================
function ServiceCard({ icon: Icon, title, desc }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="group relative p-8 lg:p-10 cursor-default transition-colors duration-500"
      style={{ backgroundColor: hover ? BRAND.charcoal : BRAND.cream, color: hover ? BRAND.cream : BRAND.charcoal }}
    >
      <Icon
        className="w-9 h-9 mb-7 transition-colors duration-500"
        style={{ color: hover ? BRAND.gold : BRAND.charcoal }}
        strokeWidth={1.5}
      />
      <h3 className="font-extrabold uppercase text-2xl lg:text-3xl tracking-tight">{title}</h3>
      <p className="mt-3 text-sm leading-relaxed transition-colors duration-500" style={{ color: hover ? BRAND.stone : BRAND.graphite }}>
        {desc}
      </p>
      <ChevronRight
        className="w-5 h-5 mt-6 transition-all duration-500"
        style={{ color: hover ? BRAND.gold : BRAND.charcoal, transform: hover ? 'translateX(4px)' : 'translateX(0)' }}
      />
    </div>
  );
}

// =================================================================
// Contact row used in quote form section
// =================================================================
function ContactRow({ icon: Icon, label, value, href }) {
  const [hover, setHover] = useState(false);
  const content = (
    <div className="flex items-center gap-4 group">
      <div
        className="w-11 h-11 flex items-center justify-center transition-all"
        style={{
          border: `1px solid ${hover && href ? BRAND.gold : `${BRAND.cream}33`}`,
          backgroundColor: hover && href ? BRAND.gold : 'transparent',
          color: hover && href ? BRAND.charcoal : BRAND.cream,
        }}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-[0.28em] font-bold" style={{ color: BRAND.gold }}>{label}</p>
        <p className="text-base mt-0.5">{value}</p>
      </div>
    </div>
  );
  return href ? (
    <a href={href} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {content}
    </a>
  ) : content;
}

// =================================================================
// QUOTE FORM
// =================================================================
function QuoteForm() {
  const [formData, setFormData] = useState({
    name: '', phone: '', email: '', address: '',
    projectType: '', budget: '', timeline: '', description: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);

  const update = (k, v) => setFormData(d => ({ ...d, [k]: v }));

  async function handleSubmit(e) {
    e.preventDefault();
    if (!formData.name || !formData.phone || !formData.email || !formData.projectType) {
      setError('Please complete the required fields marked with *.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const id = `quote:${Date.now()}`;
      const payload = { ...formData, id, submittedAt: new Date().toISOString(), status: 'new' };
      if (typeof window !== 'undefined' && window.storage) {
        await window.storage.set(id, JSON.stringify(payload), true);
      }
      await new Promise(r => setTimeout(r, 400));
      setSubmitted(true);
    } catch (err) {
      console.error(err);
      setError('Something went wrong. Please call us at 719.644.6228 instead.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="p-10 lg:p-14" style={{ border: `1px solid ${BRAND.gold}66`, backgroundColor: BRAND.charcoal }}>
        <div className="w-14 h-14 flex items-center justify-center mb-7" style={{ backgroundColor: BRAND.gold }}>
          <Check className="w-7 h-7" style={{ color: BRAND.charcoal }} strokeWidth={2.5} />
        </div>
        <h3 className="font-extrabold uppercase text-3xl lg:text-4xl tracking-tight mb-4">Request received.</h3>
        <p className="leading-relaxed mb-7 max-w-md" style={{ color: BRAND.stone }}>
          Thanks, {formData.name.split(' ')[0]}. Kory will personally reach out within one business day to set up a free walkthrough. If your project is urgent, call <a href="tel:7196446228" style={{ color: BRAND.gold }} className="hover:opacity-80">719.644.6228</a>.
        </p>
        <button
          onClick={() => {
            setSubmitted(false);
            setFormData({ name: '', phone: '', email: '', address: '', projectType: '', budget: '', timeline: '', description: '' });
          }}
          className="text-xs uppercase tracking-[0.22em] font-bold gold-link"
          style={{ color: BRAND.cream }}
        >
          Submit another request
        </button>
      </div>
    );
  }

  const inputStyle = {
    width: '100%', backgroundColor: 'transparent', border: 'none',
    borderBottom: `1px solid ${BRAND.cream}33`, color: BRAND.cream, padding: '12px 0',
    outline: 'none', fontFamily: 'Montserrat, sans-serif', fontSize: '15px',
  };
  const labelCls = "block text-[10px] uppercase tracking-[0.28em] font-bold mb-2";
  const labelStyle = { color: BRAND.gold };
  const arrowBg = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><path fill='${encodeURIComponent(BRAND.gold)}' d='M6 8L0 0h12z'/></svg>")`;

  return (
    <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-x-6 gap-y-7">
      <div>
        <label className={labelCls} style={labelStyle}>Name <span style={{ color: BRAND.goldBright }}>*</span></label>
        <input style={inputStyle} value={formData.name} onChange={e => update('name', e.target.value)} placeholder="Jane Doe" onFocus={e => e.target.style.borderColor = BRAND.gold} onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`} />
      </div>
      <div>
        <label className={labelCls} style={labelStyle}>Phone <span style={{ color: BRAND.goldBright }}>*</span></label>
        <input style={inputStyle} type="tel" value={formData.phone} onChange={e => update('phone', e.target.value)} placeholder="719.000.0000" onFocus={e => e.target.style.borderColor = BRAND.gold} onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`} />
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls} style={labelStyle}>Email <span style={{ color: BRAND.goldBright }}>*</span></label>
        <input style={inputStyle} type="email" value={formData.email} onChange={e => update('email', e.target.value)} placeholder="you@email.com" onFocus={e => e.target.style.borderColor = BRAND.gold} onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`} />
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls} style={labelStyle}>Project Address</label>
        <input style={inputStyle} value={formData.address} onChange={e => update('address', e.target.value)} placeholder="Street, City, ZIP" onFocus={e => e.target.style.borderColor = BRAND.gold} onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`} />
      </div>
      <div>
        <label className={labelCls} style={labelStyle}>Project Type <span style={{ color: BRAND.goldBright }}>*</span></label>
        <select
          style={{ ...inputStyle, appearance: 'none', cursor: 'pointer', backgroundImage: arrowBg, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px center' }}
          value={formData.projectType}
          onChange={e => update('projectType', e.target.value)}
          onFocus={e => e.target.style.borderColor = BRAND.gold}
          onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`}
        >
          <option value="" style={{ backgroundColor: BRAND.ink }}>Select...</option>
          <option value="Kitchen Remodel" style={{ backgroundColor: BRAND.ink }}>Kitchen Remodel</option>
          <option value="Bathroom Remodel" style={{ backgroundColor: BRAND.ink }}>Bathroom Remodel</option>
          <option value="Whole-Home Remodel" style={{ backgroundColor: BRAND.ink }}>Whole-Home Remodel</option>
          <option value="Addition / Pop-Top" style={{ backgroundColor: BRAND.ink }}>Addition / Pop-Top</option>
          <option value="Outdoor Living" style={{ backgroundColor: BRAND.ink }}>Outdoor Living (Deck/Patio)</option>
          <option value="Custom Carpentry" style={{ backgroundColor: BRAND.ink }}>Custom Carpentry</option>
          <option value="Other" style={{ backgroundColor: BRAND.ink }}>Other / Not sure yet</option>
        </select>
      </div>
      <div>
        <label className={labelCls} style={labelStyle}>Budget Range</label>
        <select
          style={{ ...inputStyle, appearance: 'none', cursor: 'pointer', backgroundImage: arrowBg, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px center' }}
          value={formData.budget}
          onChange={e => update('budget', e.target.value)}
          onFocus={e => e.target.style.borderColor = BRAND.gold}
          onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`}
        >
          <option value="" style={{ backgroundColor: BRAND.ink }}>Select...</option>
          <option value="Under $25k" style={{ backgroundColor: BRAND.ink }}>Under $25k</option>
          <option value="$25k–$50k" style={{ backgroundColor: BRAND.ink }}>$25k–$50k</option>
          <option value="$50k–$100k" style={{ backgroundColor: BRAND.ink }}>$50k–$100k</option>
          <option value="$100k–$250k" style={{ backgroundColor: BRAND.ink }}>$100k–$250k</option>
          <option value="$250k+" style={{ backgroundColor: BRAND.ink }}>$250k+</option>
          <option value="Not sure yet" style={{ backgroundColor: BRAND.ink }}>Not sure yet</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls} style={labelStyle}>Timeline</label>
        <select
          style={{ ...inputStyle, appearance: 'none', cursor: 'pointer', backgroundImage: arrowBg, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px center' }}
          value={formData.timeline}
          onChange={e => update('timeline', e.target.value)}
          onFocus={e => e.target.style.borderColor = BRAND.gold}
          onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`}
        >
          <option value="" style={{ backgroundColor: BRAND.ink }}>Select...</option>
          <option value="ASAP" style={{ backgroundColor: BRAND.ink }}>As soon as possible</option>
          <option value="1-3 months" style={{ backgroundColor: BRAND.ink }}>1–3 months</option>
          <option value="3-6 months" style={{ backgroundColor: BRAND.ink }}>3–6 months</option>
          <option value="6+ months" style={{ backgroundColor: BRAND.ink }}>6+ months</option>
          <option value="Just exploring" style={{ backgroundColor: BRAND.ink }}>Just exploring</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls} style={labelStyle}>Project Description</label>
        <textarea
          rows={4}
          style={{ ...inputStyle, resize: 'none' }}
          value={formData.description}
          onChange={e => update('description', e.target.value)}
          onFocus={e => e.target.style.borderColor = BRAND.gold}
          onBlur={e => e.target.style.borderColor = `${BRAND.cream}33`}
          placeholder="Tell us a bit about what you're picturing—rooms, finishes, must-haves, anything we should know."
        />
      </div>

      {error && (
        <div className="sm:col-span-2 flex items-center gap-3 text-sm" style={{ color: BRAND.goldBright }}>
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 pt-3">
        <p className="text-xs" style={{ color: BRAND.graphite }}>We'll never share your information. Walkthroughs are always free.</p>
        <button
          type="submit"
          disabled={submitting}
          className="px-8 py-4 text-xs uppercase tracking-[0.22em] font-bold flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
          style={{ backgroundColor: BRAND.gold, color: BRAND.charcoal }}
          onMouseEnter={e => !submitting && (e.currentTarget.style.backgroundColor = BRAND.goldBright)}
          onMouseLeave={e => !submitting && (e.currentTarget.style.backgroundColor = BRAND.gold)}
        >
          {submitting ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</>
          ) : (
            <>Send Request <ArrowRight className="w-4 h-4" /></>
          )}
        </button>
      </div>
    </form>
  );
}

// =================================================================
// ADMIN DASHBOARD — accessible via #admin
// =================================================================
function AdminDashboard({ onExit }) {
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);

  async function loadQuotes() {
    setLoading(true);
    try {
      if (typeof window !== 'undefined' && window.storage) {
        const list = await window.storage.list('quote:', true);
        if (list && list.keys) {
          const items = await Promise.all(
            list.keys.map(async k => {
              try {
                const r = await window.storage.get(k, true);
                return r ? JSON.parse(r.value) : null;
              } catch { return null; }
            })
          );
          const sorted = items.filter(Boolean).sort(
            (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)
          );
          setQuotes(sorted);
        } else {
          setQuotes([]);
        }
      }
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadQuotes(); }, []);

  async function updateStatus(id, status) {
    try {
      const q = quotes.find(x => x.id === id);
      if (!q) return;
      const updated = { ...q, status };
      if (window.storage) await window.storage.set(id, JSON.stringify(updated), true);
      setQuotes(qs => qs.map(x => x.id === id ? updated : x));
      if (selected?.id === id) setSelected(updated);
    } catch (err) { console.error(err); }
  }

  async function deleteQuote(id) {
    if (!confirm('Delete this quote request? This cannot be undone.')) return;
    try {
      if (window.storage) await window.storage.delete(id, true);
      setQuotes(qs => qs.filter(x => x.id !== id));
      if (selected?.id === id) setSelected(null);
    } catch (err) { console.error(err); }
  }

  const filtered = quotes.filter(q => filter === 'all' ? true : q.status === filter);
  const newCount = quotes.filter(q => q.status === 'new').length;
  const contactedCount = quotes.filter(q => q.status === 'contacted').length;

  return (
    <div className="min-h-screen" style={{ backgroundColor: BRAND.cream }}>
      <header className="border-b" style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream, borderColor: `${BRAND.cream}1A` }}>
        <div className="max-w-7xl mx-auto px-5 lg:px-10 h-16 flex items-center justify-between">
          <div className="flex items-center gap-5">
            <TrupeakLockup light size="sm" />
            <span className="hidden sm:inline-block text-[10px] uppercase tracking-[0.32em] font-bold border-l pl-5" style={{ color: BRAND.gold, borderColor: `${BRAND.cream}26` }}>
              Owner Dashboard
            </span>
          </div>
          <button onClick={onExit} className="text-xs uppercase tracking-[0.22em] font-bold gold-link flex items-center gap-2" style={{ color: BRAND.cream }}>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" /> Back to Site
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-5 lg:px-10 py-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px mb-10" style={{ backgroundColor: `${BRAND.charcoal}1A` }}>
          {[
            { label: 'Total Requests', value: quotes.length, icon: Inbox },
            { label: 'New (untouched)', value: newCount, icon: AlertCircle, accent: true },
            { label: 'Contacted', value: contactedCount, icon: Check },
            { label: 'This Month', value: quotes.filter(q => new Date(q.submittedAt).getMonth() === new Date().getMonth()).length, icon: Calendar },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <div key={i} className="p-6 lg:p-7" style={{ backgroundColor: BRAND.cream }}>
                <Icon className="w-5 h-5 mb-4" style={{ color: stat.accent ? BRAND.gold : BRAND.graphite }} strokeWidth={1.5} />
                <p className="font-black text-4xl lg:text-5xl tracking-tight">{stat.value}</p>
                <p className="text-[10px] uppercase tracking-[0.28em] font-bold mt-2" style={{ color: BRAND.graphite }}>{stat.label}</p>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <h2 className="font-black uppercase text-3xl lg:text-4xl tracking-tight">Quote Requests</h2>
          <div className="flex items-center gap-px" style={{ backgroundColor: `${BRAND.charcoal}1A` }}>
            {[
              { v: 'all', l: 'All' },
              { v: 'new', l: 'New' },
              { v: 'contacted', l: 'Contacted' },
            ].map(f => (
              <button
                key={f.v}
                onClick={() => setFilter(f.v)}
                className="px-4 py-2 text-xs uppercase tracking-[0.22em] font-bold transition-colors"
                style={{
                  backgroundColor: filter === f.v ? BRAND.charcoal : BRAND.cream,
                  color: filter === f.v ? BRAND.cream : BRAND.charcoal,
                }}
              >
                {f.l}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20" style={{ color: BRAND.graphite }}>
            <Loader2 className="w-5 h-5 animate-spin mr-3" /> Loading requests...
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-dashed py-20 text-center" style={{ borderColor: `${BRAND.charcoal}26` }}>
            <Inbox className="w-10 h-10 mx-auto mb-4" style={{ color: BRAND.graphite }} strokeWidth={1.5} />
            <p className="font-extrabold uppercase text-2xl tracking-tight mb-2">No requests {filter !== 'all' ? `marked "${filter}"` : 'yet'}</p>
            <p className="text-sm" style={{ color: BRAND.graphite }}>New quote requests will appear here automatically.</p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-px" style={{ backgroundColor: `${BRAND.charcoal}1A` }}>
            <div className="lg:col-span-5" style={{ backgroundColor: BRAND.cream }}>
              <div>
                {filtered.map((q, idx) => (
                  <button
                    key={q.id}
                    onClick={() => setSelected(q)}
                    className="w-full text-left p-5 transition-colors block"
                    style={{
                      backgroundColor: selected?.id === q.id ? BRAND.creamWarm : 'transparent',
                      borderTop: idx === 0 ? 'none' : `1px solid ${BRAND.charcoal}1A`,
                    }}
                    onMouseEnter={e => { if (selected?.id !== q.id) e.currentTarget.style.backgroundColor = BRAND.creamWarm; }}
                    onMouseLeave={e => { if (selected?.id !== q.id) e.currentTarget.style.backgroundColor = 'transparent'; }}
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <p className="font-extrabold uppercase text-lg tracking-tight">{q.name}</p>
                      {q.status === 'new' && (
                        <span className="text-[9px] uppercase tracking-[0.22em] font-bold px-2 py-1" style={{ color: BRAND.gold, backgroundColor: `${BRAND.gold}1A` }}>New</span>
                      )}
                      {q.status === 'contacted' && (
                        <span className="text-[9px] uppercase tracking-[0.22em] font-bold px-2 py-1" style={{ color: BRAND.graphite, backgroundColor: `${BRAND.charcoal}0D` }}>Contacted</span>
                      )}
                    </div>
                    <p className="text-sm mb-1" style={{ color: BRAND.graphite }}>{q.projectType || 'Project type TBD'}</p>
                    <p className="text-xs" style={{ color: BRAND.graphite }}>{new Date(q.submittedAt).toLocaleString()}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 p-7 lg:p-10" style={{ backgroundColor: BRAND.cream }}>
              {selected ? (
                <div>
                  <div className="flex items-start justify-between gap-4 mb-7 pb-7 border-b" style={{ borderColor: `${BRAND.charcoal}1A` }}>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.28em] font-bold mb-1" style={{ color: BRAND.gold }}>
                        {new Date(selected.submittedAt).toLocaleString()}
                      </p>
                      <h3 className="font-black uppercase text-3xl lg:text-4xl tracking-tight">{selected.name}</h3>
                    </div>
                    <button onClick={() => deleteQuote(selected.id)} className="p-2 transition-colors" style={{ color: BRAND.graphite }} aria-label="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-x-8 gap-y-6 mb-8">
                    <Field label="Phone" value={<a href={`tel:${selected.phone}`} className="gold-link" style={{ color: BRAND.charcoal }}>{selected.phone}</a>} />
                    <Field label="Email" value={<a href={`mailto:${selected.email}`} className="gold-link" style={{ color: BRAND.charcoal }}>{selected.email}</a>} />
                    <Field label="Address" value={selected.address || '—'} />
                    <Field label="Project Type" value={selected.projectType || '—'} />
                    <Field label="Budget" value={selected.budget || '—'} />
                    <Field label="Timeline" value={selected.timeline || '—'} />
                  </div>

                  {selected.description && (
                    <div className="mb-8">
                      <p className="text-[10px] uppercase tracking-[0.28em] font-bold mb-3" style={{ color: BRAND.gold }}>Description</p>
                      <p className="text-base leading-relaxed">{selected.description}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-6 border-t" style={{ borderColor: `${BRAND.charcoal}1A` }}>
                    {selected.status === 'new' ? (
                      <button
                        onClick={() => updateStatus(selected.id, 'contacted')}
                        className="px-5 py-3 text-xs uppercase tracking-[0.22em] font-bold flex items-center gap-2 transition-colors"
                        style={{ backgroundColor: BRAND.charcoal, color: BRAND.cream }}
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.gold}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = BRAND.charcoal}
                      >
                        <Check className="w-3.5 h-3.5" /> Mark as Contacted
                      </button>
                    ) : (
                      <button
                        onClick={() => updateStatus(selected.id, 'new')}
                        className="border px-5 py-3 text-xs uppercase tracking-[0.22em] font-bold transition-colors"
                        style={{ borderColor: `${BRAND.charcoal}33` }}
                      >
                        Mark as New
                      </button>
                    )}
                    <a
                      href={`tel:${selected.phone}`}
                      className="px-5 py-3 text-xs uppercase tracking-[0.22em] font-bold flex items-center gap-2 transition-colors"
                      style={{ backgroundColor: BRAND.gold, color: BRAND.charcoal }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.goldBright}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = BRAND.gold}
                    >
                      <Phone className="w-3.5 h-3.5" /> Call Now
                    </a>
                    <a
                      href={`mailto:${selected.email}?subject=Re: Your Trupeak Construction Quote Request`}
                      className="border px-5 py-3 text-xs uppercase tracking-[0.22em] font-bold flex items-center gap-2 transition-colors"
                      style={{ borderColor: `${BRAND.charcoal}33` }}
                    >
                      <Mail className="w-3.5 h-3.5" /> Email
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center">
                  <Eye className="w-10 h-10 mb-4" style={{ color: BRAND.graphite }} strokeWidth={1.5} />
                  <p className="font-extrabold uppercase text-2xl tracking-tight mb-2">Select a request</p>
                  <p className="text-sm" style={{ color: BRAND.graphite }}>Choose a quote request from the list to see the details.</p>
                </div>
              )}
            </div>
          </div>
        )}

        <p className="text-xs mt-10 max-w-2xl leading-relaxed" style={{ color: BRAND.graphite }}>
          <strong style={{ color: BRAND.charcoal }}>Note:</strong> This dashboard is a working prototype. Quote requests are stored in browser-backed shared storage so anyone visiting the site can submit, and Kory can view submissions at <code className="px-1.5 py-0.5" style={{ backgroundColor: `${BRAND.charcoal}0D` }}>#admin</code>. For production use, wire this up to a real backend (Supabase, Firebase, or a simple SMTP forwarder) so requests also email Kory directly.
        </p>
      </div>
    </div>
  );
}

const Field = ({ label, value }) => (
  <div>
    <p className="text-[10px] uppercase tracking-[0.28em] font-bold mb-1.5" style={{ color: BRAND.gold }}>{label}</p>
    <p className="text-base">{value}</p>
  </div>
);
