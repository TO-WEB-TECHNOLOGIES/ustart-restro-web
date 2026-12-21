import { useState } from "react";
import { useTranslation } from "react-i18next";
import { components as SelectComponents, type SingleValueProps } from "react-select";
import CreatableSelect from "react-select/creatable";

/**
 * 2026-12-12 (Change POS): the POS provider picker - a listed provider or a typed custom name - moved
 * out of onboarding's RestaurantInfo unchanged so Outlet Info's "Change POS" dialog uses the same
 * control. `dark:` classes added for the dashboard (onboarding forces light mode, so no change there).
 */
type SelectOption = { value: string; label: string };

// Renders the selected/typed POS provider as a pill rather than plain text, so a committed
// value reads as clearly "selected" at a glance (same rounded-pill language as elsewhere in
// onboarding, e.g. the confirm modal's address chip).
const PosProviderPill = (props: SingleValueProps<SelectOption, false>) => (
  <SelectComponents.SingleValue {...props}>
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-500/10 border border-secondary-orange text-secondary-orange text-sm font-semibold">
      {props.data.label}
    </span>
  </SelectComponents.SingleValue>
);

interface PosProviderSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  inputId?: string;
  /**
   * document.body on page forms. Leave unset inside a Radix Dialog: it blocks pointer events outside
   * its own content, so a menu portalled to body couldn't be clicked.
   */
  menuPortalTarget?: HTMLElement | null;
}

export const PosProviderSelect = ({ value, onChange, options, inputId, menuPortalTarget }: PosProviderSelectProps) => {
  const { t } = useTranslation();
  // Tracks in-progress typing so a value typed but never explicitly submitted (no Enter, no
  // clicking "Add") still gets committed on blur instead of silently being discarded.
  const [input, setInput] = useState("");
  return (
    <CreatableSelect
      inputId={inputId}
      options={options}
      value={value ? { value, label: value } : null}
      inputValue={input}
      onInputChange={(newValue, { action }) => {
        if (action === "input-change") setInput(newValue);
      }}
      onChange={(opt) => {
        onChange(opt?.value || "");
        setInput("");
      }}
      onBlur={() => {
        // Enter/clicking "Add" already commits via onChange - this covers typing then
        // clicking/tabbing away without either.
        const trimmed = input.trim();
        if (trimmed && trimmed !== value) {
          onChange(trimmed);
        }
        setInput("");
      }}
      placeholder={t("onboarding.restaurant.form.posProviderPlaceholder")}
      noOptionsMessage={() => t("onboarding.restaurant.form.posProviderNoOptions")}
      formatCreateLabel={(text) => `${t("onboarding.restaurant.form.posCreateOptionLabel")} "${text}"`}
      components={{ SingleValue: PosProviderPill }}
      isClearable
      menuPortalTarget={menuPortalTarget}
      className="react-select-container"
      classNamePrefix="react-select"
      // react-select styles inline (emotion), so the dark overrides need `!`.
      classNames={{
        control: () => "dark:bg-slate-900! dark:border-slate-700!",
        menu: () => "dark:bg-slate-900! dark:border dark:border-slate-700",
        option: ({ isFocused }) => (isFocused ? "dark:bg-slate-800! dark:text-white!" : "dark:bg-slate-900! dark:text-slate-200!"),
        input: () => "dark:text-white!",
        placeholder: () => "dark:text-slate-500!",
      }}
    />
  );
};
