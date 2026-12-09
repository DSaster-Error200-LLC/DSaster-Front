import type { ReactNode } from "react";
import { Notice } from "@dsaster/ui";

interface TopAlertProps {
  readonly children: ReactNode;
  readonly action?: ReactNode;
}

/**
 * Danger notice pinned to the top centre of the viewport. Errors stay visible
 * while the buyer scrolls through a long seat list.
 */
export function TopAlert({ children, action }: Readonly<TopAlertProps>) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-(--space-4) z-50 flex justify-center px-(--space-4)">
      <div className="pointer-events-auto max-h-[50vh] w-full max-w-xl overflow-y-auto">
        <Notice tone="danger" action={action}>
          {children}
        </Notice>
      </div>
    </div>
  );
}
