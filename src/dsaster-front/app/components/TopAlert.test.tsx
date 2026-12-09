import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TopAlert } from "@/app/components/TopAlert";

describe("TopAlert", () => {
  it("renders a danger alert pinned to the top of the viewport", () => {
    render(<TopAlert>No se pudieron cargar los asientos.</TopAlert>);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("No se pudieron cargar los asientos.");
    expect(alert).toHaveClass("ds-notice-danger");
    expect(alert.closest(".fixed")).toBeInTheDocument();
    expect(alert.closest(".top-\\(--space-4\\)")).toBeInTheDocument();
  });
});
