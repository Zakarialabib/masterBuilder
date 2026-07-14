import { forwardRef, type ElementType, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";

export interface GlassProps extends ComponentPropsWithoutRef<"div"> {
  /** Element or component to render as. Defaults to "div". */
  as?: ElementType;
  /** Override the global liquid-glass intensity (0..1) for just this surface. */
  intensity?: number;
  /** Add the fractal-noise texture overlay for extra refraction. */
  noise?: boolean;
  children?: ReactNode;
}

/**
 * Liquid-glass surface primitive. Renders a true refraction-style glass panel
 * using the `--glass-*` tokens from globals.css: layered translucent paint,
 * top highlight, refraction rim, and backdrop blur/saturation. Respects
 * reduced-motion (drops the blur, keeps the translucency). Intensity defaults
 * to the global --glass-intensity but can be overridden per-instance.
 */
export const Glass = forwardRef<HTMLDivElement, GlassProps>(function Glass(
  { as, intensity, noise = false, className = "", style, children, ...rest },
  ref,
) {
  const reduce = useReducedMotion();
  const Tag = (as ?? "div") as ElementType;

  const inlineStyle = {
    ...(intensity !== undefined ? { ["--glass-intensity" as string]: intensity } : null),
    ...(reduce ? { ["--glass-backdrop" as string]: "none" } : null),
    ...style,
  };

  return (
    <Tag
      ref={ref}
      className={`glass-surface${noise ? " glass-noise" : ""}${className ? ` ${className}` : ""}`}
      style={inlineStyle}
      {...rest}
    >
      {children}
    </Tag>
  );
});

export default Glass;
