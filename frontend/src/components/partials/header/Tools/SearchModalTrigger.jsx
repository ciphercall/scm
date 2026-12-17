import { Fragment, useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";

export default function SearchModalTrigger() {
  const [activated, setActivated] = useState(false);
  const [SearchModal, setSearchModal] = useState(null);
  const [openOnMount, setOpenOnMount] = useState(false);

  useEffect(() => {
    if (!activated || SearchModal) {
      return undefined;
    }

    let active = true;

    import("./SearchModal")
      .then((module) => {
        if (active) {
          setSearchModal(() => module.default);
        }
      })
      .catch(() => {
        if (active) {
          setActivated(false);
          setOpenOnMount(false);
        }
      });

    return () => {
      active = false;
    };
  }, [activated, SearchModal]);

  const handleOpen = () => {
    setOpenOnMount(true);
    setActivated(true);
  };

  if (!SearchModal) {
    return (
      <div>
        <button
          type="button"
          className="flex items-center xl:text-sm text-lg xl:text-slate-400 text-slate-800 dark:text-slate-300 px-1 space-x-3 rtl:space-x-reverse"
          onClick={handleOpen}
        >
          <Icon icon="heroicons-outline:search" />
          <span className="xl:inline-block hidden">Search / Verify... </span>
        </button>
      </div>
    );
  }

  return (
    <SearchModal
      initialOpen={openOnMount}
      onInitialOpenHandled={() => setOpenOnMount(false)}
    />
  );
}
