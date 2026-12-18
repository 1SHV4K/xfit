import { browser } from "wxt/browser";
import { accountHint } from "../../integration/x/account-context";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCategories } from "../LibraryCategories";
import { CategoryFields, type CategoryInput } from "./CategoryFields";
import { CategoryDot } from "./PostCategoryControl";
import type { Operation } from "@xbm/shared";

export function CategoryManagement({
  overview,
  editing,
  initial,
  close,
  commit,
}: {
  overview?: () => void;
  editing?: string;
  initial: "create" | "manage";
  close: () => void;
  commit: (op: Operation) => Promise<unknown>;
}) {
  const { categories, counts } = useCategories();
  const [mode, setMode] = useState<"manage" | "create" | "edit" | "delete">(
    editing ? "edit" : initial,
  );
  const [id, select] = useState(editing ?? ""),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  const ref = useRef<HTMLDialogElement>(null),
    drag = useRef("");
  const category = categories.find((c) => c.id === id);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    if ((mode === "edit" || mode === "delete") && !category) {
      setMode("manage");
      fail("Category was removed from this library.");
    }
  }, [category, mode]);
  async function save(op: Operation, finish = false) {
    if (busy) return;
    pending(true);
    fail("");
    try {
      await commit(op);
      if (finish && (editing || initial === "create")) close();
      else setMode("manage");
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      pending(false);
    }
  }
  function reorder(from: number, to: number) {
    if (from < 0 || to < 0 || to >= categories.length || from === to) return;
    const ids = categories.map((c) => c.id);
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    void save({ type: "REORDER", ids });
  }
  function submit(fields: CategoryInput) {
    void save(
      mode === "edit"
        ? {
            type: "RENAME_CATEGORY",
            categoryId: id,
            ...fields,
            clearColor: !fields.color,
          }
        : { type: "CREATE_CATEGORY", ...fields },
      true,
    );
  }
  return (
    <dialog
      ref={ref}
      className="management"
      aria-label="Manage categories"
      onCancel={close}
    >
      <h2>
        {mode === "create"
          ? "Create category"
          : mode === "edit"
            ? "Edit category"
            : mode === "delete"
              ? "Delete " + category?.name + "?"
              : "Manage categories"}
      </h2>
      {mode === "manage" ? (
        <>
          <button disabled={busy} onClick={async () => {
            if (overview) return overview();
            const opened = await browser.runtime.sendMessage({
              type: "OPEN_LIBRARIES", account: accountHint(document),
            }).catch(() => false);
            if (!opened) fail("Unable to open the local library overview.");
          }}>View local libraries</button>
          <p>Uncategorized ({counts.uncategorized})</p>
          {categories.map((c, i) => (
            <div
              className="manage-row"
              key={c.id}
              draggable={!busy}
              onDragStart={() => (drag.current = c.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                reorder(
                  categories.findIndex((c) => c.id === drag.current),
                  i,
                );
                drag.current = "";
              }}
            >
              <strong>
                <CategoryDot icon={c.icon} color={c.color} />
                {c.name} ({counts.byCategory[c.id] ?? 0})
              </strong>
              <button
                disabled={busy || !i}
                aria-label={"Move " + c.name + " up"}
                onClick={() => reorder(i, i - 1)}
              >
                ↑
              </button>
              <button
                disabled={busy || i === categories.length - 1}
                aria-label={"Move " + c.name + " down"}
                onClick={() => reorder(i, i + 1)}
              >
                ↓
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  select(c.id);
                  setMode("edit");
                }}
              >
                Edit
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  select(c.id);
                  setMode("delete");
                }}
              >
                Delete
              </button>
            </div>
          ))}
          <button onClick={() => setMode("create")}>+ Create category</button>{" "}
          <button onClick={close}>Close</button>
        </>
      ) : mode === "delete" ? (
        <>
          <p>
            {counts.byCategory[id] ?? 0} bookmarks will move to Uncategorized in Xfit.
            Your original X bookmarks will stay saved.
          </p>
          <button onClick={() => setMode("manage")}>Cancel</button>{" "}
          <button
            disabled={busy}
            onClick={() =>
              void save({ type: "DELETE_CATEGORY", categoryId: id })
            }
          >
            Delete category
          </button>
        </>
      ) : (
        <CategoryFields
          key={mode + id}
          initial={mode === "edit" ? category : undefined}
          label={mode === "edit" ? "Save changes" : "Create category"}
          description
          busy={busy}
          submit={submit}
          cancel={() => (editing || initial === "create" ? close() : setMode("manage"))}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
