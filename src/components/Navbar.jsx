import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { BRAND } from "../config/brand";
import { useAuth } from "../auth/useAuth";
import { LANGUAGES, useLang } from "../i18n";

export default function Navbar() {
  const { user } = useAuth();
  const { lang, setLang, t } = useLang();
  const [unreadCount, setUnreadCount] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }

    let channel;

    const fetchUnread = async () => {
      const { data: convoRows, error: convoError } = await supabase
        .from("conversations")
        .select("id")
        .or(`user_a.eq.${user.id},user_b.eq.${user.id}`);

      if (convoError) return;

      const ids = (convoRows || []).map((row) => row.id);
      if (ids.length === 0) {
        setUnreadCount(0);
        return;
      }

      const { count, error } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", ids)
        .is("read_at", null)
        .neq("sender_id", user.id);

      if (!error && typeof count === "number") {
        setUnreadCount(count);
      }
    };

    fetchUnread();

    channel = supabase
      .channel(`messages:unread:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `receiver_id=eq.${user.id}`,
        },
        () => {
          fetchUnread();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `receiver_id=eq.${user.id}`,
        },
        () => {
          fetchUnread();
        }
      )
      .subscribe();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <Link to="/">
          <h1>{BRAND.name}</h1>
          <p>{t("brand.tagline")}</p>
        </Link>
      </div>

      <div className="navbar-right">
        {/* Always visible */}
        <Link to="/">{t("nav.home")}</Link>
        <Link to="/tasks">{t("nav.browse")}</Link>
        <Link to="/map">{t("nav.map")}</Link>

        {/* Visible ONLY when logged in */}
        {user && (
          <>
            <Link to="/add-task">{t("nav.addTask")}</Link>
            <Link to="/profile">{t("nav.profile")}</Link>
            {/* <Link to="/social">Social</Link>   👈 HIDDEN */}
            {/* <Link to="/courses">Courses</Link> 👈 HIDDEN */}
            <Link to="/chat" style={{ position: "relative" }}>
              {t("nav.chat")}
              {unreadCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: "-6px",
                    right: "-12px",
                    background: "#7c3aed",
                    color: "#fff",
                    borderRadius: "999px",
                    padding: "0.1rem 0.4rem",
                    fontSize: "0.7rem",
                    fontWeight: 600,
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </Link>
          </>
        )}

        {/* Auth buttons */}
        {!user ? (
          <div className="auth-buttons">
            <Link to="/login" className="login-btn">
              {t("nav.login")}
            </Link>
            <Link to="/signup" className="login-btn">
              {t("nav.register")}
            </Link>
          </div>
        ) : (
          <button onClick={handleLogout} className="login-btn">
            {t("nav.logout")}
          </button>
        )}

        <span className="lang-switch" role="group" aria-label={t("nav.language")}>
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              title={l.name}
              aria-pressed={lang === l.code}
              className={lang === l.code ? "lang-btn lang-btn--on" : "lang-btn"}
              onClick={() => setLang(l.code)}
            >
              {l.label}
            </button>
          ))}
        </span>
      </div>
    </nav>
  );
}
