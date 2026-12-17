import React, { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux"; // Adjust according to your state management solution
import { scmData } from "@/components/partials/QuickSetting/data/data";
import ProductSearchPanel from "@/pages/products/components/ProductSearchPanel";

export default function ScmGrid() {
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  // Retrieve permissions list from state (adjust key based on your store structure)
  const userPermissions = useSelector((state) => state.auth?.user?.permissions || []);

  // Check whether the user has the required permission string
  const hasPermission = (permissionKey) => {
    if (!permissionKey) return true; // Show items that don't specify permissions (e.g. SCM Guide)
    return userPermissions.includes(permissionKey);
  };

  // Filter items based on user permissions
  const visibleScmData = scmData.filter((item) => hasPermission(item.permission));

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Icon grid */}
      <div className="grid grid-cols-6 sm:grid-cols-6 gap-2">
        {visibleScmData.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.type === "search") {
                  searchInputRef.current?.focus();
                  return;
                }
                navigate(item.http);
              }}
              className={`${item.color} w-18 flex flex-col items-center justify-center
              gap-1 rounded-lg p-1 shadow-md
              hover:scale-105 hover:shadow-lg
              transition-all duration-200 cursor-pointer min-h-[100px]`}
            >
              {item.logo && (
                <img src={item.logo} alt={item.title} className="w-8 h-8 object-contain" />
              )}
              {!item.logo && Icon && (
                <Icon className="w-8 h-8 text-white" strokeWidth={2} />
              )}
              <span className="text-[10px] font-semibold text-white text-center leading-tight px-0.5">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Full search + results panel — fills remaining space */}
      <div style={{ minHeight: "400px" }} className="flex-1">
        <ProductSearchPanel ref={searchInputRef} />
      </div>
    </div>
  );
}