/* From Uiverse.io by sanjanaare_1029 - https://uiverse.io/sanjanaare_1029/horrible-fly-78
 * MIT License, Copyright (c) sanjanaare_1029 (Sanjana Arefin Nisa)
 */
import "./mini-nx-loader.css";

type MiniNxLoaderProps = {
  size?: number;
  className?: string;
  label?: string;
};

export function MiniNxLoader({ size = 72, className = "", label = "جارٍ التحميل" }: MiniNxLoaderProps) {
  return (
    <span
      className={`mini-nx-loader ${className}`.trim()}
      role="status"
      aria-label={label}
      style={{ "--mini-nx-size": `${size}px` } as React.CSSProperties}
    >
      <span className="mini-nx-loader-bot" aria-hidden="true">
        <span className="mini-nx-loader-ring" />
        <span className="mini-nx-loader-body">
          <span className="mini-nx-loader-eyes">
            <span className="mini-nx-loader-eye mini-nx-loader-eye-left" />
            <span className="mini-nx-loader-eye mini-nx-loader-eye-right" />
          </span>
        </span>
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export default MiniNxLoader;
