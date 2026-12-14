/** Protected media must be fetched by the signed-in browser, never by a shared optimiser. */
export function FoodPhoto({ id, alt = "", eager = false, className = "" }: {
  id: number;
  alt?: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    <span className={`food-photo ${className}`}>
      <img src={`/api/media/${id}`} loading={eager ? "eager" : "lazy"} alt={alt} />
    </span>
  );
}
