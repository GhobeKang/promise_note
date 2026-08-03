export function is_six_digit_otp(otp) {
  return /^\d{6}$/.test(otp);
}

function auth_error_message(error) {
  const message = error?.message?.toLowerCase() ?? "";
  const status_code = error?.status ?? error?.statusCode;
  if (status_code === 429 || message.includes("rate limit")) {
    return "요청이 너무 많습니다. 잠시 기다린 뒤 다시 코드를 요청하세요.";
  }
  if (message.includes("expired")) {
    return "코드가 만료되었습니다. 새 코드를 요청한 뒤 다시 시도하세요.";
  }
  if (message.includes("invalid") || message.includes("token")) {
    return "코드가 올바르지 않습니다. 6자리 숫자를 확인해 주세요.";
  }
  return "로그인 서버에 연결하지 못했습니다. 연결 상태를 확인하고 다시 시도하세요.";
}

export async function send_email_otp(supabase_client, email) {
  const result = await supabase_client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (result.error !== null) {
    return { kind: "error", message: auth_error_message(result.error) };
  }
  return { kind: "sent" };
}

export async function verify_email_otp(supabase_client, email, otp) {
  if (!is_six_digit_otp(otp)) {
    return { kind: "error", message: "이메일로 받은 6자리 코드를 입력하세요." };
  }
  const result = await supabase_client.auth.verifyOtp({ email, token: otp, type: "email" });
  if (result.error !== null) {
    return { kind: "error", message: auth_error_message(result.error) };
  }
  return { kind: "verified", session: result.data.session };
}
