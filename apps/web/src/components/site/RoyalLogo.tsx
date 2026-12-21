interface RoyalLogoProps {
  /** The large file, for the lobby's hero. */
  large?: boolean;
  /** Leave empty where the page title already names the game. */
  alt?: string;
  className?: string;
}

/** The game's logo: the court in a gilded ring, above "Raja Rani, The Royal Darbar". */
export function RoyalLogo({ large = false, alt = "", className }: RoyalLogoProps) {
  const size = large ? 720 : 280;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/logo/raja-rani-${size}.webp`}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      fetchPriority={large ? "high" : "auto"}
      className={className}
    />
  );
}
