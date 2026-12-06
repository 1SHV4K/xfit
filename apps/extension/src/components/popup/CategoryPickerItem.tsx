export function CategoryPickerItem({
  label,
  select,
}: {
  label: string;
  select: () => void;
}) {
  return <button onClick={select}>{label}</button>;
}
