import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { AuthContext } from "./auth_context.js";
import { EmailOtpForm } from "./EmailOtpForm.jsx";

function render_form(auth_overrides = {}, include_archive_route = false) {
  const auth_value = {
    send_otp: vi.fn().mockResolvedValue({ kind: "sent" }),
    verify_otp: vi.fn().mockResolvedValue({ kind: "verified", session: {} }),
    ...auth_overrides,
  };
  render(
    <AuthContext.Provider value={auth_value}>
      <MemoryRouter initialEntries={["/"]}>
        {include_archive_route ? (
          <Routes>
            <Route element={<EmailOtpForm />} path="/" />
            <Route element={<p>Authenticated archive shell</p>} path="/archive" />
          </Routes>
        ) : <EmailOtpForm />}
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return auth_value;
}

describe("EmailOtpForm", () => {
  it("shows the OTP entry, focuses it, and starts a sixty-second resend countdown", async () => {
    const user = userEvent.setup();
    const auth_value = render_form();
    await user.type(screen.getByLabelText("Email address"), "person@example.test");
    await user.click(screen.getByRole("button", { name: "Send a code" }));

    const otp_input = await screen.findByLabelText("Six-digit email code");

    expect(auth_value.send_otp).toHaveBeenCalledWith("person@example.test");
    await waitFor(() => expect(otp_input).toHaveFocus());
    expect(screen.getByRole("button", { name: "Send another code" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Resend in 60s" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Send another code" }));
    expect(auth_value.send_otp).toHaveBeenCalledTimes(1);
  });

  it("accepts a pasted six-digit code and announces a verification error", async () => {
    const auth_value = render_form({
      verify_otp: vi.fn().mockResolvedValue({ kind: "error", message: "This code has expired." }),
    });
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "person@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send a code" }));
    const otp_input = await screen.findByLabelText("Six-digit email code");
    fireEvent.paste(otp_input, { clipboardData: { getData: () => "12 34-56" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify code" }));

    await waitFor(() => expect(auth_value.verify_otp).toHaveBeenCalledWith("person@example.test", "123456"));
    expect(screen.getByRole("status")).toHaveTextContent("expired");
  });

  it("navigates to the authenticated archive route after verification succeeds", async () => {
    const auth_value = render_form({}, true);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "person@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send a code" }));
    const otp_input = await screen.findByLabelText("Six-digit email code");
    fireEvent.paste(otp_input, { clipboardData: { getData: () => "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify code" }));

    await waitFor(() => expect(auth_value.verify_otp).toHaveBeenCalledWith("person@example.test", "123456"));
    expect(await screen.findByText("Authenticated archive shell")).toBeInTheDocument();
  });

  it("re-enables the send button when requesting an email code rejects", async () => {
    const auth_value = render_form({
      send_otp: vi.fn().mockRejectedValue(new Error("Email service unavailable")),
    });
    const send_button = screen.getByRole("button", { name: "Send a code" });

    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "person@example.test" } });
    fireEvent.click(send_button);

    await waitFor(() => expect(send_button).toBeEnabled());
    expect(auth_value.send_otp).toHaveBeenCalledWith("person@example.test");
    expect(screen.getByRole("status")).toHaveTextContent("could not be sent");
  });

  it("re-enables verification and announces a safe error when OTP verification rejects", async () => {
    let reject_verification;
    const auth_value = render_form({
      verify_otp: vi.fn(() => new Promise((_, reject) => {
        reject_verification = reject;
      })),
    });
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email address"), "person@example.test");
    await user.click(screen.getByRole("button", { name: "Send a code" }));
    await user.type(await screen.findByLabelText("Six-digit email code"), "123456");
    const verify_button = screen.getByRole("button", { name: "Verify code" });
    await user.click(verify_button);

    await waitFor(() => expect(verify_button).toBeDisabled());
    reject_verification(new Error("Verification service unavailable"));

    await waitFor(() => expect(verify_button).toBeEnabled());
    expect(auth_value.verify_otp).toHaveBeenCalledWith("person@example.test", "123456");
    expect(screen.getByRole("status")).toHaveTextContent("could not be verified");
  });
});
