import Skin from "@/components/partials/settings/Tools/Skin.jsx";
import Theme from "@/components/partials/settings/Tools/Theme.jsx";
import Semidark from "@/components/partials/settings/Tools/Semidark.jsx";
import RtlSwicth from "@/components/partials/settings/Tools/Rtl.jsx";
import ContentWidth from "@/components/partials/settings/Tools/ContentWidth.jsx";
import Menulayout from "@/components/partials/settings/Tools/Menulayout.jsx";
import MenuClose from "@/components/partials/settings/Tools/MenuClose.jsx";
import MenuHidden from "@/components/partials/settings/Tools/MenuHidden.jsx";
import NavbarType from "@/components/partials/settings/Tools/NavbarType.jsx";
import FooType from "@/components/partials/settings/Tools/FooterType.jsx";

export default function DefaultSettingInformation({ width, breakpoints }) {
  return (
    <>
      <div className="space-y-4">
        <Skin />
        <Theme />
        <Semidark />
        <hr className="-mx-6 border-slate-200 dark:border-slate-700" />

        <div>
          <RtlSwicth />
        </div>
        <hr className="-mx-6 border-slate-200 dark:border-slate-700" />
        <ContentWidth />
        {width >= breakpoints.xl && <Menulayout />}

        <div className="pt-4">
          <MenuClose />
        </div>
        <div className="pt-2">
          <MenuHidden />
        </div>
        <hr className="-mx-6 border-slate-200 dark:border-slate-700" />
        <NavbarType />
        <FooType />
      </div>
    </>
  );
}
