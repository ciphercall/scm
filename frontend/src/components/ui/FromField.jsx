import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
// import Select from "react-select";
import { toDateInputValue } from "@/utils/dateOnly";
import { Switch } from "@headlessui/react";
import { components } from "react-select";
import Select, { components as reactSelectComponents } from "react-select";
import Creatable from "react-select/creatable";
import { ChevronDownIcon } from "@heroicons/react/16/solid";

export const InputField = ({
  type,
  placeholder,
  value,
  onChange,
  required = false,
  className,
  isDisabled,
  name,
  ...props
}) => {
  return (
    <input
      type={type}
      name={name}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      required={required}
      disabled={isDisabled}
      {...props}
      className={clsx(
        "h-[30px] w-full rounded border px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300",
        // Light mode
        "border-gray-300 bg-white text-gray-900 hover:border-green-500",
        // Focus
        "focus:border-green-500 focus:ring-1 focus:ring-green-400",
        // Dark mode
        "dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500",
        className,
      )}
    />
  );
};

export const TextareaField = ({
  placeholder,
  value,
  onChange,
  className,
  name,
  ...props
}) => {
  return (
    <textarea
      placeholder={placeholder}
      value={value}
      name={name}
      {...props}
      onChange={onChange}
      className={clsx(
        "h-[43px] w-full rounded-md border px-2 py-2 text-sm outline-none",
        // Light mode
        "border-gray-300 bg-white text-gray-900 hover:border-green-500",
        // Focus
        "focus:border-green-500 focus:ring-1 focus:ring-green-400",
        // Dark mode
        "dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500",
        className,
      )}
    />
  );
};

export const LabelField = ({
  htmlFor,
  className,
  children,
  required = false,
  ...props
}) => {
  return (
    <label
      htmlFor={htmlFor}
      {...props}
      className={clsx(
        "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100",
        className,
      )}
    >
      {required && <span className="ml-1 text-red-500">*</span>}
      {children}
    </label>
  );
};
// export const LabelField = ({ htmlFor, children, required = false }) => {
//   return (
//     <label htmlFor={htmlFor} className="block font-medium mb-1">
//       {children}
//       {required && <span className="text-red-500 ml-1">*</span>}
//     </label>
//   );
// };

const DropdownIndicator = (props) => {
  const { selectProps, isFocused, isDisabled } = props;
  const menuIsOpen = selectProps.menuIsOpen;

  return (
    <components.DropdownIndicator {...props}>
      <ChevronDownIcon
        className={`h-4 w-4 text-gray-400 transition-transform duration-300 dark:text-gray-400 ${
          menuIsOpen ? "rotate-180" : "rotate-0"
        }`}
      />
    </components.DropdownIndicator>
  );
};

const toSearchString = (v) =>
  typeof v === "string" || typeof v === "number"
    ? String(v).trim().toLowerCase()
    : "";

/**
 * Relevance order while typing (lower = first):
 * 0 name equals the term        (name "33")
 * 1 name starts with the term   ("33 - feed medicine")
 * 2 code/productId contains it  (P2619033)
 * 3 name contains the term
 * 4 everything else
 * Ties: shorter name first, then natural A-Z (3, 18, 36, 100).
 */
const rankOptionsBySearch = (options, term) => {
  const needle = toSearchString(term);
  if (!needle || options.length < 2) return options;
  if (options.some((o) => Array.isArray(o?.options))) return options; // grouped options: leave as is

  return options
    .map((option, index) => {
      const name = toSearchString(option?.productName ?? option?.label);
      const code = toSearchString(
        option?.productIdLabel ?? option?.raw?.productId ?? option?.code,
      );

      let rank = 4;
      if (name === needle) rank = 0;
      else if (name.startsWith(needle)) rank = 1;
      else if (code && code.includes(needle)) rank = 2;
      else if (name.includes(needle)) rank = 3;

      return { option, index, name, rank };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        }) ||
        a.index - b.index,
    )
    .map((e) => e.option);
};

export const SelectField = ({
  options = [],
  value,
  onChange,
  className,
  placeholder = "Select...",
  isSearchable = true,
  isClearable = true,
  isMultiple = false,
  disabled,
  name,
  menuIsOpen, // ⭐ external control
  onMenuOpen, // ⭐ event: menu opened
  onMenuClose, // ⭐ event: menu closed
  styles: customStyles,
  menuPortalZIndex = 11000,
  fontSize = "12px",
  formatOptionLabel,
  SelectComponent = Select,
  onCreateOption,
  formatCreateLabel,
  isValidNewOption,
  rankSearch = true, // set rankSearch={false} to opt a dropdown out
  inputValue: externalInputValue,
  onInputChange: externalOnInputChange,
  ...props
}) => {
  const optionMatchesValue = (optionValue, targetValue) =>
    String(optionValue) === String(targetValue);

  // Convert incoming value to react-select compatible option
  const getSelectedOption = () => {
    if (!value) return isMultiple ? [] : null;

    if (isMultiple) {
      if (Array.isArray(value)) {
        return value.map((v) =>
          typeof v === "object"
            ? v
            : options.find((o) => optionMatchesValue(o.value, v)),
        );
      }
      return [];
    }

    return typeof value === "object"
      ? value
      : options.find((option) => optionMatchesValue(option.value, value)) ||
          null;
  };

  // Convert react-select selected format → your event format
  const handleChange = (selected) => {
    const event = {
      target: {
        name: name || "",
        value: isMultiple
          ? selected?.map((item) => item.value) || []
          : selected?.value || "",
      },
    };

    onChange?.(event, selected);
  };

  const [internalInput, setInternalInput] = useState("");
  const searchTerm =
    externalInputValue !== undefined ? externalInputValue : internalInput;

  const displayOptions = useMemo(
    () =>
      rankSearch && isSearchable
        ? rankOptionsBySearch(options, searchTerm)
        : options,
    [options, searchTerm, rankSearch, isSearchable],
  );

  const selectRef = useRef(null);

  // After the list is re-ranked, put focus (and scroll) back on the best match
  useEffect(() => {
    if (!rankSearch || !isSearchable) return;
    if (!String(searchTerm || "").trim()) return;
    selectRef.current?.focusOption?.("first");
  }, [searchTerm, displayOptions, rankSearch, isSearchable]);

  const handleInputChange = (nextValue, meta) => {
    if (meta?.action === "input-change") {
      setInternalInput(nextValue);
    } else if (
      ["menu-close", "input-blur", "set-value"].includes(meta?.action)
    ) {
      setInternalInput("");
    }
    // still call the caller's handler (e.g. useProductSelectorSearch.handleInputChange)
    return externalOnInputChange
      ? externalOnInputChange(nextValue, meta)
      : nextValue;
  };

  return (
    <SelectComponent
      ref={selectRef}
      options={displayOptions} // was: options={options}
      inputValue={externalInputValue} // undefined = react-select manages it itself
      onInputChange={handleInputChange}
      menuPortalTarget={document.body}
      menuPosition="fixed"
      value={getSelectedOption()}
      onChange={handleChange}
      isSearchable={isSearchable}
      isClearable={isClearable}
      isMulti={isMultiple}
      placeholder={placeholder}
      isDisabled={disabled}
      menuIsOpen={menuIsOpen} // ⭐ allow parent to control open/close
      onMenuOpen={onMenuOpen} // ⭐ notify parent
      onMenuClose={onMenuClose} // ⭐ notify parent
      formatOptionLabel={formatOptionLabel} // ⭐ optional custom render, keeps option.label a plain string for matching/search
      components={{
        DropdownIndicator,
      }}
      className={clsx("text-xs", className)}
      classNames={{
        control: (state) =>
          clsx(
            "w-full rounded border px-0.5 py-0",
            "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50",
            "border-gray-300 dark:border-gray-700",
            state.isFocused && "border-green-500 ring-1 ring-green-400",
            "hover:border-green-500",
          ),
        menu: () =>
          clsx(
            "absolute mt-1 w-full rounded-md shadow-lg",
            "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700",
          ),
        option: (state) =>
          clsx(
            "cursor-pointer px-2 py-1.5 rounded",
            state.isSelected
              ? "bg-green-500 text-white"
              : state.isFocused
                ? "bg-green-100 dark:bg-gray-700 text-gray-900 dark:text-gray-50"
                : "text-gray-900 dark:text-gray-50",
          ),
        singleValue: () => "text-gray-900 dark:text-gray-50",
        placeholder: () => "text-gray-400 dark:text-gray-400",
        input: () => "text-gray-900 dark:text-gray-50",
      }}
      styles={{
        control: (base, state) => ({
          ...base,
          minHeight: "30px",
          fontSize,
          minWidth: 0,
          flexWrap: "nowrap",
          alignItems: "center",
          borderColor: state.isFocused ? "#22c55e" : base.borderColor,
          boxShadow: state.isFocused ? "0 0 0 1px #22c55e" : base.boxShadow,
          "&:hover": {
            borderColor: "#22c55e",
          },
        }),

        singleValue: (base) => ({
          ...base,
          fontSize,
        }),

        placeholder: (base) => ({
          ...base,
          fontSize,
        }),

        input: (base) => ({
          ...base,
          fontSize,
        }),

        option: (base) => ({
          ...base,
          fontSize,
        }),

        valueContainer: (base) => ({
          ...base,
          padding: "0 6px",
          minHeight: "28px",
          flex: "1 1 0%",
          minWidth: 0,
          flexWrap: "nowrap",
        }),

        indicatorsContainer: (base) => ({
          ...base,
          minHeight: "28px",
          flexShrink: 0,
          flexWrap: "nowrap",
          alignSelf: "stretch",
        }),

        indicatorSeparator: () => ({
          display: "none",
        }),

        dropdownIndicator: (base) => ({
          ...base,
          padding: "0 4px",
        }),

        clearIndicator: (base) => ({
          ...base,
          padding: "0 4px",
        }),

        menu: (base) => ({
          ...base,
          zIndex: menuPortalZIndex,
        }),

        menuPortal: (base) => ({
          ...base,
          zIndex: menuPortalZIndex,
        }),

        ...(customStyles || {}),
      }}
      onCreateOption={onCreateOption}
      formatCreateLabel={formatCreateLabel}
      isValidNewOption={isValidNewOption}
      {...props}
    />
  );
};

// export const SelectField = ({
//   options = [],
//   value,
//   onChange,
//   className,
//   placeholder = "Select...",
//   searchPlaceholder = "Search...",
//   isSearchable = true,
//   isClearable = true,
//   isMultiple = false,
//   disabled,
//   name,
//   ...props
// }) => {
//   const getSelectedOption = () => {
//     if (!value) return isMultiple ? [] : null;
//
//     if (isMultiple) {
//       if (Array.isArray(value)) {
//         return value.map((v) =>
//           typeof v === "object" ? v : options.find((o) => o.value === v),
//         );
//       }
//       return [];
//     } else {
//       if (typeof value === "object" && value !== null) return value;
//       return options.find((option) => option.value === value) || null;
//     }
//   };
//
//   const handleChange = (selected) => {
//     if (onChange) {
//       const event = {
//         target: {
//           name: name || "",
//           value: isMultiple
//             ? selected
//               ? selected.map((item) => item.value)
//               : []
//             : selected
//               ? selected.value
//               : "",
//         },
//       };
//       onChange(event, selected);
//     }
//   };
//
//   return (
//     <Select
//       options={options}
//       value={getSelectedOption()}
//       onChange={handleChange}
//       isSearchable={isSearchable}
//       isClearable={isClearable}
//       isMulti={isMultiple}
//       placeholder={placeholder}
//       isDisabled={disabled}
//       components={{
//         DropdownIndicator,
//       }}
//       className={clsx("text-sm", className)}
//       classNames={{
//         control: (state) =>
//           clsx(
//             "w-full min-h-[40px] rounded-md border px-0.5 py-[2px]",
//             "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50",
//             "border-gray-300 dark:border-gray-700",
//             state.isFocused && "border-green-500 ring-1 ring-green-400",
//             "hover:border-green-500",
//           ),
//         menu: () =>
//           clsx(
//             "absolute mt-1 w-full rounded-md shadow-lg",
//             "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700",
//           ),
//         option: (state) =>
//           clsx(
//             "cursor-pointer px-2 py-2 rounded",
//             state.isSelected
//               ? "bg-green-500 text-white"
//               : state.isFocused
//                 ? "bg-green-100 dark:bg-gray-700 text-gray-900 dark:text-gray-50"
//                 : "text-gray-900 dark:text-gray-50",
//           ),
//         singleValue: () => clsx("text-gray-900 dark:text-gray-50"),
//         placeholder: () => clsx("text-gray-400 dark:text-gray-400"),
//         input: () => clsx("text-gray-900 dark:text-gray-50"),
//       }}
//       styles={{
//         control: (base, state) => ({
//           ...base,
//           borderColor: state.isFocused ? "#22c55e" : base.borderColor, // green-500
//           boxShadow: state.isFocused ? "0 0 0 1px #22c55e" : base.boxShadow,
//           "&:hover": {
//             borderColor: "#22c55e",
//           },
//         }),
//       }}
//       {...props}
//     />
//   );
// };

export const SearchableSelect = (props) => {
  return <SelectField {...props} isSearchable={true} />;
};

export const CreatableSearchableSelect = (props) => {
  return (
    <SelectField {...props} SelectComponent={Creatable} isSearchable={true} />
  );
};

export const OptionField = ({ htmlFor, className, children, ...props }) => {
  return (
    <label
      htmlFor={htmlFor}
      {...props}
      className={clsx(
        "block pb-2 text-sm font-medium text-gray-700 dark:text-gray-100",
        className,
      )}
    >
      {children}
    </label>
  );
};

export const AnimatedInputField = ({
  type,
  value,
  onChange,
  label,
  className,
  name,
  ...props
}) => {
  return (
    <div className="relative h-12">
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        {...props}
        className={clsx(
          "peer absolute left-0 top-0 h-full w-full border px-2 py-4 text-sm text-gray-700 dark:text-gray-200 " +
            "z-[1] rounded border-gray-500 bg-transparent outline-none focus:border-[1.5px]" +
            "focus:border-green-500",
          className,
        )}
        placeholder=" "
      />
      <label
        className={clsx(
          "absolute left-2 top-4 bg-white px-1 text-sm text-[#80868b] transition-all dark:bg-gray-900" +
            " pointer-events-none duration-300 ease-in-out peer-focus:left-[0.8rem] peer-focus:top-[-0.5rem]" +
            " peer-focus:z-10 peer-focus:text-[0.75rem] peer-focus:font-medium peer-focus:text-green-500" +
            " peer-placeholder-shown:left-2 peer-placeholder-shown:top-1.5 peer-placeholder-shown:text-sm" +
            " peer-not-placeholder-shown:top-[-0.5rem] peer-not-placeholder-shown:left-[0.8rem]" +
            " peer-not-placeholder-shown:text-[0.75rem] peer-not-placeholder-shown:font-medium" +
            " peer-not-placeholder-shown:z-10",
        )}
      >
        {label}
      </label>
    </div>
  );
};

export const UiSwitch = ({ enabled, setEnabled }) => {
  return (
    <Switch
      checked={enabled}
      onChange={setEnabled}
      className={clsx(
        "relative inline-flex h-[30px] w-[55px] flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
        enabled ? "bg-green-500" : "bg-gray-200 dark:bg-gray-700",
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          "inline-block h-[26px] w-[26px] translate-x-0 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out",
          enabled ? "translate-x-6" : "translate-x-0",
        )}
      />
    </Switch>
  );
};

export const DatePickerField = ({
  value,
  onChange,
  className,
  name,
  minDate,
  maxDate,
  ...props
}) => {
  // Format the date to YYYY-MM-DD format which is required by input[type="date"]
  const formatDate = (date) => toDateInputValue(date);

  const handleChange = (e) => {
    const newValue = e.target.value;
    // Pass the raw date string to the parent component
    onChange(newValue);
  };

  return (
    <div className="relative h-[43px]">
      <input
        type="date"
        name={name}
        value={formatDate(value)}
        onChange={handleChange}
        min={minDate}
        max={maxDate}
        {...props}
        className={clsx(
          // Base layout
          "absolute left-0 top-0 h-full w-full rounded border px-2 py-2 text-sm outline-none",
          // Light mode
          "border-gray-300 bg-white text-gray-900 hover:border-green-500",
          // Focus
          "focus:border-green-500 focus:ring-1 focus:ring-green-400",
          // Dark mode
          "dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500",
          className,
        )}
      />
    </div>
  );
};

export const DateTimePickerField = ({
  value,
  onChange,
  className,
  name,
  minDateTime,
  maxDateTime,
  ...props
}) => {
  // Convert Date / string → YYYY-MM-DDTHH:mm
  const toInputValue = (dateTime) => {
    if (!dateTime) return "";

    const d = new Date(dateTime);
    if (isNaN(d.getTime())) return "";

    const pad = (n) => String(n).padStart(2, "0");

    return (
      `${d.getFullYear()}-` +
      `${pad(d.getMonth() + 1)}-` +
      `${pad(d.getDate())}T` +
      `${pad(d.getHours())}:` +
      `${pad(d.getMinutes())}`
    );
  };

  const handleChange = (e) => {
    const value = e.target.value; // YYYY-MM-DDTHH:mm
    if (!value) return;

    // 🔑 Always send ISO string back
    onChange(new Date(value).toISOString());
  };

  return (
    <div className="relative h-[43px]">
      <input
        type="datetime-local"
        name={name}
        value={toInputValue(value)}
        onChange={handleChange}
        min={minDateTime ? toInputValue(minDateTime) : undefined}
        max={maxDateTime ? toInputValue(maxDateTime) : undefined}
        {...props}
        className={clsx(
          "absolute left-0 top-0 h-full w-full rounded border px-2 py-2 text-sm outline-none",
          "border-gray-300 bg-white text-gray-900 hover:border-green-500",
          "focus:border-green-500 focus:ring-1 focus:ring-green-400",
          "dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500",
          className,
        )}
      />
    </div>
  );
};

// export const DateTimePickerField = ({
//   value,
//   onChange,
//   className,
//   name,
//   minDateTime,
//   maxDateTime,
//   ...props
// }) => {
//   // Format value for <input type="datetime-local">
//   const formatDateTime = (dateTime) => {
//     if (!dateTime) return "";
//
//     // If already formatted correctly
//     if (
//       typeof dateTime === "string" &&
//       dateTime.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
//     ) {
//       return dateTime;
//     }
//
//     const d = new Date(dateTime);
//     if (isNaN(d.getTime())) return "";
//
//     const year = d.getFullYear();
//     const month = String(d.getMonth() + 1).padStart(2, "0");
//     const day = String(d.getDate()).padStart(2, "0");
//     const hours = String(d.getHours()).padStart(2, "0");
//     const minutes = String(d.getMinutes()).padStart(2, "0");
//
//     return `${year}-${month}-${day}T${hours}:${minutes}`;
//   };
//
//   // Handle input change
//   const handleChange = (e) => {
//     const newValue = e.target.value; // "YYYY-MM-DDTHH:mm"
//     const date = new Date(newValue);
//
//     // Convert to 12-hour format with AM/PM for saving
//     const formatted = date.toLocaleString("en-US", {
//       month: "numeric",
//       day: "numeric",
//       year: "numeric",
//       hour: "numeric",
//       minute: "2-digit",
//       hour12: true,
//     });
//
//     // Example output: "11/15/2025, 3:08PM"
//     onChange(formatted);
//   };
//
//   return (
//     <div className="relative h-[43px]">
//       <input
//         type="datetime-local"
//         name={name}
//         value={formatDateTime(value)}
//         onChange={handleChange}
//         min={minDateTime}
//         max={maxDateTime}
//         {...props}
//         className={clsx(
//           "absolute left-0 top-0 h-full w-full rounded border px-2 py-2 text-sm outline-none",
//           "border-gray-300 bg-white text-gray-900 hover:border-green-500",
//           "focus:border-green-500 focus:ring-1 focus:ring-green-400",
//           "dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500",
//           className,
//         )}
//       />
//     </div>
//   );
// };
