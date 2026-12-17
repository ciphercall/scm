import React from "react";
import { Link } from "react-router-dom";
import LoginForm from "./common/login-form";
import useDarkMode from "@/hooks/useDarkMode";
import { Icon } from "@iconify/react";

// image import
import LogoWhite from "@/assets/images/logo/logoB.jpg";
import Logo from "@/assets/images/logo/logoW.jpg";

const login = () => {
  const [isDark] = useDarkMode();

  return (
    <div className="loginwrapper">
      <style>{`
        /* ===== Left animation block (Supply Chain) ===== */
        .scm-card {
          position: relative;
          margin-top: 20px;
          padding: 18px 16px 14px;
          border-radius: 18px;
          overflow: hidden;
          border: 1px solid rgba(52, 211, 153, 0.24);
          max-width: 460px;
          background:
            radial-gradient(110px 110px at 10% 88%, rgba(34,197,94,.14), transparent 62%),
            radial-gradient(140px 140px at 90% 12%, rgba(34,211,238,.14), transparent 62%),
            linear-gradient(140deg, rgba(2,8,23,.86), rgba(15,23,42,.70));
          backdrop-filter: blur(2px);
        }

        .scm-noise {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background-image: radial-gradient(rgba(255,255,255,.06) 0.7px, transparent 0.7px);
          background-size: 3px 3px;
          opacity: .07;
        }

        .scm-stage {
          position: relative;
          width: 100%;
          height: 200px;
        }

        /* P core wrapper */
        .p-core-wrap {
          position: absolute;
          left: 50%;
          top: 48%;
          transform: translate(-50%, -50%);
          width: 128px;
          height: 128px;
          border-radius: 999px;
          display: grid;
          place-items: center;
        }

        .p-core-wrap::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: 999px;
          border: 3px solid rgba(45, 212, 191, .82);
          box-shadow:
            0 0 0 8px rgba(52, 211, 153, .08),
            0 0 20px rgba(45,212,191,.26);
          animation: ringPulse 2.6s ease-in-out infinite;
        }

        .p-core-wrap::after {
          content: "";
          position: absolute;
          inset: -10px;
          border-radius: 999px;
          border: 1px dashed rgba(103,232,249,.5);
          animation: slowSpin 9s linear infinite;
        }

        /* ===== Stylish P ===== */
        .p-core-stack {
          position: relative;
          width: 100px;
          height: 100px;
          display: grid;
          place-items: center;
          z-index: 2;
        }

        .p-core {
          position: absolute;
          font-size: 74px;
          line-height: 1;
          font-weight: 900;
          font-family: "Poppins", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
          user-select: none;
        }

        .p-core-back {
          color: transparent;
          -webkit-text-stroke: 2px rgba(103, 232, 249, 0.75);
          text-shadow:
            0 0 10px rgba(34, 211, 238, 0.35),
            0 0 20px rgba(34, 211, 238, 0.2);
          transform: translateY(1px);
        }

        .p-core-main {
          background: linear-gradient(
            135deg,
            #d1fae5 0%,
            #86efac 24%,
            #22c55e 50%,
            #14b8a6 76%,
            #67e8f9 100%
          );
          background-size: 220% 220%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          text-shadow:
            0 0 10px rgba(34, 197, 94, 0.35),
            0 0 22px rgba(20, 184, 166, 0.25);
          animation:
            pBob 2.2s ease-in-out infinite,
            pGradient 4.5s linear infinite,
            pGlow 2.8s ease-in-out infinite;
        }

        .p-core-accent {
          position: absolute;
          width: 9px;
          height: 9px;
          right: 10px;
          top: 8px;
          border-radius: 999px;
          background: radial-gradient(circle, #ecfeff 0%, #67e8f9 45%, #14b8a6 100%);
          box-shadow: 0 0 8px rgba(103, 232, 249, 0.75);
          animation: twinkle 1.6s ease-in-out infinite;
        }

        /* Orbit nodes */
        .orbit {
          position: absolute;
          left: 50%;
          top: 48%;
          width: 182px;
          height: 182px;
          transform: translate(-50%, -50%);
          border-radius: 999px;
          pointer-events: none;
          animation: orbitSpin 10s linear infinite;
        }

        .node {
          position: absolute;
          width: 24px;
          height: 24px;
          border-radius: 999px;
          display: grid;
          place-items: center;
          font-size: 12px;
          color: #001b1a;
          background: linear-gradient(135deg, #67e8f9, #34d399);
          box-shadow: 0 0 8px rgba(52,211,153,.35);
        }

        .node.n1 { top: -6px; left: 50%; transform: translateX(-50%); }
        .node.n2 { right: -6px; top: 50%; transform: translateY(-50%); }
        .node.n3 { bottom: -6px; left: 50%; transform: translateX(-50%); }
        .node.n4 { left: -6px; top: 50%; transform: translateY(-50%); }

        /* Flow line */
        .flow-wrap {
          position: absolute;
          left: 12%;
          right: 12%;
          bottom: 10px;
          height: 18px;
          border-radius: 999px;
          background: linear-gradient(
            90deg,
            rgba(34,197,94,.18),
            rgba(34,211,238,.12),
            rgba(59,130,246,.18)
          );
          overflow: hidden;
        }

        .flow-track {
          position: absolute;
          inset: 0;
          opacity: .58;
          background-image: repeating-linear-gradient(
            90deg,
            rgba(255,255,255,.30) 0px,
            rgba(255,255,255,.30) 8px,
            transparent 8px,
            transparent 16px
          );
          animation: flowMove 1.5s linear infinite;
        }

        .flow-dot {
          position: absolute;
          top: 50%;
          width: 11px;
          height: 11px;
          border-radius: 999px;
          transform: translateY(-50%);
          background: #22c55e;
          box-shadow: 0 0 10px rgba(34,197,94,.75);
          animation: courier 3.2s ease-in-out infinite;
        }

        .flow-dot.d2 {
          background: #22d3ee;
          animation-delay: .9s;
        }

        /* keyframes */
        @keyframes ringPulse {
          0%, 100% { transform: scale(1); opacity: .95; }
          50% { transform: scale(1.05); opacity: .78; }
        }

        @keyframes slowSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes pBob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3px); }
        }

        @keyframes pGradient {
          0%   { background-position: 0% 50%; }
          50%  { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        @keyframes pGlow {
          0%, 100% {
            filter: drop-shadow(0 0 3px rgba(34, 197, 94, 0.45));
          }
          50% {
            filter: drop-shadow(0 0 10px rgba(34, 211, 238, 0.55));
          }
        }

        @keyframes twinkle {
          0%, 100% { opacity: 0.65; transform: scale(0.9); }
          50%      { opacity: 1;    transform: scale(1.2); }
        }

        @keyframes orbitSpin {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to { transform: translate(-50%, -50%) rotate(360deg); }
        }

        @keyframes flowMove {
          from { transform: translateX(0); }
          to { transform: translateX(16px); }
        }

        @keyframes courier {
          0% { left: -8%; opacity: 0; }
          10% { opacity: 1; }
          50% { left: 50%; opacity: 1; }
          90% { opacity: 1; }
          100% { left: 108%; opacity: 0; }
        }

        @media (max-width: 1200px) {
          .scm-card { max-width: 410px; }
          .scm-stage { height: 180px; }
          .p-core-wrap { width: 112px; height: 112px; }
          .p-core { font-size: 64px; }
          .orbit { width: 164px; height: 164px; }
        }
      `}</style>

      <div className="lg-inner-column">
        {/* LEFT */}
        <div className="left-column relative z-[1]">
          <div className="max-w-[560px] pt-20 ltr:pl-20 rtl:pr-20">
            <Link to="/">
              <img src={isDark ? LogoWhite : Logo} alt="" className="mb-10" />
            </Link>

            <h4>
              Start where you are. Use what you have.
              <span className="font-bold text-slate-900 dark:text-slate-100">
                Do what you can.
              </span>
            </h4>

            {/* Supply-chain animation block */}
            <div className="scm-card">
              <div className="scm-noise" />

              <div className="scm-stage">
                <div className="p-core-wrap">
                  <div className="p-core-stack">
                    <span className="p-core p-core-back">P</span>
                    <span className="p-core p-core-main">P</span>
                    <span className="p-core-accent" />
                  </div>
                </div>

                <div className="orbit">
                  <span className="node n1">🏬</span>
                  <span className="node n2">📦</span>
                  <span className="node n3">🚚</span>
                  <span className="node n4">🛒</span>
                </div>

                <div className="flow-wrap">
                  <div className="flow-track" />
                  <span className="flow-dot d1" />
                  <span className="flow-dot d2" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT */}
        <div className="right-column relative">
          <div className="inner-content flex h-full flex-col bg-white dark:bg-slate-800">
            <div className="auth-box flex h-full flex-col justify-center">
              <div className="mobile-logo mb-6 block text-center lg:hidden">
                <Link to="/">
                  <img
                    src={isDark ? LogoWhite : Logo}
                    alt=""
                    className="mx-auto"
                  />
                </Link>
              </div>

              <div className="mb-4 text-center 2xl:mb-10">
                <div className="mb-3 flex justify-center">
                  <div className="rounded-full bg-emerald-500/10 p-3">
                    <Icon
                      icon="mdi:warehouse"
                      className="h-10 w-10 text-emerald-500 dark:text-emerald-300"
                    />
                  </div>
                </div>

                <h4 className="text-pink-700">Welcome To</h4>
                <h3 className="text-pink-600">
                  Supply Chain Management System
                </h3>
                <div className="text-base text-slate-400">
                  Sign in to your account to start using Supply Chain Management
                  System
                </div>
              </div>

              <LoginForm />

              <div className="relative border-b border-b-[#9AA2AF] border-opacity-[16%] pt-6">
                <div className="absolute left-1/2 top-1/2 inline-block min-w-max -translate-x-1/2 transform bg-white px-4 text-sm font-normal text-slate-500 dark:bg-slate-800 dark:text-slate-400"></div>
              </div>
            </div>

            <div className="auth-footer text-center">
              Copyright 2026, Supply Chain. All Rights Reserved.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default login;
