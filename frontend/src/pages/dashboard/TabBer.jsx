import { useEffect, useRef, useState, useCallback } from "react";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import permissions from "@/constant/permissions";
import { useGlobalStore } from "@/store/globalStore.js";
import { TAB_THEME } from "@/pages/dashboard/tabThemes.js";



const TAB_PERMISSIONS = {
  "overview-dashboard": permissions.dashboardHub?.tabOverview,
  "procurement-receiving-dashboard": permissions.dashboardHub?.tabProcurement,
  "inventory-stock-dashboard": permissions.dashboardHub?.tabInventory,
  "quarantine-dashboard": permissions.dashboardHub?.tabRecovery,
  "production-dashboard": permissions.dashboardHub?.tabProduction,
  "accounts-dashboard": permissions.dashboardHub?.tabAccounts,
};

const ALL_CATEGORIES = [
  { label: "Overview", value: "overview-dashboard", icon: "📊" },
  { label: "Procurement & Receiving", value: "procurement-receiving-dashboard", icon: "📦" },
  { label: "Inventory & Stock", value: "inventory-stock-dashboard", icon: "🏬" },
  { label: "Recheck", value: "quarantine-dashboard", icon: "🚧" },
  { label: "Production", value: "production-dashboard", icon: "🏭", },
  { label: "Accounts", value: "accounts-dashboard", icon: "💰" },
];

// ── animated water canvas ────────────────────────────────────────────────────
function WaterCanvas({ color }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const tRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    };

    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      tRef.current += 0.022;

      const t = tRef.current;
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      ctx.beginPath();
      ctx.moveTo(0, h);

      for (let x = 0; x <= w; x += 2) {
        const y =
          h * 0.52 +
          Math.sin((x / w) * Math.PI * 2.4 + t * 0.8) * h * 0.13 +
          Math.sin((x / w) * Math.PI * 1.2 + t * 0.5) * h * 0.07;

        ctx.lineTo(x, y);
      }

      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, h);

      for (let x = 0; x <= w; x += 2) {
        const y =
          h * 0.62 +
          Math.sin((x / w) * Math.PI * 2.8 + t * 1.4 + 1.2) * h * 0.11 +
          Math.cos((x / w) * Math.PI * 1.6 + t * 0.9) * h * 0.06;

        ctx.lineTo(x, y);
      }

      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fill();

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }

      ro.disconnect();
    };
  }, [color]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full rounded-lg"
    />
  );
}

// ── per-tab item ─────────────────────────────────────────────────────────────
function TabItem({ cat, isActive, tabRef, onActivate, perm }) {
  const [ripples, setRipples] = useState([]);

  const addRipple = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();

    const id = Date.now() + Math.random();

    setRipples((p) => [
      ...p,
      {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        id,
      },
    ]);

    setTimeout(() => {
      setRipples((p) => p.filter((r) => r.id !== id));
    }, 600);
  };

  const button = (
    <li
      ref={tabRef}
      className="relative text-center"
      style={{
        zIndex: 1,
        flex: "0 0 auto",
      }}
    >
      <button
        role="tab"
        type="button"
        aria-selected={isActive}
        onClick={(e) => {
          addRipple(e);
          onActivate(cat.value);
        }}
        title={cat.label}
        className={`relative flex min-h-[32px] w-full cursor-pointer select-none items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-lg border-0 px-4 py-1.5 text-sm font-medium transition-all duration-200 ${
          isActive
            ? "text-white drop-shadow-sm"
            : "text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-white"
        }`}
      >
        {ripples.map((r) => (
          <span
            key={r.id}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full bg-white/30"
            style={{
              left: r.x,
              top: r.y,
              width: 8,
              height: 8,
              transform: "translate(-50%,-50%) scale(0)",
              animation: "tabRipple 0.6s ease-out forwards",
            }}
          />
        ))}

        <span
          className={`text-base leading-none transition-transform duration-300 ${
            isActive ? "scale-110" : "scale-100"
          }`}
        >
          {cat.icon}
        </span>

        <span className="hidden sm:inline">{cat.label}</span>

        {isActive && (
          <span
            aria-hidden="true"
            className="absolute bottom-0.5 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-white/60"
          />
        )}
      </button>
    </li>
  );

  if (!perm) return button;

  return (
    <Renderer key={cat.value} permissions={[perm]}>
      {button}
    </Renderer>
  );
}

// ── scroll behavior hook ─────────────────────────────────────────────────────
function useScrollBehavior(maxPx = 120, scrollRef = null) {
  const [ratio, setRatio] = useState(0);
  const [visible, setVisible] = useState(true);

  const lastY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    const target = scrollRef?.current ?? window;

    const getY = () => (target === window ? window.scrollY : target.scrollTop);

    const onScroll = () => {
      if (ticking.current) return;

      ticking.current = true;

      requestAnimationFrame(() => {
        const y = getY();
        const delta = y - lastY.current;

        if (delta > 2 && y > 40) {
          setVisible(false);
        } else if (delta < -2) {
          setVisible(true);
        }

        setRatio(Math.min(y / maxPx, 1));

        lastY.current = y;
        ticking.current = false;
      });
    };

    target.addEventListener("scroll", onScroll, { passive: true });

    onScroll();

    return () => {
      target.removeEventListener("scroll", onScroll);
    };
  }, [maxPx, scrollRef]);

  return { ratio, visible };
}

// ── main component ────────────────────────────────────────────────────────────
export default function TabBer({ scrollRef = null }) {
  const tabRefs = useRef([]);
  const listRef = useRef(null);

  const { setActiveTab } = useGlobalStore();

  const activeTab = useGlobalStore((state) => state.activeTab);

  const [pill, setPill] = useState({
    width: 0,
    left: 0,
  });

  const { ratio, visible } = useScrollBehavior(120, scrollRef);

  const updatePill = useCallback(() => {
    const idx = ALL_CATEGORIES.findIndex((c) => c.value === activeTab);

    const el = tabRefs.current[idx];

    if (!el) return;

    setPill({
      width: el.offsetWidth,
      left: el.offsetLeft,
    });
  }, [activeTab]);

  // NOTE: The auto-fallback-to-first-permitted-tab redirect lives in
  // index.jsx (Reports component) only, using the real permission source
  // (Redux `state.auth.user.permissions` via AuthorizationService, same as
  // Renderer.jsx). A duplicate version used to live here reading
  // `useGlobalStore((state) => state.userPermissions)`, but that field was
  // never populated on globalStore.js, so it was always a no-op. Removed to
  // avoid two competing/inconsistent implementations of the same check.

  useEffect(() => {
    updatePill();
  }, [updatePill]);

  useEffect(() => {
    window.addEventListener("resize", updatePill);

    return () => {
      window.removeEventListener("resize", updatePill);
    };
  }, [updatePill]);

  useEffect(() => {
    const idx = ALL_CATEGORIES.findIndex((c) => c.value === activeTab);

    const activeEl = tabRefs.current[idx];

    if (activeEl) {
      activeEl.scrollIntoView({
        inline: "center",
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [activeTab]);

  const theme =
    TAB_THEME[activeTab] ?? TAB_THEME["overview-dashboard"] ?? {
      pill: "from-indigo-500 to-purple-700",
      wave: "#6366f1",
      glow: "99,102,241",
    };

  const blurPx = Math.round(8 + ratio * 20);
  const sat = Math.round(130 + ratio * 70);
  const borderOp = (0.1 + ratio * 0.25).toFixed(3);
  const shadowOp = (0.04 + ratio * 0.18).toFixed(3);
  const glowOp = (0.25 + ratio * 0.35).toFixed(3);
  const scale = (1 - ratio * 0.025).toFixed(4);

  // ── dynamic gradient driven by active tab theme ──
  // Expects theme.tint = "R,G,B" (a light accent color for this tab).
  const tint = theme.tint ?? "219,234,254";

  const barGradientLight = `linear-gradient(
    135deg,
    rgba(255,255,255,0.95) 0%,
    rgba(${tint},0.35) 30%,
    rgba(${tint},0.55) 70%,
    rgba(${tint},0.85) 100%
  )`;

  const barGradientDark = `linear-gradient(
    135deg,
    rgba(31,41,55,0.92) 0%,
    rgba(${tint},0.18) 40%,
    rgba(17,24,39,0.95) 100%
  )`;

  return (
    <>
      <style>{`
        @keyframes tabRipple {
          to {
            transform: translate(-50%,-50%) scale(18);
            opacity: 0;
          }
        }

        @keyframes dropletDrift {
          0% {
            transform: translateY(0px) scale(1);
            opacity: 0.5;
          }

          50% {
            transform: translateY(-5px) scale(1.3);
            opacity: 0.9;
          }

          100% {
            transform: translateY(2px) scale(0.85);
            opacity: 0.3;
          }
        }

        .tabber-surface {
          background: var(--tabber-bg-light);
          border: 1px solid rgba(255,255,255,var(--tabber-border));
        }

        .dark .tabber-surface {
          background: var(--tabber-bg-dark);
          border: 1px solid rgba(255,255,255,0.06);
        }
      `}</style>

      <div
        className="fixed left-1/2 top-[60px] z-[888] md:top-[90px]"
        style={{
          opacity: visible ? 1 : 0,
          pointerEvents: visible ? "auto" : "none",
          transform: visible
            ? `translateX(-50%) translateY(0px) scale(${scale})`
            : `translateX(-50%) translateY(-24px) scale(${(
                parseFloat(scale) - 0.02
              ).toFixed(4)})`,
          transition: visible
            ? "opacity 0.38s cubic-bezier(0.34,1.56,0.64,1), transform 0.38s cubic-bezier(0.34,1.56,0.64,1)"
            : "opacity 0.2s ease-in, transform 0.2s ease-in",
          transformOrigin: "top center",
          willChange: "opacity, transform",
        }}
      >
        {/* ── color glow halo ── */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-2xl transition-all duration-500"
          style={{
            background: `radial-gradient(ellipse 80% 60% at 50% 50%, rgba(${theme.glow},${glowOp}), transparent 70%)`,
            filter: `blur(${10 + ratio * 12}px)`,
          }}
        />

        {/* ── floating water droplets ── */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
          style={{
            opacity: ratio * 0.9,
            transition: "opacity 0.4s ease",
          }}
        >
          {[
            { left: "8%", top: "18%", size: 3, dur: "2.1s", delay: "0s" },
            { left: "22%", top: "55%", size: 2, dur: "2.8s", delay: "0.4s" },
            { left: "38%", top: "25%", size: 4, dur: "1.9s", delay: "0.8s" },
            { left: "55%", top: "65%", size: 2, dur: "3.2s", delay: "0.2s" },
            { left: "70%", top: "20%", size: 3, dur: "2.4s", delay: "1.1s" },
            { left: "85%", top: "50%", size: 2, dur: "2.0s", delay: "0.6s" },
            { left: "15%", top: "70%", size: 2, dur: "3.0s", delay: "1.4s" },
            { left: "92%", top: "30%", size: 3, dur: "1.7s", delay: "0.9s" },
          ].map((d, i) => (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                left: d.left,
                top: d.top,
                width: d.size,
                height: d.size,
                background:
                  "radial-gradient(circle at 35% 35%, rgba(255,255,255,0.95), rgba(255,255,255,0.3))",
                boxShadow: `0 0 ${d.size}px rgba(255,255,255,0.6)`,
                animation: `dropletDrift ${d.dur} ease-in-out ${d.delay} infinite alternate`,
              }}
            />
          ))}
        </div>

        {/* ── tab list ── */}
        <div
          ref={listRef}
          className="scrollbar-hide relative w-[300px] max-w-[95vw] overflow-x-auto rounded-xl md:w-max"
          onScroll={updatePill}
        >
          <ul
            role="tablist"
            className="tabber-surface relative flex w-full list-none flex-nowrap rounded-xl px-1.5 py-1.5"
            style={{
              "--tabber-bg-light": barGradientLight,
              "--tabber-bg-dark": barGradientDark,
              "--tabber-border": borderOp,
              backdropFilter: `blur(${blurPx}px) saturate(${sat}%) brightness(${100 + ratio * 8}%)`,
              WebkitBackdropFilter: `blur(${blurPx}px) saturate(${sat}%) brightness(${100 + ratio * 8}%)`,
              boxShadow: `0 ${4 + ratio * 12}px ${12 + ratio * 28}px rgba(0,0,0,${shadowOp})`,
              transition: "all 0.35s ease",
            }}
          >
            {/* sliding pill */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-1.5 top-1.5 overflow-hidden rounded-lg bg-gradient-to-br shadow-lg transition-all duration-300 ease-out ${theme.pill}`}
              style={{
                width: pill.width,
                left: pill.left,
                zIndex: 0,
              }}
            >
              <WaterCanvas color={theme.wave} />
            </div>

            {ALL_CATEGORIES.map((cat, idx) => (
              <TabItem
                key={cat.value}
                cat={cat}
                isActive={activeTab === cat.value}
                tabRef={(el) => {
                  tabRefs.current[idx] = el;
                }}
                onActivate={setActiveTab}
                perm={TAB_PERMISSIONS[cat.value]}
              />
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}