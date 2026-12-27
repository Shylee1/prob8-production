/**
 * Living Architectural Blueprint CSS Design System for Prob8 public pages.
 * - Strict WCAG AAA contrast tokens on tactile Midnight Navy drafting canvas.
 * - 3D multi-plane isometric schematics driven by compositor-only transforms.
 * - Zero pills on static metadata, zero thick left borders, zero ghost watermarks.
 */

export const BLUEPRINT_CSS = `
  @font-face { font-family: "DM Sans"; font-style: normal; font-weight: 400; font-display: swap; src: url("/fonts/dm-sans-latin-400-normal.woff2") format("woff2"); }
  @font-face { font-family: "DM Sans"; font-style: normal; font-weight: 500; font-display: swap; src: url("/fonts/dm-sans-latin-500-normal.woff2") format("woff2"); }
  @font-face { font-family: "DM Sans"; font-style: normal; font-weight: 700; font-display: swap; src: url("/fonts/dm-sans-latin-700-normal.woff2") format("woff2"); }
  @font-face { font-family: "Plus Jakarta Sans"; font-style: normal; font-weight: 600; font-display: swap; src: url("/fonts/plus-jakarta-sans-latin-600-normal.woff2") format("woff2"); }
  @font-face { font-family: "Plus Jakarta Sans"; font-style: normal; font-weight: 700; font-display: swap; src: url("/fonts/plus-jakarta-sans-latin-700-normal.woff2") format("woff2"); }
  @font-face { font-family: "Plus Jakarta Sans"; font-style: normal; font-weight: 800; font-display: swap; src: url("/fonts/plus-jakarta-sans-latin-800-normal.woff2") format("woff2"); }
  @font-face { font-family: "JetBrains Mono"; font-style: normal; font-weight: 400; font-display: swap; src: url("/fonts/jetbrains-mono-latin-400-normal.woff2") format("woff2"); }
  @font-face { font-family: "JetBrains Mono"; font-style: normal; font-weight: 600; font-display: swap; src: url("/fonts/jetbrains-mono-latin-600-normal.woff2") format("woff2"); }

  :root {
    color-scheme: dark;
    --bg: #040A14;
    --bg-elev: #081323;
    --bg-panel: rgba(9, 20, 37, 0.94);
    --bg-panel-soft: rgba(11, 24, 44, 0.72);
    --line: rgba(176, 206, 238, 0.16);
    --line-strong: rgba(176, 206, 238, 0.34);
    --line-grid: rgba(148, 184, 224, 0.055);
    --line-grid-major: rgba(148, 184, 224, 0.11);
    --ink: #F6FAFF;
    --body: #D4DFEE;
    --muted: #9BB2CE;
    --accent: #52D1AC;
    --accent-bright: #75E6C5;
    --accent-ink: #031B15;
    --accent-soft: rgba(82, 209, 172, 0.11);
    --accent-line: rgba(82, 209, 172, 0.42);
    --warn: #F0B65E;
    --err: #F08080;
    --shadow-elev: 0 24px 60px -26px rgba(0, 0, 0, 0.85), 0 4px 16px -8px rgba(0, 0, 0, 0.55);
    --shadow-hover: 0 32px 72px -28px rgba(0, 0, 0, 0.92), 0 0 0 1px rgba(82, 209, 172, 0.32);
    --ease: cubic-bezier(0.16, 1, 0.3, 1);
    --font-display: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    --font-body: "DM Sans", system-ui, -apple-system, sans-serif;
    --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
    --scroll-p: 0;
  }

  *, *::before, *::after { box-sizing: border-box; }

  html {
    scroll-behavior: smooth;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-body);
    -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }

  body {
    margin: 0;
    min-height: 100vh;
    background-color: var(--bg);
    background-image:
      radial-gradient(ellipse 110% 60% at 50% -10%, rgba(28, 66, 118, 0.32), transparent 60%),
      linear-gradient(var(--line-grid-major) 1px, transparent 1px),
      linear-gradient(90deg, var(--line-grid-major) 1px, transparent 1px),
      linear-gradient(var(--line-grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--line-grid) 1px, transparent 1px);
    background-size: 100% 100%, 120px 120px, 120px 120px, 24px 24px, 24px 24px;
    background-position: 0 0, -1px -1px, -1px -1px, -1px -1px, -1px -1px;
    line-height: 1.6;
    position: relative;
  }

  /* Subtle drafting margin coordinate ticks (pure decorative pointer-events: none) */
  .ruler-edge {
    position: fixed;
    top: 68px;
    bottom: 0;
    width: 14px;
    pointer-events: none;
    z-index: 1;
    opacity: 0.45;
    background-image: repeating-linear-gradient(
      to bottom,
      rgba(176, 206, 238, 0.35) 0 1px,
      transparent 1px 24px
    );
  }
  .ruler-edge.left { left: 0; border-right: 1px solid var(--line); }
  .ruler-edge.right { right: 0; border-left: 1px solid var(--line); }
  @media (max-width: 1100px) { .ruler-edge { display: none; } }

  /* Reading progress drafting hairline */
  .scroll-rail {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: transparent;
    z-index: 80;
    pointer-events: none;
  }
  .scroll-rail-fill {
    height: 100%;
    width: 100%;
    background: linear-gradient(90deg, var(--accent), var(--accent-bright));
    transform-origin: left center;
    transform: scaleX(var(--scroll-p, 0));
  }

  .skip-link {
    position: absolute;
    left: -9999px;
    top: 8px;
    z-index: 120;
    background: var(--accent);
    color: var(--accent-ink);
    padding: 10px 16px;
    font-weight: 700;
    border-radius: 2px;
  }
  .skip-link:focus { left: 16px; }

  a { color: inherit; text-decoration: none; }
  a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .wrap {
    max-width: 1240px;
    margin: 0 auto;
    padding: 0 clamp(20px, 3.2vw, 40px);
    position: relative;
    z-index: 2;
  }

  h1, h2, h3, h4 {
    font-family: var(--font-display);
    color: var(--ink);
    letter-spacing: -0.025em;
    line-height: 1.09;
    text-wrap: balance;
    margin: 0;
  }

  p { margin: 0; color: var(--body); }
  .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .tab { font-variant-numeric: tabular-nums; }
  .muted { color: var(--muted); }
  .accent-text { color: var(--accent); }

  /* 3-Zone Top Bar Contract */
  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    height: 68px;
    background: rgba(4, 10, 20, 0.88);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--line);
  }
  .header-inner {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 32px;
  }
  .brand {
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 19px;
    letter-spacing: -0.03em;
    color: var(--ink);
    white-space: nowrap;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 9px;
  }
  .brand-mark {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    color: var(--accent);
  }
  .site-nav {
    display: flex;
    align-items: center;
    gap: 28px;
    min-width: 0;
  }
  .site-nav a {
    font-size: 14px;
    font-weight: 500;
    color: var(--body);
    white-space: nowrap;
    flex-shrink: 0;
    position: relative;
    padding: 6px 0;
    transition: color 180ms var(--ease);
  }
  .site-nav a::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--accent);
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 200ms var(--ease);
  }
  .site-nav a:hover, .site-nav a[aria-current="page"] { color: var(--ink); }
  .site-nav a:hover::after, .site-nav a[aria-current="page"]::after { transform: scaleX(1); }
  .header-cta { flex-shrink: 0; }

  .mobile-menu-btn {
    display: none;
    background: transparent;
    border: 1px solid var(--line-strong);
    color: var(--ink);
    min-width: 44px;
    min-height: 44px;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    border-radius: 2px;
  }
  .mobile-nav-drawer {
    display: none;
    background: var(--bg-elev);
    border-bottom: 1px solid var(--line-strong);
    padding: 14px clamp(20px, 3.2vw, 40px) 20px;
  }
  .mobile-nav-drawer.open { display: grid; gap: 6px; }
  .mobile-nav-drawer a {
    padding: 11px 0;
    font-size: 15px;
    color: var(--body);
    border-bottom: 1px solid var(--line);
    min-height: 44px;
    display: flex;
    align-items: center;
  }
  .mobile-nav-drawer a:last-child { border-bottom: 0; }

  /* Precision-Instrument Tactile Buttons */
  .btn {
    position: relative;
    overflow: hidden;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 10px 22px;
    font-family: var(--font-body);
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.005em;
    white-space: nowrap;
    flex-shrink: 0;
    cursor: pointer;
    border-radius: 2px;
    border: 1px solid transparent;
    transition: transform 160ms var(--ease), background-color 180ms var(--ease), border-color 180ms var(--ease), color 180ms var(--ease), box-shadow 180ms var(--ease);
  }
  .btn::before {
    content: "";
    position: absolute;
    inset: 0;
    opacity: 0;
    background: radial-gradient(120px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 255, 255, 0.22), transparent 65%);
    transition: opacity 200ms var(--ease);
    pointer-events: none;
  }
  .btn:hover::before { opacity: 1; }
  .btn:active { transform: translateY(1px) scale(0.99); }
  .btn-primary {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
    box-shadow: 0 12px 28px -14px rgba(82, 209, 172, 0.55);
  }
  .btn-primary:hover {
    background: var(--accent-bright);
    border-color: var(--accent-bright);
    transform: translateY(-1px);
  }
  .btn-ghost {
    background: rgba(9, 20, 37, 0.72);
    color: var(--ink);
    border-color: var(--line-strong);
  }
  .btn-ghost:hover {
    border-color: var(--accent);
    background: rgba(14, 30, 54, 0.9);
    transform: translateY(-1px);
  }
  .btn-sm { min-height: 38px; padding: 7px 16px; font-size: 13px; }

  /* Full Hierarchical Breadcrumb Bar */
  .breadcrumb-bar {
    border-bottom: 1px solid var(--line);
    background: rgba(4, 10, 20, 0.58);
  }
  .breadcrumb {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 12px 0;
    font-size: 13px;
    color: var(--muted);
    list-style: none;
    margin: 0;
  }
  .breadcrumb a { color: var(--muted); transition: color 160ms var(--ease); }
  .breadcrumb a:hover { color: var(--accent); }
  .breadcrumb li[aria-current="page"] { color: var(--ink); font-weight: 500; }
  .crumb-sep { color: rgba(155, 178, 206, 0.5); user-select: none; }

  /* Sections & Rhythm */
  .section {
    padding: clamp(56px, 7.5vw, 104px) 0;
    border-bottom: 1px solid var(--line);
    position: relative;
  }
  .section-tight { padding: clamp(36px, 5vw, 64px) 0; }
  .section-last { border-bottom: 0; }

  .kicker {
    font-family: var(--font-body);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--accent);
    margin-bottom: 14px;
  }

  .hero-lead {
    font-size: clamp(16px, 1.35vw, 18.5px);
    color: var(--body);
    max-width: 58ch;
    line-height: 1.62;
  }

  .cta-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-top: 28px;
  }

  .meta-line {
    font-size: 13px;
    color: var(--muted);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  /* Elevated Drafting Sheet (Corner L-Ticks + Ambient Depth) */
  .sheet {
    position: relative;
    background: var(--bg-panel);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-elev);
    padding: clamp(22px, 2.8vw, 34px);
    transition: border-color 220ms var(--ease), box-shadow 220ms var(--ease), transform 220ms var(--ease);
  }
  .sheet::before, .sheet::after {
    content: "";
    position: absolute;
    width: 11px;
    height: 11px;
    border-color: var(--accent-line);
    pointer-events: none;
  }
  .sheet::before {
    top: -1px;
    left: -1px;
    border-top: 1px solid var(--accent-line);
    border-left: 1px solid var(--accent-line);
  }
  .sheet::after {
    bottom: -1px;
    right: -1px;
    border-bottom: 1px solid var(--accent-line);
    border-right: 1px solid var(--accent-line);
  }
  .sheet-hover:hover {
    border-color: var(--line-strong);
    box-shadow: var(--shadow-hover);
    transform: translateY(-2px);
  }

  /* Hairline Hero Strip (4-column KPI strip below split hero) */
  .metric-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    background: rgba(8, 19, 35, 0.72);
  }
  .metric-cell {
    padding: 24px 22px;
    border-right: 1px solid var(--line);
  }
  .metric-cell:last-child { border-right: 0; }
  .metric-val {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: clamp(22px, 2.1vw, 30px);
    font-weight: 600;
    color: var(--ink);
    line-height: 1.15;
  }
  .metric-label {
    font-size: 13px;
    color: var(--muted);
    margin-top: 6px;
    line-height: 1.4;
  }

  /* Split layouts */
  .hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
    gap: clamp(32px, 4.5vw, 64px);
    align-items: center;
  }
  .split-2 {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: clamp(28px, 4vw, 56px);
    align-items: start;
  }
  .split-asymmetric {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.65fr);
    gap: clamp(24px, 3vw, 40px);
    align-items: stretch;
  }

  /* 3D Pop-Off Isometric Architectural Schematic Stage */
  .iso-wrapper {
    position: relative;
    min-height: 430px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px 0 8px;
  }
  .iso-stage {
    width: 100%;
    max-width: 470px;
    height: 360px;
    perspective: 1400px;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }
  .iso-stack {
    position: relative;
    width: 310px;
    height: 220px;
    transform-style: preserve-3d;
    transform:
      rotateX(calc(56deg + var(--tilt-y, 0deg)))
      rotateZ(calc(-35deg + var(--tilt-x, 0deg)));
    transition: transform 280ms var(--ease);
    will-change: transform;
  }
  .iso-plane {
    position: absolute;
    inset: 0;
    border: 1px solid rgba(176, 206, 238, 0.34);
    background: rgba(7, 17, 32, 0.86);
    box-shadow: 0 22px 45px -18px rgba(0, 0, 0, 0.82);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    transform: translateZ(calc(var(--plane-z, 0px) + var(--explode, 0px) * var(--plane-idx, 0)));
    transition: transform 360ms var(--ease), border-color 240ms var(--ease), background-color 240ms var(--ease), box-shadow 240ms var(--ease);
    cursor: pointer;
    backface-visibility: visible;
  }
  .iso-plane[data-idx="0"] { --plane-z: -48px; --plane-idx: -26; }
  .iso-plane[data-idx="1"] { --plane-z: -12px; --plane-idx: 2; }
  .iso-plane[data-idx="2"] { --plane-z: 24px;  --plane-idx: 30; }
  .iso-plane[data-idx="3"] { --plane-z: 60px;  --plane-idx: 58; border-color: rgba(82, 209, 172, 0.56); }

  .iso-plane.active {
    border-color: var(--accent);
    background: rgba(11, 29, 48, 0.96);
    box-shadow: 0 0 0 1px rgba(82, 209, 172, 0.45), 0 30px 60px -20px rgba(0, 0, 0, 0.95);
    transform: translateZ(calc(var(--plane-z, 0px) + var(--explode, 0px) * var(--plane-idx, 0) + 26px));
  }
  .iso-plane.dimmed { opacity: 0.44; }
  .iso-plane-title {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    color: var(--accent);
    letter-spacing: 0.02em;
  }
  .iso-plane-sub {
    font-family: var(--font-display);
    font-size: 13px;
    font-weight: 700;
    color: var(--ink);
  }
  .iso-plane-svg {
    width: 100%;
    height: 116px;
    display: block;
    color: rgba(176, 206, 238, 0.85);
  }
  .iso-axis-line {
    position: absolute;
    width: 1px;
    height: 220px;
    background: repeating-linear-gradient(to bottom, rgba(82, 209, 172, 0.4) 0 4px, transparent 4px 8px);
    transform: rotateX(-90deg) translateZ(0);
    pointer-events: none;
  }

  /* Interactive Plane Selector Tabs */
  .seg-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 5px;
    background: rgba(8, 19, 35, 0.92);
    border: 1px solid var(--line);
    border-radius: 2px;
  }
  .seg-btn {
    background: transparent;
    color: var(--muted);
    border: 1px solid transparent;
    font-family: var(--font-body);
    font-size: 13px;
    font-weight: 500;
    padding: 8px 13px;
    min-height: 40px;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    border-radius: 2px;
    transition: background-color 160ms var(--ease), color 160ms var(--ease), border-color 160ms var(--ease);
  }
  .seg-btn:hover { color: var(--ink); }
  .seg-btn.active {
    background: var(--accent-soft);
    color: var(--ink);
    border-color: var(--accent-line);
    font-weight: 600;
  }

  /* Editorial Numbered Chapter List */
  .chapter-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0;
    border-top: 1px solid var(--line);
    border-left: 1px solid var(--line);
  }
  .chapter-item {
    padding: clamp(24px, 3vw, 36px);
    border-right: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    background: rgba(8, 19, 35, 0.56);
    transition: background-color 200ms var(--ease);
  }
  .chapter-item:hover { background: rgba(11, 25, 45, 0.88); }
  .chapter-num {
    font-family: var(--font-mono);
    font-size: 13px;
    color: var(--accent);
    margin-bottom: 10px;
    display: block;
  }
  .chapter-item h3 {
    font-size: 19px;
    line-height: 1.25;
    margin-bottom: 10px;
  }
  .chapter-item p {
    font-size: 15px;
    color: var(--body);
    line-height: 1.58;
  }
  .chapter-proof {
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
    font-size: 13.5px;
    color: var(--muted);
    line-height: 1.52;
  }

  /* Precision Range Sliders for Interactive Demos & Affiliate Calculator */
  .draft-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 4px;
    background: rgba(176, 206, 238, 0.22);
    outline: none;
    margin: 12px 0 4px;
    cursor: pointer;
  }
  .draft-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 20px;
    height: 20px;
    background: var(--accent);
    border: 2px solid var(--bg);
    box-shadow: 0 0 0 1px var(--accent);
    border-radius: 2px;
    cursor: grab;
    transition: transform 140ms var(--ease);
  }
  .draft-slider::-webkit-slider-thumb:hover { transform: scale(1.1); }
  .draft-slider::-moz-range-thumb {
    width: 20px;
    height: 20px;
    background: var(--accent);
    border: 2px solid var(--bg);
    box-shadow: 0 0 0 1px var(--accent);
    border-radius: 2px;
    cursor: grab;
  }

  /* Output Metric Tiles inside Interactive Sheets (Single Elevation) */
  .readout-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
    margin-top: 18px;
  }
  .readout-cell {
    background: rgba(4, 10, 20, 0.88);
    padding: 16px 18px;
  }
  .readout-label { font-size: 12.5px; color: var(--muted); margin-bottom: 4px; }
  .readout-num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: clamp(20px, 2vw, 26px);
    font-weight: 600;
    color: var(--ink);
  }
  .readout-num.accent { color: var(--accent); }
  .readout-sub { font-size: 12px; color: var(--muted); margin-top: 4px; }

  /* Blueprint Progress Ruler Bar */
  .ruler-bar-wrap {
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .ruler-bar-track {
    height: 8px;
    background: rgba(176, 206, 238, 0.14);
    position: relative;
    overflow: hidden;
    margin-top: 8px;
  }
  .ruler-bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #2D8A70, var(--accent-bright));
    transform-origin: left center;
    transition: transform 220ms var(--ease);
  }

  /* Tables */
  .table-scroll {
    overflow-x: auto;
    border: 1px solid var(--line);
    background: var(--bg-panel);
    box-shadow: var(--shadow-elev);
  }
  table.bp-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
    min-width: 680px;
  }
  .bp-table th {
    text-align: left;
    font-family: var(--font-display);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--muted);
    padding: 14px 16px;
    background: rgba(4, 10, 20, 0.72);
    border-bottom: 1px solid var(--line-strong);
    white-space: nowrap;
  }
  .bp-table td {
    padding: 15px 16px;
    color: var(--body);
    border-bottom: 1px solid var(--line);
    vertical-align: top;
    line-height: 1.5;
  }
  .bp-table tbody tr:last-child td { border-bottom: 0; }
  .bp-table tbody tr:hover td { background: rgba(82, 209, 172, 0.04); }
  .bp-table td strong { color: var(--ink); font-weight: 600; }

  /* Documentation Hub Layout */
  .docs-layout {
    display: grid;
    grid-template-columns: 270px minmax(0, 1fr);
    gap: clamp(28px, 4vw, 56px);
    align-items: start;
  }
  .docs-article-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
    gap: clamp(28px, 4vw, 56px);
    align-items: start;
  }
  .docs-aside {
    position: sticky;
    top: 88px;
    border-top: 1px solid var(--line-strong);
    padding-top: 16px;
  }
  .docs-nav-group { margin-bottom: 20px; }
  .docs-nav-heading {
    font-size: 12px;
    font-weight: 700;
    color: var(--muted);
    margin-bottom: 8px;
  }
  .docs-nav-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
  .docs-nav-list a {
    display: block;
    font-size: 13.5px;
    color: var(--body);
    padding: 5px 0;
    border-bottom: 1px solid transparent;
    transition: color 160ms var(--ease);
  }
  .docs-nav-list a:hover, .docs-nav-list a[aria-current="page"] { color: var(--accent); }

  .doc-card-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .doc-card {
    background: var(--bg-panel);
    padding: 24px 26px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 14px;
    transition: background-color 180ms var(--ease);
  }
  .doc-card:hover { background: rgba(13, 28, 50, 0.96); }
  .doc-card h3 { font-size: 18px; line-height: 1.28; }
  .doc-card p { font-size: 14.5px; color: var(--body); line-height: 1.55; }
  .doc-prose section {
    padding: 28px 0;
    border-bottom: 1px solid var(--line);
    scroll-margin-top: 88px;
  }
  .doc-prose section:last-child { border-bottom: 0; }
  .doc-prose h2 {
    font-size: clamp(20px, 2.2vw, 26px);
    margin-bottom: 12px;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .anchor-link {
    font-family: var(--font-mono);
    font-size: 14px;
    color: var(--muted);
    opacity: 0.55;
    transition: opacity 150ms var(--ease), color 150ms var(--ease);
  }
  .doc-prose h2:hover .anchor-link { opacity: 1; color: var(--accent); }
  .doc-prose p { font-size: 16px; line-height: 1.72; max-width: 72ch; color: var(--body); }
  .doc-prose ul {
    margin: 14px 0 0;
    padding-left: 20px;
    color: var(--body);
    display: grid;
    gap: 8px;
    max-width: 70ch;
  }
  .doc-code {
    margin-top: 16px;
    padding: 16px 18px;
    background: #030710;
    border: 1px solid var(--line-strong);
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 1.65;
    color: #DDF7EE;
    overflow-x: auto;
    white-space: pre;
  }

  /* Forms */
  .form-field { margin-bottom: 18px; }
  .form-label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    font-size: 13.5px;
    font-weight: 500;
    color: var(--ink);
    margin-bottom: 6px;
  }
  .form-input, .form-select, .form-textarea {
    width: 100%;
    min-height: 44px;
    padding: 10px 14px;
    background: rgba(4, 10, 20, 0.92);
    border: 1px solid var(--line-strong);
    color: var(--ink);
    font-family: var(--font-body);
    font-size: 14.5px;
    border-radius: 2px;
    transition: border-color 160ms var(--ease);
  }
  .form-textarea { min-height: 128px; resize: vertical; }
  .form-input:focus, .form-select:focus, .form-textarea:focus {
    border-color: var(--accent);
    outline: none;
  }
  .alert-box {
    display: none;
    margin-top: 14px;
    padding: 12px 14px;
    font-size: 13.5px;
    border: 1px solid transparent;
  }
  .alert-box.err { display: none; border-color: rgba(240, 128, 128, 0.5); background: rgba(240, 128, 128, 0.08); color: #FFD1D1; }
  .alert-box.ok { display: none; border-color: var(--accent-line); background: var(--accent-soft); color: #DDF8EF; }

  /* FAQ Accordion */
  .faq-list { border-top: 1px solid var(--line-strong); }
  .faq-item { border-bottom: 1px solid var(--line); }
  .faq-item summary {
    list-style: none;
    cursor: pointer;
    padding: 20px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    font-family: var(--font-display);
    font-size: 17px;
    font-weight: 600;
    color: var(--ink);
    transition: color 160ms var(--ease);
  }
  .faq-item summary::-webkit-details-marker { display: none; }
  .faq-item summary:hover { color: var(--accent); }
  .faq-toggle {
    font-family: var(--font-mono);
    font-size: 18px;
    color: var(--accent);
    flex-shrink: 0;
    transition: transform 200ms var(--ease);
  }
  .faq-item[open] .faq-toggle { transform: rotate(45deg); }
  .faq-body {
    padding: 0 0 22px;
    max-width: 72ch;
    font-size: 15.5px;
    color: var(--body);
    line-height: 1.68;
  }

  /* Onboarding Steps */
  .steps-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .step-card {
    background: var(--bg-panel);
    padding: 24px 22px;
  }
  .step-num {
    font-family: var(--font-mono);
    font-size: 13px;
    color: var(--accent);
    margin-bottom: 12px;
    display: block;
  }
  .step-card h3 { font-size: 17px; margin-bottom: 8px; }
  .step-card p { font-size: 14px; color: var(--body); line-height: 1.55; }

  /* Pricing Columns */
  .pricing-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
    align-items: stretch;
  }
  .price-num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: clamp(36px, 4vw, 52px);
    font-weight: 600;
    color: var(--ink);
    line-height: 1;
  }
  .check-list {
    list-style: none;
    padding: 0;
    margin: 22px 0 0;
    display: grid;
    gap: 11px;
    font-size: 14.5px;
    color: var(--body);
  }
  .check-list li {
    padding-left: 18px;
    position: relative;
  }
  .check-list li::before {
    content: "+";
    font-family: var(--font-mono);
    color: var(--accent);
    position: absolute;
    left: 0;
    top: 0;
  }

  /* Quiet Footer */
  .site-footer {
    border-top: 1px solid var(--line);
    background: rgba(3, 7, 15, 0.94);
    padding: 56px 0 40px;
    position: relative;
    z-index: 2;
  }
  .footer-grid {
    display: grid;
    grid-template-columns: 1.4fr repeat(3, minmax(0, 1fr));
    gap: 36px;
  }
  .footer-heading {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--ink);
    margin-bottom: 12px;
  }
  .footer-links { list-style: none; padding: 0; margin: 0; display: grid; gap: 9px; font-size: 13.5px; color: var(--muted); }
  .footer-links a:hover { color: var(--accent); }
  .footer-bottom {
    margin-top: 40px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 14px;
    font-size: 12.5px;
    color: var(--muted);
  }

  /* Scroll Reveal Choreography (opacity + translateY only) */
  [data-reveal] {
    opacity: 0;
    transform: translateY(18px);
    transition: opacity 560ms var(--ease), transform 560ms var(--ease);
  }
  [data-reveal].in { opacity: 1; transform: translateY(0); }

  /* Responsive Breakpoints */
  @media (max-width: 1024px) {
    .hero-grid, .split-2, .split-asymmetric, .docs-layout, .docs-article-layout, .pricing-grid {
      grid-template-columns: 1fr;
    }
    .docs-aside { position: static; }
    .steps-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .metric-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .metric-cell:nth-child(2) { border-right: 0; }
    .metric-cell:nth-child(1), .metric-cell:nth-child(2) { border-bottom: 1px solid var(--line); }
  }
  @media (max-width: 780px) {
    .site-nav, .header-cta { display: none; }
    .mobile-menu-btn { display: inline-flex; }
    .chapter-grid, .doc-card-list, .steps-grid, .readout-grid, .footer-grid {
      grid-template-columns: 1fr;
    }
    .iso-stage { height: 290px; }
    .iso-stack { width: 250px; height: 185px; }
    .iso-plane-svg { height: 84px; }
  }

  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    [data-reveal] { opacity: 1; transform: none; transition: none; }
    .iso-stack, .iso-plane, .btn, .scroll-rail-fill { transition: none !important; }
    .iso-plane { transform: translateZ(var(--plane-z, 0px)) !important; }
  }
`;
