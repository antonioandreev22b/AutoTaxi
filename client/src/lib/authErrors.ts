
const authErrorMessages: Record<string, string> = {
  invalid_credentials:
    "Невалиден имейл адрес или парола.",

  email_not_confirmed:
    "Моля, потвърдете имейл адреса си.",

  user_already_exists:
    "Неуспешна регистрация. Проверете въведените данни.",

  email_exists:
    "Неуспешна регистрация. Проверете въведените данни.",

  weak_password:
    "Паролата не отговаря на изискванията за сигурност.",

  same_password:
    "Новата парола трябва да се различава от старата.",

  over_request_rate_limit:
    "Твърде много опити. Опитайте отново по-късно.",

  over_email_send_rate_limit:
    "Изпратени са твърде много имейли. Опитайте отново по-късно.",

  captcha_failed:
    "Неуспешна CAPTCHA проверка. Опитайте отново.",

  otp_expired:
    "Линкът е невалиден или е изтекъл.",

  flow_state_expired:
    "Сесията за потвърждение е изтекла.",

  flow_state_not_found:
    "Невалидна сесия за потвърждение.",

  session_expired:
    "Вашата сесия е изтекла. Влезте отново.",

  session_not_found:
    "Не е намерена активна сесия. Влезте отново.",

  email_address_invalid:
    "Моля, въведете валиден имейл адрес.",

  signup_disabled:
    "Регистрацията временно не е достъпна.",

  user_banned:
    "Достъпът до акаунта е ограничен.",

  request_timeout:
    "Времето за връзка със сървъра изтече.",

  unexpected_failure:
    "Възникна сървърна грешка. Опитайте отново.",
};

export function getAuthErrorMessage(error: unknown): string {
  const fallback =
    "Възникна неочаквана грешка. Опитайте отново.";

  let code = "";
  let message = "";
  let status: number | undefined;

  if (typeof error === "string") {
    message = error.toLowerCase();
  } else if (error && typeof error === "object") {
    const authError = error as {
      code?: string;
      message?: string;
      status?: number;
    };

    code = authError.code ?? "";
    message = (authError.message ?? "").toLowerCase();
    status = authError.status;
  }

  // Проверка по официалния код на грешката
  if (
    Object.prototype.hasOwnProperty.call(
      authErrorMessages,
      code
    )
  ) {
    return authErrorMessages[code];
  }

  // Допълнителна проверка по текста на грешката
  if (message.includes("invalid login credentials")) {
    return "Невалиден имейл адрес или парола.";
  }

  if (message.includes("email not confirmed")) {
    return "Моля, потвърдете имейл адреса си.";
  }

  if (
    message.includes("user already registered") ||
    message.includes("user already exists")
  ) {
    return "Неуспешна регистрация. Проверете въведените данни.";
  }

  if (
    status === 429 ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  ) {
    return "Твърде много опити. Опитайте отново по-късно.";
  }

  if (message.includes("captcha")) {
    return "Неуспешна CAPTCHA проверка. Опитайте отново.";
  }

  if (
    message.includes("failed to fetch") ||
    message.includes("network error") ||
    message.includes("load failed")
  ) {
    return "Няма връзка със сървъра. Проверете интернет връзката си.";
  }

  if (message.includes("new password should be different")) {
    return "Новата парола трябва да се различава от старата.";
  }

  if (
    message.includes("weak password") ||
    message.includes("password should be")
  ) {
    return "Паролата не отговаря на изискванията за сигурност.";
  }

  if (
    message.includes("expired") ||
    message.includes("invalid token")
  ) {
    return "Линкът или сесията са невалидни или са изтекли.";
  }

  return fallback;
}
