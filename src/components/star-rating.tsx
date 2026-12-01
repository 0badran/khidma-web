import { StarIcon } from "@phosphor-icons/react/dist/ssr";

export async function StarRating({
  value,
  count,
}: {
  value: number | null;
  count: number;
}) {
  if (value == null) {
    return null;
  }

  return (
    <div className="flex items-center gap-1 text-xs">
      <StarIcon weight="fill" className="size-3.5 text-amber-500" />
      <span className="font-medium">{value.toFixed(1)}</span>
      <span className="text-muted-foreground">({count})</span>
    </div>
  );
}
