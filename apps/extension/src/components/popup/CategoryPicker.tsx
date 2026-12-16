import { UNCATEGORIZED_ID } from "@xbm/shared/constants";
import { useState } from "react";
import { usePopupAnchor } from "./PopupAnchor";
import { useCategories } from "../LibraryCategories";
import {
  CategoryFields,
  type CategoryInput,
} from "../categories/CategoryFields";
import { CategoryDot } from "../categories/PostCategoryControl";

export function CategoryPicker({
  automatic = false,
  anchor,
  currentCategory,
  close,
  choose,
}: {
  automatic?: boolean;
  anchor: HTMLElement;
  currentCategory?: string;
  close: () => void;
  choose: (
    id: string | null,
    localOnly: boolean,
    create?: CategoryInput,
  ) => Promise<void>;
}) {
  const { categories } = useCategories();
  const [localOnly, protect] = useState(false),
    [creating, create] = useState(false),
    [search, filter] = useState("");
  const [busy, pending] = useState(false),
    [error, fail] = useState("");
  const ref = usePopupAnchor(anchor, close);
  async function assign(id: string | null, fields?: CategoryInput) {
    if (busy) return;
    pending(true);
    fail("");
    try {
      await choose(id, localOnly, fields);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      pending(false);
    }
  }
  return (
    <div
      ref={ref}
      className="picker assignment"
      role="dialog"
      aria-label="Save to category"
      onKeyDown={(e) => {
        if (
          !["ArrowDown", "ArrowUp"].includes(e.key) ||
          !(e.target instanceof HTMLButtonElement)
        )
          return;
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"),
        );
        e.preventDefault();
        buttons[
          (buttons.indexOf(e.target) +
            (e.key === "ArrowDown" ? 1 : buttons.length - 1)) %
            buttons.length
        ]?.focus();
      }}
    >
      <div className="picker-title"><strong>Save to category</strong>
        {automatic && <button disabled={busy} onClick={() => {
          close();
          anchor.focus({preventScroll:true});
        }}>Skip</button>}
      </div>
      {creating ? (
        <CategoryFields
          label="Create & assign"
          submit={(fields) => void assign(null, fields)}
          cancel={() => create(false)}
          busy={busy}
        />
      ) : (
        <>
          {(automatic || categories.length > 8) && (
            <input
              type="search" placeholder="Search categories"
              aria-label="Search categories"
              onKeyDown={event => {
                if (event.key !== "ArrowDown") return;
                event.preventDefault();
                ref.current?.querySelector<HTMLButtonElement>("button[aria-pressed]")?.focus();
              }}
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          )}
          {[
            ...categories,
            {
              id: UNCATEGORIZED_ID,
              name: "Keep Uncategorized",
              color: undefined,
              icon: undefined,
            },
          ]
            .filter((c) => c.name.toLowerCase().includes(search.toLowerCase()))
            .map((c) => (
              <button
                key={c.id}
                disabled={busy}
                aria-label={c.name}
                aria-pressed={currentCategory === c.id}
                onClick={() =>
                  void assign(c.id === UNCATEGORIZED_ID ? null : c.id)
                }
              >
                <CategoryDot icon={c.icon} color={c.color} />
                {c.name}
                {currentCategory === c.id && " ✓"}
              </button>
            ))}
          {!categories.length && <p>No custom categories yet.</p>}
          <button onClick={() => create(true)} disabled={busy}>
            + Create new category
          </button>
        </>
      )}
      <label>
        <input
          type="checkbox"
          checked={localOnly}
          onChange={(e) => protect(e.target.checked)}
        />{" "}
        Protected post · keep preview local
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
