
import { useRef, useState, type FormEvent } from "react";
import HCaptcha from "@hcaptcha/react-hcaptcha";
import { Eye, EyeOff, CheckCircle2, Circle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { getAuthErrorMessage } from "../lib/authErrors";
import { PASSWORD_MIN_LENGTH, getPasswordRequirements, getPasswordStrength, getPasswordValidationError } from "../lib/passwordValidation";

export default function Auth() {
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const isRegister = mode === "register";
  const isForgot = mode === "forgot";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [captchaToken, setCaptchaToken] =
    useState<string | null>(null);

  const captchaRef = useRef<HCaptcha>(null);

  const siteKey = import.meta.env.VITE_HCAPTCHA_SITE_KEY;

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function resetCaptcha() {
    setCaptchaToken(null);
    captchaRef.current?.resetCaptcha();
  }

  const strength = getPasswordStrength(password);
  const requirements = getPasswordRequirements(password);
  const passwordError = getPasswordValidationError(password, confirmPassword);

  function switchMode(nextMode: "login" | "register" | "forgot") {
    setMode(nextMode);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setMessage("");
    setError("");
    resetCaptcha();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setMessage("");
    setError("");

    if (isRegister) {
      if (!fullName.trim()) {
        setError("Моля, въведи своето име.");
        return;
      }

      if (passwordError) {
        setError(passwordError);
        return;
      }
    }

    if (!siteKey) {
      setError("Липсва hCaptcha Site Key.");
      return;
    }

    if (!captchaToken) {
      setError("Моля, премини CAPTCHA проверката.");
      return;
    }

    setLoading(true);

    try {
      if (isForgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: "http://autotaxi.test:5173/reset-password",
            captchaToken,
          }
        );
        if (error) {
          if (error.status === 429) {
            setError("Твърде много заявки. Опитай по-късно.");
            return;
          }
          if (error.code !== "user_not_found") {
            setError("Заявката не можа да бъде обработена. Опитай отново.");
            return;
          }
        }
        setMessage("Ако съществува акаунт с този имейл, ще получиш линк за възстановяване на паролата.");
      } else if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            captchaToken,
            data: {
              full_name: fullName.trim(),
            },
          },
        });

        if (error) throw error;

        if (!data.session) {
          setMessage(
            "Провери имейла си за потвърждение на регистрацията."
          );
        } else {
          setMessage("Регистрацията е успешна!");
        }

        setPassword("");
        setConfirmPassword("");
      } else {
        const { error } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
            options: {
              captchaToken,
            },
          });

        if (error) throw error;

        setMessage("Успешно влизане в AutoTaxi!");
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      resetCaptcha();
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>AutoTaxi</h1>

        <p className="auth-subtitle">
          Intelligent Mobility Platform
        </p>

        <h2>
          {isForgot ? "Забравена парола" : isRegister ? "Създай профил" : "Вход в системата"}
        </h2>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <div className="auth-field">
              <label htmlFor="full-name">Име и фамилия</label>

              <input
                id="full-name"
                type="text"
                placeholder="Твоето име"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                disabled={loading}
                required
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="email">Имейл адрес</label>

            <input
              id="email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={loading}
              required
            />
          </div>

          {!isForgot && (
          <div className="auth-field">
            <label htmlFor="password">Парола</label>

            <div className="password-wrapper">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder={
                  isRegister
                    ? "Минимум 8 символа"
                    : "Въведи паролата си"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={isRegister ? PASSWORD_MIN_LENGTH : undefined}
                autoComplete={
                  isRegister ? "new-password" : "current-password"
                }
                disabled={loading}
                required
              />

              <button
                type="button"
                className="password-toggle"
                aria-label={
                  showPassword ? "Скрий паролата" : "Покажи паролата"
                }
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>
          </div>

          )}

          {mode === "login" && (
            <button type="button" className="auth-forgot" disabled={loading} onClick={() => switchMode("forgot")}>
              Забравена парола?
            </button>
          )}

          {isForgot && <p className="auth-hint">Въведи имейла на своя профил, за да получиш линк за възстановяване.</p>}

          {isRegister && (
            <div className="password-strength">
              <div className="strength-track">
                <div
                  className="strength-fill"
                  style={{
                    width: strength.width,
                    backgroundColor: strength.color,
                  }}
                />
              </div>

              <span style={{ color: strength.color }}>
                Изисквания: {strength.label}
              </span>
            </div>
          )}

          {isRegister && (
            <div className="password-requirements">
              <strong>Изисквания към паролата</strong>
              <ul>
                {requirements.map((rule) => (
                  <li key={rule.id} className={rule.met ? "requirement-met" : "requirement-pending"}>
                    {rule.met ? <CheckCircle2 size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
                    <span>{rule.label}<span className="requirement-status"> — {rule.met ? "изпълнено" : "неизпълнено"}</span></span>
                  </li>
                ))}
              </ul>
              <span role="status">{requirements.filter((rule) => rule.met).length} от {requirements.length} изпълнени условия</span>
            </div>
          )}

          {isRegister && (
            <div className="auth-field">
              <label htmlFor="confirm-password">
                Потвърди паролата
              </label>

              <div className="password-wrapper">
                <input
                  id="confirm-password"
                  type={
                    showConfirmPassword ? "text" : "password"
                  }
                  placeholder="Въведи паролата отново"
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value)
                  }
                  autoComplete="new-password"
                  disabled={loading}
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  aria-label={
                    showConfirmPassword
                      ? "Скрий потвърждението"
                      : "Покажи потвърждението"
                  }
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>

              {confirmPassword.length > 0 && (
                <span
                  className={
                    password === confirmPassword
                      ? "password-match"
                      : "password-mismatch"
                  }
                >
                  {password === confirmPassword
                    ? "Паролите съвпадат."
                    : "Паролите не съвпадат."}
                </span>
              )}
            </div>
          )}

          <div className="captcha-container">
            {siteKey ? (
              <HCaptcha
                ref={captchaRef}
                sitekey={siteKey}
                languageOverride="bg"
                onVerify={(token) => {
                  setCaptchaToken(token);
                  setError("");
                }}
                onExpire={() => {
                  setCaptchaToken(null);
                  setError(
                    "CAPTCHA проверката изтече. Опитай отново."
                  );
                }}
                onError={() => {
                  setCaptchaToken(null);
                  setError(
                    "CAPTCHA не можа да се зареди. Опитай отново."
                  );
                }}
              />
            ) : (
              <p className="auth-error">
                Липсва VITE_HCAPTCHA_SITE_KEY в .env файла.
              </p>
            )}
          </div>

          <button
            className="auth-submit"
            type="submit"
            disabled={loading || !captchaToken || (isRegister && Boolean(passwordError))}
          >
            {loading
              ? "Моля, изчакай..."
              : isForgot
                ? "Изпрати линк"
                : isRegister
                ? "Регистрация"
                : "Вход"}
          </button>
        </form>

        {message && (
          <p className="auth-success" role="status">
            {message}
          </p>
        )}

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          className="auth-switch"
          onClick={() => switchMode(mode === "login" ? "register" : "login")}
          disabled={loading}
        >
          {isForgot ? "Обратно към вход" : isRegister
            ? "Вече имаш профил? Влез"
            : "Нямаш профил? Регистрирай се"}
        </button>
      </div>

      <style>{`
        .auth-page {
          min-height: 100dvh;
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 24px;
          box-sizing: border-box;
          background: #f4f6fa;
          font-family: Arial, sans-serif;
          color: #172033;
        }

        .auth-card {
          width: 100%;
          max-width: 420px;
          padding: 32px;
          box-sizing: border-box;
          border-radius: 20px;
          background: #ffffff;
          box-shadow: 0 12px 40px rgba(15, 23, 42, 0.09);
        }

        .auth-card h1 {
          margin: 0;
          text-align: center;
          color: #2563eb;
          font-size: 34px;
          font-weight: 800;
        }

        .auth-subtitle {
          text-align: center;
          color: #64748b;
          font-size: 13px;
          margin: 8px 0 28px;
        }

        .auth-card h2 {
          font-size: 23px;
          text-align: center;
          margin: 0 0 24px;
        }

        .auth-card form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .auth-field {
          display: flex;
          flex-direction: column;
          gap: 7px;
          text-align: left;
        }

        .auth-field label {
          font-size: 13px;
          font-weight: 600;
          color: #334155;
        }

        .auth-field input {
          width: 100%;
          height: 46px;
          padding: 0 13px;
          box-sizing: border-box;
          border: 1px solid #d5dce6;
          border-radius: 9px;
          background: #ffffff;
          color: #172033;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .auth-field input:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
        }

        .password-wrapper {
          position: relative;
          width: 100%;
        }

        .password-wrapper input {
          padding-right: 45px;
        }

        .password-toggle {
          position: absolute;
          right: 8px;
          top: 50%;
          transform: translateY(-50%);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 5px;
          background: transparent;
          color: #64748b;
          border: none;
          cursor: pointer;
        }

        .password-strength {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-top: -6px;
          text-align: left;
          font-size: 12px;
        }

        .strength-track {
          height: 5px;
          background: #e2e8f0;
          border-radius: 10px;
          overflow: hidden;
        }

        .strength-fill {
          height: 100%;
          border-radius: 10px;
          transition: width 0.25s, background-color 0.25s;
        }

        .password-requirements {
          padding: 12px;
          background: #f1f5f9;
          border-radius: 9px;
          font-size: 13px;
          text-align: left;
          color: #334155;
        }
        .password-requirements ul { list-style: none; padding: 0; margin: 8px 0; display: grid; gap: 7px; }
        .password-requirements li { display: flex; align-items: center; gap: 7px; }
        .password-requirements li svg { flex-shrink: 0; }
        .requirement-met { color: #15803d; }
        .requirement-pending { color: #475569; }
        .requirement-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

        .password-match {
          color: #16a34a;
          font-size: 12px;
        }

        .password-mismatch {
          color: #dc2626;
          font-size: 12px;
        }

        .captcha-container {
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 78px;
          margin: 4px 0;
        }

        .auth-submit {
          width: 100%;
          min-height: 46px;
          border: none;
          border-radius: 9px;
          background: #2563eb;
          color: white;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s;
        }

        .auth-submit:hover:not(:disabled) {
          background: #1d4ed8;
        }

        .auth-submit:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .auth-forgot {
          align-self: flex-end;
          background: transparent;
          border: none;
          color: #2563eb;
          font-size: 13px;
          cursor: pointer;
          padding: 0;
        }
        .auth-forgot:hover:not(:disabled) { text-decoration: underline; }
        .auth-hint { margin: 0; color: #64748b; font-size: 13px; line-height: 1.5; }

        .auth-switch {
          display: block;
          width: 100%;
          margin-top: 20px;
          padding: 8px 0;
          border: none;
          background: transparent;
          color: #2563eb;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
        }

        .auth-switch:hover:not(:disabled) {
          text-decoration: underline;
        }

        .auth-error,
        .auth-success {
          padding: 12px;
          margin: 16px 0 0;
          border-radius: 8px;
          font-size: 13px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .auth-error {
          background: #fef2f2;
          color: #b91c1c;
          border: 1px solid #fecaca;
        }

        .auth-success {
          background: #f0fdf4;
          color: #15803d;
          border: 1px solid #bbf7d0;
        }

        @media (max-width: 480px) {
          .auth-page {
            padding: 12px;
          }

          .auth-card {
            padding: 20px 12px;
          }

          .auth-card h1 {
            font-size: 30px;
          }
        }
      `}</style>
    </main>
  );
}
