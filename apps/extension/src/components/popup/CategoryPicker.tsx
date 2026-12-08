import { useState } from "react";
import { usePopupAnchor } from "./PopupAnchor";
import { CategoryPickerItem } from "./CategoryPickerItem";
import { useCategories } from "../LibraryCategories";

export function CategoryPicker({
  anchor,
  currentCategory,
  close,
  choose,
}: {
  anchor: HTMLElement;
  currentCategory?: string;
  close: () => void;
  choose: (id: string | null, localOnly: boolean) => void;
}) {
  const { categories } = useCategories();
  const [localOnly, setLocalOnly] = useState(false);
  const ref = usePopupAnchor(anchor, close);
  return (
    <div
      ref={ref}
      className="picker"
      role="dialog"
      aria-label="Save to category"
      onKeyDown={(e) => {
        const buttons = [
          ...e.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button:enabled",
          ),
        ];
        const index = buttons.indexOf(e.target as HTMLButtonElement);
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          buttons[
            (index + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) %
              buttons.length
          ]?.focus();
        }
      }}
    >
      <strong>Save to category</strong>
      {currentCategory && <p>Current category · {currentCategory}</p>}
      {categories.map((c) => (
        <CategoryPickerItem
          key={c.id}
          label={c.name}
          select={() => choose(c.id, localOnly)}
        />
      ))}
      <CategoryPickerItem
        label="Keep Uncategorized"
        select={() => choose(null, localOnly)}
      />
      <label>
        <input
          type="checkbox"
          checked={localOnly}
          onChange={(event) => setLocalOnly(event.target.checked)}
        />{" "}
        Protected post · keep preview local
      </label>
    </div>
  );
}
