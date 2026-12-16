/*
 * Icon — glifo Material Symbols Outlined (misma tipografía de iconos que los
 * diseños de ./uiux/). El tamaño se ajusta con fontSize en px.
 */
export interface IconProps {
  name: string;
  size?: number;
  className?: string;
}

export function Icon({ name, size = 18, className = '' }: IconProps) {
  return (
    <span
      className={`material-symbols-outlined ${className}`.trim()}
      style={{ fontSize: `${size}px` }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
