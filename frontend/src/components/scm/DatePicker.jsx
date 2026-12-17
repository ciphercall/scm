import Flatpickr from "react-flatpickr";
import "flatpickr/dist/flatpickr.min.css"; 
import "flatpickr/dist/themes/material_blue.css";

export default function DatePicker({
  id,
  value,
  onChange,
  placeholder = "DD/MM/YYYY",
  disabled = false,
   options = {},
}) {
  return (
    // We wrap it in a div to prevent Tailwind/Bootstrap utilities from breaking the initialization
    <div className="w-full">
      <Flatpickr
        id={id}
        value={value}
        onChange={(selectedDates, dateStr) => {
          // Send the raw YYYY-MM-DD back to your state form
          onChange(dateStr); 
        }}
        options={{
          altInput: true,
          altFormat: "d/m/Y",         // Force Display: DD/MM/YYYY
          dateFormat: "Y-m-d",        // Database Value: YYYY-MM-DD
          altInputClass: `
            w-full h-[38px]
            rounded-md
            border
            px-3
            text-sm
            bg-white
            text-slate-900
            border-slate-300
            placeholder:text-slate-400
            focus:border-green-500
            focus:outline-none

            dark:bg-slate-800
            dark:text-slate-200
            dark:border-slate-700
          `,    
          disableMobile: true, 
          ...options,        // Prevents mobile browsers from overriding flatpickr
        }}
        disabled={disabled}
        placeholder={placeholder}
      />
    </div>
  );
}