import React from "react";
import SideSettings from "@/components/partials/settings/SideSettings.jsx";
import ScmGrid from "@/components/partials/QuickSetting/ScmGrid.jsx";

export default function QuickSetting() {
  return (
    <SideSettings
      className="fixed top-[7%] z-[888] flex translate-y-1/2 rotate-90 transform bg-cyan-600 ltr:right-0 ltr:rounded-b ltr:md:right-[-6px] rtl:left-0 rtl:rounded-t rtl:md:left-[-6px]"
      poweredBy="quick-setting"
      width="w-[480px] md:w-[560px]"
    >
      <div className="mt-5">
        <ScmGrid />
      </div>
    </SideSettings>
  );
}
