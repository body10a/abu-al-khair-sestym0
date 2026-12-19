import { useState } from "react";

function Settings({ settings, setSettings }) {
  const [username, setUsername] = useState(
    localStorage.getItem("admin_username") || "admin"
  );

  const [currentPassword, setCurrentPassword] =
    useState("");

  const [newPassword, setNewPassword] =
    useState("");

  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [shopName, setShopName] = useState(
    localStorage.getItem("shop_name") ||
      "ABU AL-KHAIR GAMING SHOP"
  );

  const changeTheme = async (theme) => {
    const previousTheme = settings.theme;
    if (previousTheme === theme) return;

    // Apply locally first for an instant visual response, then confirm the
    // same value with the shared server. If the server rejects it, roll back.
    setSettings((prev) => ({ ...prev, theme }));
    localStorage.setItem("app_theme", theme);

    try {
      const response = await fetch("/api/settings/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme }),
      });

      const text = await response.text();
      let data = {};
      try { data = text ? JSON.parse(text) : {}; } catch { /* keep the default value */ }

      if (!response.ok) {
        setSettings((prev) => ({ ...prev, theme: previousTheme }));
        localStorage.setItem("app_theme", previousTheme);
        alert(data.message || "تعذر تغيير المظهر");
        return;
      }

      const savedTheme = data.theme || theme;
      setSettings((prev) => ({ ...prev, theme: savedTheme }));
      localStorage.setItem("app_theme", savedTheme);
    } catch {
      setSettings((prev) => ({ ...prev, theme: previousTheme }));
      localStorage.setItem("app_theme", previousTheme);
      alert("تعذر الاتصال بالسيرفر. لم يتم تغيير المظهر");
    }
  };

  const saveAccount = async () => {
    if (!username.trim()) {
      alert("اسم المستخدم مطلوب");
      return;
    }
    if (!currentPassword) {
      alert("اكتب كلمة السر الحالية");
      return;
    }
    if (!newPassword) {
      alert("اكتب كلمة السر الجديدة");
      return;
    }
    if (newPassword.length < 4) {
      alert("كلمة السر يجب أن تكون 4 أحرف أو أرقام على الأقل");
      return;
    }
    if (newPassword !== confirmPassword) {
      alert("تأكيد كلمة السر غير مطابق");
      return;
    }

    try {
      const response = await fetch("/api/settings/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          currentUsername: localStorage.getItem("admin_username") || "admin",
          currentPassword,
          username: username.trim(),
          newPassword,
        }),
      });

      const text = await response.text();
      let data = {};
      try { data = text ? JSON.parse(text) : {}; } catch {
        data = { message: text || "فشل حفظ بيانات الدخول" };
      }

      if (!response.ok) {
        alert(data.message || "فشل حفظ بيانات الدخول");
        return;
      }

      localStorage.setItem("admin_username", data.username || username.trim());
      localStorage.removeItem("admin_password");
      setUsername(data.username || username.trim());
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      alert("تم تغيير بيانات الدخول بنجاح على كل الأجهزة");
    } catch (error) {
      alert(error?.message || "تعذر الاتصال بالسيرفر. لم يتم تغيير كلمة السر");
    }
  };

  const saveShopName = async () => {
    if (!shopName.trim()) {
      alert("اسم المحل مطلوب");
      return;
    }

    try {
      const response = await fetch("/api/settings/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shopName: shopName.trim() }),
      });
      const text = await response.text();
      const data = text ? JSON.parse(text) : {};
      if (!response.ok) throw new Error(data.message || "فشل الحفظ");
      localStorage.setItem("shop_name", data.shopName || shopName.trim());
      setSettings((prev) => ({ ...prev, shopName: data.shopName || shopName.trim() }));
      alert("تم حفظ اسم المحل على كل الأجهزة");
    } catch (error) {
      alert(error.message || "تعذر حفظ اسم المحل");
    }
  };

  const resetSettings = async () => {
    const confirmReset = window.confirm(
      "هل أنت متأكد من إعادة جميع الإعدادات للوضع الافتراضي؟"
    );
    if (!confirmReset) return;

    const currentPassword = window.prompt("اكتب كلمة السر الحالية للتأكيد");
    if (currentPassword === null) return;

    try {
      const response = await fetch("/api/settings/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword }),
      });
      const text = await response.text();
      const data = text ? JSON.parse(text) : {};
      if (!response.ok) {
        alert(data.message || "تعذر إعادة الإعدادات");
        return;
      }

      localStorage.setItem("admin_username", "admin");
      localStorage.removeItem("admin_password");
      localStorage.setItem("shop_name", "ABU AL-KHAIR GAMING SHOP");
      localStorage.setItem("app_language", "ar");
      localStorage.setItem("app_theme", "dark");
      setUsername("admin");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShopName("ABU AL-KHAIR GAMING SHOP");
      setSettings({ language: "ar", theme: "dark", shopName: "ABU AL-KHAIR GAMING SHOP" });
      alert("تم إعادة الإعدادات على كل الأجهزة");
    } catch (error) {
      alert(error.message || "تعذر إعادة الإعدادات");
    }
  };

  return (
    <main className="dashboard settings-page">

      <div className="page-header">
        <div>
          <p className="small-title">
            SETTINGS
          </p>

          <h2>
            الإعدادات
          </h2>

          <p>
            تحكم في شكل النظام وبيانات الدخول
            وإعدادات المحل.
          </p>
        </div>
      </div>

      {/* إعدادات النظام */}

      <section className="settings-card">

        <div className="settings-title">
          <div>
            <h3>
              ⚙️ إعدادات النظام
            </h3>

            <p>
              اختر اللغة والمظهر المناسب لك.
            </p>
          </div>
        </div>

        <div className="settings-grid">

          <div className="setting-item">
            <label>
              🌐 اللغة
            </label>

            <select
              value={settings.language}
              onChange={async (e) => {
                const language = e.target.value;

                try {
                  const response = await fetch("/api/settings/preferences", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ language }),
                  });
                  const text = await response.text();
                  let data = {};
                  try { data = text ? JSON.parse(text) : {}; } catch { /* keep the default value */ }

                  if (!response.ok) {
                    alert(data.message || "تعذر تغيير اللغة");
                    return;
                  }

                  setSettings((prev) => ({
                    ...prev,
                    language: data.language || language,
                  }));
                  localStorage.setItem("app_language", data.language || language);
                } catch {
                  alert("تعذر الاتصال بالسيرفر. لم يتم تغيير اللغة");
                }
              }}
            >
              <option value="ar">
                العربية
              </option>

              <option value="en">
                English
              </option>
            </select>
          </div>

          <div className="setting-item">
            <label>
              🌓 المظهر
            </label>

            <div className="theme-switcher" role="group" aria-label="اختيار المظهر">
              <button
                type="button"
                className={`theme-option ${settings.theme === "dark" ? "active" : ""}`}
                aria-pressed={settings.theme === "dark"}
                onClick={() => changeTheme("dark")}
              >
                🌙 <span>داكن</span>
              </button>

              <button
                type="button"
                className={`theme-option ${settings.theme === "light" ? "active" : ""}`}
                aria-pressed={settings.theme === "light"}
                onClick={() => changeTheme("light")}
              >
                ☀️ <span>فاتح</span>
              </button>
            </div>
          </div>

        </div>

      </section>

      {/* بيانات الدخول */}

      <section className="settings-card">

        <div className="settings-title">
          <div>
            <h3>
              🔐 بيانات الدخول
            </h3>

            <p>
              يمكنك تغيير اسم المستخدم وكلمة السر بأمان.
            </p>
          </div>
        </div>

        <div className="settings-grid">

          <div className="setting-item">
            <label>
              👤 اسم المستخدم الجديد
            </label>

            <input
              type="text"
              value={username}
              onChange={(e) =>
                setUsername(e.target.value)
              }
              placeholder="اسم المستخدم"
            />
          </div>

          <div className="setting-item">
            <label>
              🔑 كلمة السر الحالية
            </label>

            <input
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              value={currentPassword}
              onChange={(e) =>
                setCurrentPassword(
                  e.target.value
                )
              }
              placeholder="اكتب كلمة السر الحالية"
            />
          </div>

          <div className="setting-item">
            <label>
              🔐 كلمة السر الجديدة
            </label>

            <input
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              value={newPassword}
              onChange={(e) =>
                setNewPassword(
                  e.target.value
                )
              }
              placeholder="اكتب كلمة السر الجديدة"
            />
          </div>

          <div className="setting-item">
            <label>
              🔐 تأكيد كلمة السر الجديدة
            </label>

            <input
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              value={confirmPassword}
              onChange={(e) =>
                setConfirmPassword(
                  e.target.value
                )
              }
              placeholder="أعد كتابة كلمة السر الجديدة"
            />
          </div>

        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() =>
            setShowPassword(!showPassword)
          }
          style={{
            marginTop: "15px",
          }}
        >
          {showPassword
            ? "🙈 إخفاء كلمات السر"
            : "👁️ إظهار كلمات السر"}
        </button>

        <br />

        <button
          className="main-button settings-save"
          onClick={saveAccount}
        >
          💾 حفظ بيانات الدخول
        </button>

      </section>

      {/* بيانات المحل */}

      <section className="settings-card">

        <div className="settings-title">
          <div>
            <h3>
              🏪 بيانات المحل
            </h3>

            <p>
              تعديل اسم المحل الظاهر في النظام.
            </p>
          </div>
        </div>

        <div className="setting-item">
          <label>
            اسم المحل
          </label>

          <input
            type="text"
            value={shopName}
            onChange={(e) =>
              setShopName(e.target.value)
            }
            placeholder="اسم المحل"
          />
        </div>

        <button
          className="main-button settings-save"
          onClick={saveShopName}
        >
          💾 حفظ اسم المحل
        </button>

      </section>

      {/* إعادة الإعدادات */}

      <section className="settings-card danger-settings">

        <div>
          <h3>
            ⚠️ إعدادات متقدمة
          </h3>

          <p>
            إعادة إعدادات النظام للوضع الافتراضي.
          </p>
        </div>

        <button
          className="reset-settings-button"
          onClick={resetSettings}
        >
          🔄 إعادة الإعدادات الافتراضية
        </button>

      </section>

    </main>
  );
}

export default Settings;