import React, { useEffect, useState } from "react";
import useFooterType from "@/hooks/useFooterType";
import ServiceBase from "@/services/ServiceBase";

const APP_VERSION =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_APP_VERSION) ||
  "1.0.0";
const APP_BUILD =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_APP_BUILD) ||
  "0";
const APP_BUILT_AT =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_APP_BUILT_AT) ||
  "dev";
const APP_GIT_SHA =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_APP_GIT_SHA) ||
  "unknown";

function shortSha(sha) {
  if (!sha || sha === "unknown") {
    return "—";
  }
  const trimmed = String(sha).trim();
  if (!/^[0-9a-f]{7,40}$/i.test(trimmed)) {
    return "—";
  }
  return trimmed.slice(0, 7).toLowerCase();
}

const Footer = ({ className = "custom-class" }) => {
  const [footerType] = useFooterType();
  const [backendSha, setBackendSha] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const client = new ServiceBase();

    client
      .rawGet(`${client.baseURL}/api/v2/build-info`)
      .then((response) => {
        if (cancelled) {
          return;
        }
        setBackendSha(response?.data?.data?.backendSha || null);
      })
      .catch(() => {
        if (!cancelled) {
          setBackendSha(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const footerclassName = () => {
    switch (footerType) {
      case "sticky":
        return "sticky bottom-0 z-[999]";
      case "static":
        return "static";
      case "hidden":
        return "hidden";
    }
  };

  const frontendShort = shortSha(APP_GIT_SHA);
  const backendShort = shortSha(backendSha);

  return (
    <footer className={className + " " + footerclassName()}>
      <div className="site-footer px-6 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 py-4">
        <div className="grid md:grid-cols-3 grid-cols-1 md:gap-5 items-center">
          <div className="text-center ltr:md:text-start rtl:md:text-right text-sm">
            COPYRIGHT &copy; 2026 SCM IT, All rights Reserved
          </div>
          <div className="text-center text-sm font-semibold tracking-wide text-slate-600 dark:text-slate-200">
            <div>
              v{APP_VERSION} (build {APP_BUILD} · {APP_BUILT_AT})
            </div>
            <div className="mt-1 text-xs font-mono font-normal tracking-normal text-slate-500 dark:text-slate-400">
              <span title={frontendShort === "—" ? "" : String(APP_GIT_SHA)}>
                FE {frontendShort}
              </span>
              {" · "}
              <span title={backendShort === "—" ? "" : String(backendSha)}>
                BE {backendShort}
              </span>
            </div>
          </div>
          <div className="ltr:md:text-right rtl:md:text-end text-center text-sm">
            Devoloped by{" "}
            <a
              href="https://ciphercall.dev/"
              target="_blank"
              className="text-primary-500 font-semibold"
              rel="noreferrer"
            >
              Tanvir Shibli & Team
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
