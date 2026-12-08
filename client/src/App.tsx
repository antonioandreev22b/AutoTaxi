import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "./lib/supabase";
import { getAuthErrorMessage } from "./lib/authErrors";
import { isValidRole } from "./lib/permissions";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import ResetPassword from "./pages/ResetPassword";

type Profile = {
  id: string;
  full_name: string;
  role: string;
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(
    () => window.location.pathname.replace(/\/$/, "") === "/reset-password"
  );
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        setSession(newSession);
        if (event === "PASSWORD_RECOVERY" && newSession) {
          setRecoveryMode(true);
          setRecoveryUserId(newSession.user.id);
          setProfile(null);
          setError("");
          window.history.replaceState(null, "", "/reset-password");
        }
        if (event === "INITIAL_SESSION") setLoading(false);
        if (event === "SIGNED_OUT") {
          setRecoveryUserId(null);
          setProfile(null);
          setError("");
        }
      }
    );
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    setProfile(null);
    setError("");
    async function loadProfile() {
      if (!userId || recoveryMode) return;
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name, role")
          .eq("id", userId)
          .single();
        if (!active) return;
        if (error) {
          setError(getAuthErrorMessage(error));
          return;
        }
        setProfile(data);
      } catch (err) {
        if (!active) return;
        setError(getAuthErrorMessage(err));
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [userId, recoveryMode]);

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setError(getAuthErrorMessage(error));
      return;
    }
    if (userId) {
      try {
        const prefix = `autotaxi:page:${userId}:`;
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const key = sessionStorage.key(i);
          if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
        }
      } catch {
        // Браузърът може да ограничава sessionStorage.
      }
    }
  }

  async function returnToLogin() {
    setError("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      setSession(null);
      setRecoveryUserId(null);
      setProfile(null);
      window.history.replaceState(null, "", "/");
      setRecoveryMode(false);
    } catch (err) {
      setError(getAuthErrorMessage(err));
    }
  }

  if (loading) return <h2>Зареждане...</h2>;

  if (recoveryMode) {
    return (
      <>
        <ResetPassword
          recoveryReady={!!userId && recoveryUserId === userId}
          onReturnToLogin={() => { void returnToLogin(); }}
        />
        {error && <p role="alert" style={{ color: "#b91c1c", textAlign: "center" }}>{error}</p>}
      </>
    );
  }

  if (error) {
    return (
      <main style={{ padding: "40px", color: "red" }}>
        <h2>Възникна грешка</h2>
        <p>{error}</p>
        <button onClick={handleLogout}>Изход</button>
      </main>
    );
  }
  if (!session) return <Auth />;
  if (!profile || profile.id !== userId) return <h2>Зареждане на профила...</h2>;

  if (!isValidRole(profile.role)) {
    return (
      <main style={{ padding: "40px", color: "#b91c1c" }}>
        <h2>Отказан достъп</h2>
        <p>Потребителската роля е невалидна. Свържете се с администратор.</p>
        <button type="button" onClick={handleLogout}>Изход</button>
      </main>
    );
  }

  return (
    <Dashboard
      key={`${profile.id}:${profile.role}`}
      userId={profile.id}
      fullName={profile.full_name}
      role={profile.role}
      onLogout={handleLogout}
    />
  );
}

export default App;
