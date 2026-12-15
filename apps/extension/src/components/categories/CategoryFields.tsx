import { useState } from "react";
import type { Category } from "@xbm/shared";
export type CategoryInput = {
  name: string;
  icon?: string;
  color?: string;
  description?: string;
};
const colors = {
  Blue: "#3978bc",
  Purple: "#8855b8",
  Green: "#308458",
  Orange: "#bf681c",
  Red: "#bf4848",
  Pink: "#bc558c",
  Teal: "#268780",
  Gray: "#73808d",
};
export function CategoryFields({
  initial,
  submit,
  cancel,
  label,
  busy,
  description = false,
}: {
  initial?: Category;
  submit: (input: CategoryInput) => void;
  cancel: () => void;
  label: string;
  busy: boolean;
  description?: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "");
  const [color, setColor] = useState(initial?.color ?? "");
  const [notes, setNotes] = useState(initial?.description ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && !busy)
          submit({
            name: name.trim(),
            icon,
            color: color || undefined,
            description: description ? notes : undefined,
          });
      }}
    >
      <label>
        Category name
        <input
          autoFocus
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Color
        <select aria-label="Color" value={color} onChange={(e) => setColor(e.target.value)}>
          <option value="">Default</option>
          {initial?.color && !Object.values(colors).includes(initial.color) && (
            <option value={initial.color}>{initial.color}</option>
          )}
          {Object.entries(colors).map(([name, value]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="symbols">
        <legend>Icon</legend>
        {["★","◆","✈","♫","☀","⚑","💼","🎬","📚","🎧","🧠","🏆","🌿","💡","❤️","🔥"].map(symbol =>
          <button type="button" key={symbol} aria-pressed={icon === symbol}
            onClick={() => setIcon(icon === symbol ? "" : symbol)}>{symbol}</button>)}
        <label>Custom emoji or symbol
          <input maxLength={24} value={icon} placeholder="None" onChange={e => setIcon(e.target.value)} />
        </label>
      </fieldset>
      {description && (
        <label>
          Description
          <input
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      )}
      <button disabled={busy || !name.trim()}>{label}</button>
      <button type="button" disabled={busy} onClick={cancel}>
        Cancel
      </button>
    </form>
  );
}
