import React from "react";
import useWidth from "@/hooks/useWidth";
import SideSettings from "@/components/partials/settings/SideSettings.jsx";
import DefaultSettingInformation from "@/components/partials/settings/DefaultSettingInformation.jsx";

const Setings = () => {
  const { width, breakpoints } = useWidth();

  return (
    <div>
      <SideSettings
        className="fixed top-1/2 z-[888] flex translate-y-1/2 rotate-90 transform bg-slate-800 text-slate-50 dark:bg-slate-700 dark:text-slate-300 ltr:right-0 ltr:rounded-b ltr:md:right-[-8px] rtl:left-0 rtl:rounded-t rtl:md:left-[-8px]"
        poweredBy="default-setting"
        width="w-[300px] md:w-[400px]"
      >
        <DefaultSettingInformation width={width} breakpoints={breakpoints} />
      </SideSettings>
    </div>
  );
};

export default Setings;
