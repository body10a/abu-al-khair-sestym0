import { useState } from "react";
import "./Login.css";

function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const text = await response.text();
      let data = {};
      try { data = text ? JSON.parse(text) : {}; } catch { /* keep the default value */ }

      // Authentication is server-authoritative. Never accept a fallback
      // credential in the browser and never persist the password in
      // localStorage. This guarantees that the same credentials are checked
      // for every device using the shared deployment.
      if (!response.ok) {
        setError(data.message || "اسم المستخدم أو كلمة المرور غير صحيحة");
        return;
      }

      const session = {
        ok: true,
        username: data.username || username.trim(),
        shopName: data.shopName,
        language: data.language,
        theme: data.theme,
      };

      localStorage.setItem("admin_username", session.username);
      localStorage.setItem("admin_session", "1");
      if (session.language) localStorage.setItem("app_language", session.language);
      if (session.theme) localStorage.setItem("app_theme", session.theme);
      if (session.shopName) localStorage.setItem("shop_name", session.shopName);
      setError("");
      onLogin(session);
    } catch {
      setError("تعذر الاتصال بالسيرفر. لم يتم تسجيل الدخول");
    }
  };

  return (
    <div className="login-page">

      <div className="login-box">

        <div className="login-logo">
          🎮
        </div>

        <h1>
          ABU AL-KHAIR
        </h1>

        <h2>
          GAMING SHOP
        </h2>

        <p className="login-subtitle">
          نظام إدارة الأجهزة والعملاء
        </p>

        <form onSubmit={handleSubmit}>

          <label>
            اسم المستخدم
          </label>

          <input
            type="text"
            placeholder="اكتب اسم المستخدم"
            value={username}
            onChange={(e) =>
              setUsername(e.target.value)
            }
            autoComplete="username"
          />

          <label>
            كلمة المرور
          </label>

          <input
            type="password"
            placeholder="اكتب كلمة المرور"
            value={password}
            onChange={(e) =>
              setPassword(e.target.value)
            }
            autoComplete="current-password"
          />

          {error && (
            <div className="login-error">
              {error}
            </div>
          )}

          <button type="submit">
            تسجيل الدخول
          </button>

        </form>

        <div className="login-footer">
          ABU AL-KHAIR GAMING SHOP © 2026
        </div>

      </div>

    </div>
  );
}

export default Login;