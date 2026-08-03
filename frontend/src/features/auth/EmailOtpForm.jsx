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
  const [email, set_email] = useState(""); const [otp, set_otp] = useState("");
  const [is_sending, set_is_sending] = useState(false); const [is_verifying, set_is_verifying] = useState(false);
  const [seconds_remaining, set_seconds_remaining] = useState(0); const [message, set_message] = useState("");
  const [has_sent_code, set_has_sent_code] = useState(false); const [has_verified_code, set_has_verified_code] = useState(false);
  useEffect(() => { if (seconds_remaining === 0) return undefined; const timeout_id = window.setTimeout(() => set_seconds_remaining((value) => Math.max(0, value - 1)), 1000); return () => window.clearTimeout(timeout_id); }, [seconds_remaining]);
  useEffect(() => { if (has_sent_code) document.getElementById("email-otp")?.focus(); }, [has_sent_code]);
  async function request_code() { set_is_sending(true); try { const result = await auth.send_otp(email); if (result.kind === "error") { set_message(result.message); return; } set_has_sent_code(true); set_seconds_remaining(resend_seconds); set_message("6자리 인증 코드를 보냈습니다. 아래에 입력해 주세요."); } catch { set_message("인증 코드를 보내지 못했습니다. 다시 시도해 주세요."); } finally { set_is_sending(false); } }
  async function submit_code() { set_is_verifying(true); try { const result = await auth.verify_otp(email, otp); if (result.kind === "error") { set_message(result.message); return; } set_message("로그인되었습니다. 기록실을 불러옵니다."); set_has_verified_code(true); } catch { set_message("인증 코드를 확인하지 못했습니다. 다시 시도해 주세요."); } finally { set_is_verifying(false); } }
  function paste_otp(event) { const pasted_otp = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6); if (pasted_otp.length === 6) { event.preventDefault(); set_otp(pasted_otp); } }
  if (has_verified_code) return <Navigate replace to="/archive" />;
  return <form aria-describedby="auth-status" className={auth_form_styles.form} onSubmit={(event) => event.preventDefault()}>
    <TextField auto_complete="email" id="login-email" input_mode="email" label="이메일 주소" name="email" onChange={(event) => set_email(event.target.value)} placeholder="you@example.com" required type="email" value={email} />
    <Button disabled={is_sending || email.length === 0 || (has_sent_code && seconds_remaining > 0)} on_click={request_code} type="button">{is_sending ? "인증 코드 보내는 중" : has_sent_code ? "인증 코드 받기" : "인증 코드 보내기"}</Button>
    {has_sent_code ? <><TextField autoComplete="one-time-code" id="email-otp" inputMode="numeric" label="6자리 인증 코드" maxLength="6" name="email_otp" onChange={(event) => set_otp(event.target.value.replace(/\D/g, "").slice(0, 6))} onPaste={paste_otp} pattern="[0-9]{6}" required type="text" value={otp} /><Button disabled={is_verifying || !is_six_digit_otp(otp)} on_click={submit_code} type="button">{is_verifying ? "확인하는 중" : "기록실 들어가기"}</Button><Button disabled={seconds_remaining > 0 || is_sending} on_click={request_code} type="button" variant="secondary">{seconds_remaining > 0 ? `다시 보내기까지 ${seconds_remaining}초` : "인증 코드 다시 보내기"}</Button></> : null}
    {message.length > 0 ? <StatusLabel id="auth-status">{message}</StatusLabel> : null}
  </form>;
}
