export function is_six_digit_otp(otp) {
  return /^\d{6}$/.test(otp);
}

function auth_error_message(error) {
  const message = error?.message?.toLowerCase() ?? "";
  const status_code = error?.status ?? error?.statusCode;
  if (status_code === 429 || message.includes("rate limit")) {
    return "Too many requests. Please wait before requesting another code.";
  }
  if (message.includes("expired")) {
    return "This code has expired. Request a new code and try again.";
  }
  if (message.includes("invalid") || message.includes("token")) {
    return "That code is not valid. Check the six digits and try again.";
  }
  return "We could not contact sign-in. Check your connection and try again.";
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
    return { kind: "error", message: "Enter the six-digit code from your email." };
  }
  const result = await supabase_client.auth.verifyOtp({ email, token: otp, type: "email" });
  if (result.error !== null) {
    return { kind: "error", message: auth_error_message(result.error) };
  }
  return { kind: "verified", session: result.data.session };
}
