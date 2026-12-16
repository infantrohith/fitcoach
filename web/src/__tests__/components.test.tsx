import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthGate } from "../components/AuthGate";
import { ExerciseLibrary } from "../components/ExerciseLibrary";
import { MuscleMap } from "../components/MuscleMap";
import { SyncBanner } from "../components/SyncBanner";

describe("Frontend Component Tests", () => {
  it("AuthGate blocks unverified users and offers resend confirmation", () => {
    const unverifiedSession: any = {
      user: { id: "u1", email: "user@example.com", email_confirmed_at: null },
    };
    render(<AuthGate session={unverifiedSession} onVerifiedSession={vi.fn()} />);
    expect(screen.getByText(/Confirm your email/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resend confirmation email/i })).toBeInTheDocument();
  });

  it("MuscleMap renders Front and Back maps and fires click selection", () => {
    const onSelect = vi.fn();
    render(<MuscleMap onSelectMuscle={onSelect} />);
    expect(screen.getByLabelText("Front muscle map")).toBeInTheDocument();
    expect(screen.getByLabelText("Back muscle map")).toBeInTheDocument();
    const rearDelt = screen.getAllByLabelText("Rear Deltoids")[0];
    fireEvent.click(rearDelt);
    expect(onSelect).toHaveBeenCalledWith("rear_delts");
  });

  it("ExerciseLibrary filters exercises and opens detail sheet on click", () => {
    render(<ExerciseLibrary />);
    const search = screen.getByLabelText("Search exercises");
    fireEvent.change(search, { target: { value: "Face pull" } });
    const facePullBtn = screen.getByRole("button", { name: /Face pull/i });
    fireEvent.click(facePullBtn);
    expect(screen.getByText(/Breathing Cue/i)).toBeInTheDocument();
    expect(screen.getByText(/Common Mistakes/i)).toBeInTheDocument();
  });

  it("SyncBanner displays offline queued count cleanly", () => {
    render(
      <SyncBanner
        online={false}
        pendingCount={3}
        syncing={false}
        onRetrySync={vi.fn()}
        canInstall={false}
        onInstall={vi.fn()}
      />
    );
    expect(screen.getByText(/Offline · 3 queued/i)).toBeInTheDocument();
  });
});
