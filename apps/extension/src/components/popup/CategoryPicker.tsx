import { usePopupAnchor } from "./PopupAnchor";
import { CategoryPickerItem } from "./CategoryPickerItem";
import { categories } from "../../types/category";

export function CategoryPicker({
  anchor,
  close,
  choose,
}: {
  anchor: HTMLElement;
  close: () => void;
  choose: (id: string | null) => void;
}) {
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
      {categories.map((c) => (
        <CategoryPickerItem
          key={c.id}
          label={c.name}
          select={() => choose(c.id)}
        />
      ))}
      <button disabled title="Mock categories in Phase 0">
        + Create Category
      </button>
      <CategoryPickerItem
        label="Keep Uncategorized"
        select={() => choose(null)}
      />
    </div>
  );
}
