import type { ReactNode } from "react";

interface SoundyToastProps {
  message: string;
  kind?: "success" | "info" | "error";
  children?: ReactNode;
}

export function SoundyToast({ message, kind = "success", children }: SoundyToastProps) {
  return (
    <div className="soundy-toast" role={kind === "error" ? "alert" : "status"}>
      <svg className="soundy-toast-icon" width="18" height="18" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {kind === "success" ? <path d="m5 12 4 4L19 6" /> : <>
          <circle cx="12" cy="12" r="9" />
          <path d={kind === "error" ? "M12 8v4m0 4h.01" : "M12 12v4m0-8h.01"} />
        </>}
      </svg>
      <div className="soundy-toast-copy">
        <span>{message}</span>
        {children}
      </div>
    </div>
  );
}
