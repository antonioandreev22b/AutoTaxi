import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LockKeyhole, CheckCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { getAuthErrorMessage } from "../lib/authErrors";
import { PASSWORD_MIN_LENGTH, getPasswordRequirements, getPasswordStrength, isPasswordValid, getPasswordValidationError } from "../lib/passwordValidation";

type ResetPasswordProps = {
  recoveryReady: boolean;
  onReturnToLogin: () => void;
};

export default function ResetPassword({ recoveryReady, onReturnToLogin }: ResetPasswordProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  const requirements = getPasswordRequirements(password);
  const strength = getPasswordStrength(password);

  async function finishSignOut() {
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) throw error;
    setSignedOut(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || changed || !recoveryReady) return;
    setError("");
    const validationError = getPasswordValidationError(password, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    let updated = false;
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) throw { code: "session_not_found" };
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      updated = true;
      setChanged(true);
      setPassword("");
      setConfirmPassword("");
      await finishSignOut();
    } catch (err) {
      setError(updated ? "Паролата е променена, но изходът не завърши. " + getAuthErrorMessage(err)
        : getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function retrySignOut() {
    if (loading) return;
    setLoading(true);
    setError("");
    try { await finishSignOut(); }
    catch (err) { setError("Изходът не завърши. " + getAuthErrorMessage(err)); }
    finally { setLoading(false); }
  }

  return (
    <main className="reset-page">
      <section className="reset-card">
        <h1>AutoTaxi</h1>
        <p className="reset-subtitle">Intelligent Mobility Platform</p>
        {changed ? (
          <>
            <CheckCircle className="reset-success-icon" size={48} />
            <h2>Паролата е променена</h2>
            <p className="reset-description">{signedOut ? "Можеш да влезеш с новата си парола." : "Завърши изхода от сесията."}</p>
            <button className="reset-submit" disabled={loading} onClick={signedOut ? onReturnToLogin : retrySignOut}>
              {loading ? "Моля, изчакай..." : signedOut ? "Обратно към вход" : "Повтори изхода"}
            </button>
          </>
        ) : !recoveryReady ? (
          <>
            <h2>Невалиден линк</h2>
            <p className="reset-description">Линкът не е валиден или сесията е изтекла. Заяви нов линк за възстановяване.</p>
            <button className="reset-submit" onClick={onReturnToLogin}>Обратно към вход</button>
          </>
        ) : (
          <>
            <LockKeyhole className="reset-lock" size={36} />
            <h2>Създай нова парола</h2>
            <p className="reset-description">Въведи нова парола за своя профил.</p>
            <form onSubmit={handleSubmit}>
              <div className="reset-field">
                <label htmlFor="new-password">Нова парола</label>
                <div className="reset-wrapper">
                  <input id="new-password" type={showPassword ? "text" : "password"} value={password}
                    onChange={e => setPassword(e.target.value)} minLength={PASSWORD_MIN_LENGTH} required disabled={loading}
                    autoComplete="new-password" placeholder="Минимум 8 символа" />
                  <button type="button" className="reset-toggle" aria-label={showPassword ? "Скрий паролата" : "Покажи паролата"}
                    onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                </div>
              </div>
              {password.length > 0 && <div className="reset-strength">
                <div className="reset-track"><div style={{ width: strength.width, background: strength.color }} /></div>
                <span style={{ color: strength.color }}>Изисквания: {strength.label}</span>
              </div>}
              <div className="reset-requirements">
                <strong>Изисквания към паролата</strong>
                {requirements.map(rule => (
                  <div key={rule.id} style={{ color: rule.met ? "#15803d" : "#64748b" }}>
                    <span aria-hidden="true">{rule.met ? "✓" : "○"}</span> {rule.label}
                    <span className="reset-rule-status"> — {rule.met ? "изпълнено" : "неизпълнено"}</span>
                  </div>
                ))}
                <span role="status">{strength.score} от 5 изпълнени условия</span>
              </div>
              <div className="reset-field">
                <label htmlFor="repeat-password">Потвърди паролата</label>
                <div className="reset-wrapper">
                  <input id="repeat-password" type={showConfirmPassword ? "text" : "password"} value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)} required disabled={loading}
                    autoComplete="new-password" placeholder="Въведи паролата отново" />
                  <button type="button" className="reset-toggle" aria-label={showConfirmPassword ? "Скрий потвърждението" : "Покажи потвърждението"}
                    onClick={() => setShowConfirmPassword(v => !v)}>{showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                </div>
                {confirmPassword && <span className="reset-match" style={{ color: password === confirmPassword ? "#15803d" : "#b91c1c" }}>
                  {password === confirmPassword ? "Паролите съвпадат." : "Паролите не съвпадат."}
                </span>}
              </div>
              <button type="submit" className="reset-submit" disabled={loading || !isPasswordValid(password) || password !== confirmPassword}>
                {loading ? "Моля, изчакай..." : "Запази паролата"}
              </button>
            </form>
          </>
        )}
        {error && <p className="reset-error" role="alert">{error}</p>}
      </section>
      <style>{`
        .reset-page { min-height:100dvh; display:flex; align-items:center; justify-content:center; padding:24px; box-sizing:border-box; background:#f4f6fa; color:#172033; font-family:Arial,sans-serif; }
        .reset-card { width:100%; max-width:420px; padding:32px; box-sizing:border-box; background:#fff; border-radius:20px; box-shadow:0 12px 40px rgba(15,23,42,.09); }
        .reset-card h1 { margin:0; text-align:center; color:#2563eb; font-size:34px; font-weight:800; }
        .reset-subtitle { text-align:center; color:#64748b; font-size:13px; margin:8px 0 28px; }
        .reset-card h2 { font-size:23px; text-align:center; margin:12px 0; color:#172033; }
        .reset-description { text-align:center; color:#64748b; font-size:14px; margin:0 0 24px; }
        .reset-lock,.reset-success-icon { display:block; margin:0 auto; color:#2563eb; }
        .reset-success-icon { color:#16a34a; }
        .reset-card form { display:flex; flex-direction:column; gap:16px; }
        .reset-field { display:flex; flex-direction:column; gap:7px; text-align:left; }
        .reset-field label { font-size:13px; font-weight:600; color:#334155; }
        .reset-wrapper { position:relative; width:100%; }
        .reset-field input { width:100%; height:46px; padding:0 45px 0 13px; box-sizing:border-box; border:1px solid #d5dce6; border-radius:9px; background:#fff; color:#172033; font-size:14px; outline:none; }
        .reset-field input:focus { border-color:#2563eb; box-shadow:0 0 0 3px rgba(37,99,235,.1); }
        .reset-toggle { position:absolute; right:8px; top:50%; transform:translateY(-50%); display:flex; padding:5px; background:transparent; color:#64748b; border:none; cursor:pointer; }
        .reset-strength { display:flex; flex-direction:column; gap:6px; margin-top:-6px; font-size:12px; }
        .reset-track { height:5px; background:#e2e8f0; border-radius:10px; overflow:hidden; }
        .reset-track div { height:100%; border-radius:10px; transition:width .25s,background .25s; }
        .reset-requirements { display:flex; flex-direction:column; gap:7px; padding:12px; border-radius:9px; background:#f1f5f9; font-size:12px; text-align:left; }
        .reset-requirements strong { font-size:13px; }
        .reset-rule-status { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
        .reset-match { font-size:12px; }
        .reset-submit { width:100%; min-height:46px; border:none; border-radius:9px; background:#2563eb; color:#fff; font-size:15px; font-weight:600; cursor:pointer; }
        .reset-submit:hover:not(:disabled) { background:#1d4ed8; }
        .reset-submit:disabled { opacity:.5; cursor:not-allowed; }
        .reset-error { padding:12px; margin:16px 0 0; border-radius:8px; font-size:13px; line-height:1.5; background:#fef2f2; color:#b91c1c; border:1px solid #fecaca; }
        @media(max-width:480px) { .reset-page { padding:12px; } .reset-card { padding:20px 12px; } .reset-card h1 { font-size:30px; } }
      `}</style>
    </main>
  );
}
