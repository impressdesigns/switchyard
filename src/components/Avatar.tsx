interface AvatarProps {
  src: string;
  /** Who it is, for a tooltip and for readers. Left out when the name is beside it. */
  name?: string;
  size?: "small" | "square";
  /** Drawn with a dashed ring, for someone asked rather than assigned. */
  outlined?: boolean;
  field?: string;
}

export function Avatar({ src, name, size, outlined, field }: AvatarProps) {
  const classes = ["avatar", size && `avatar-${size}`, outlined && "avatar-outlined"].filter(Boolean).join(" ");
  return <img class={classes} src={src} alt={name ?? ""} title={name} data-f={field} />;
}
