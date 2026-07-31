import { useEffect, useState } from "react";
import { Navigate } from "react-router";

import { Button } from "../../components/primitives/Button.jsx";
import { StatusLabel } from "../../components/primitives/StatusLabel.jsx";
import { TextField } from "../../components/primitives/TextField.jsx";
import { is_six_digit_otp } from "./auth_service.js";
import { useAuth } from "./auth_context.js";
import auth_form_styles from "./auth_form.module.css";

const resend_seconds = 60;

export function EmailOtpForm() {
  const auth = useAuth();
  const [email, set_email] = useState("");
  const [otp, set_otp] = useState("");
  const [is_sending, set_is_sending] = useState(false);
  const [is_verifying, set_is_verifying] = useState(false);
  const [seconds_remaining, set_seconds_remaining] = useState(0);
  const [message, set_message] = useState("");
  const [has_sent_code, set_has_sent_code] = useState(false);
  const [has_verified_code, set_has_verified_code] = useState(false);

  useEffect(() => {
    if (seconds_remaining === 0) {
      return undefined;
    }
    const timeout_id = window.setTimeout(() => {
      set_seconds_remaining((current_seconds) => Math.max(0, current_seconds - 1));
    }, 1000);
    return () => window.clearTimeout(timeout_id);
  }, [seconds_remaining]);

  useEffect(() => {
    if (has_sent_code) {
      document.getElementById("email-otp")?.focus();
    }
  }, [has_sent_code]);

  const request_code = async () => {
    set_is_sending(true);
    let result;
    try {
      result = await auth.send_otp(email);
    } catch {
      set_message("The email code could not be sent. Try again.");
      return;
    } finally {
      set_is_sending(false);
    }
    if (result.kind === "error") {
      set_message(result.message);
      return;
    }
    set_has_sent_code(true);
    set_seconds_remaining(resend_seconds);
    set_message("A six-digit code was sent. Enter it below.");
  };

  const submit_code = async () => {
    set_is_verifying(true);
    let result;
    try {
      result = await auth.verify_otp(email, otp);
    } catch {
      set_message("The email code could not be verified. Try again.");
      return;
    } finally {
      set_is_verifying(false);
    }
    if (result.kind === "error") {
      set_message(result.message);
      return;
    }
    set_message("Signed in. Loading your archive.");
    set_has_verified_code(true);
  };

  const paste_otp = (event) => {
    const pasted_otp = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted_otp.length === 6) {
      event.preventDefault();
      set_otp(pasted_otp);
    }
  };

  if (has_verified_code) {
    return <Navigate replace to="/archive" />;
  }

  return (
    <form aria-describedby="auth-status" className={auth_form_styles.form} onSubmit={(event) => event.preventDefault()}>
      <TextField
        auto_complete="email"
        id="login-email"
        input_mode="email"
        label="Email address"
        name="email"
        onChange={(event) => set_email(event.target.value)}
        placeholder="you@example.com"
        required
        type="email"
        value={email}
      />
      <Button disabled={is_sending || email.length === 0 || (has_sent_code && seconds_remaining > 0)} on_click={request_code} type="button">
        {is_sending ? "Sending code" : has_sent_code ? "Send another code" : "Send a code"}
      </Button>
      {has_sent_code ? (
        <>
          <TextField
            autoComplete="one-time-code"
            id="email-otp"
            inputMode="numeric"
            label="Six-digit email code"
            maxLength="6"
            name="email_otp"
            onChange={(event) => set_otp(event.target.value.replace(/\D/g, "").slice(0, 6))}
            onPaste={paste_otp}
            pattern="[0-9]{6}"
            required
            type="text"
            value={otp}
          />
          <Button disabled={is_verifying || !is_six_digit_otp(otp)} on_click={submit_code} type="button">
            {is_verifying ? "Verifying" : "Verify code"}
          </Button>
          <Button disabled={seconds_remaining > 0 || is_sending} on_click={request_code} type="button" variant="secondary">
            {seconds_remaining > 0 ? `Resend in ${seconds_remaining}s` : "Resend code"}
          </Button>
        </>
      ) : null}
      {message.length > 0 ? <StatusLabel id="auth-status">{message}</StatusLabel> : null}
    </form>
  );
}
