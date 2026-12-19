
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Heart, Home, Users } from "lucide-react";
import "../css/Welcome.css";
import { motion } from "framer-motion";
import { apiRequest, clearToken, getToken } from "../api/client";
import { getDashboardPathForAccount } from "../utils/sessionRouting";

function Welcome() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const token = getToken();
    if (!token) return undefined;

    apiRequest("/api/auth/me", { token })
      .then((session) => {
        if (!active) return;
        const path = getDashboardPathForAccount(session?.account);
        if (!path) {
          clearToken();
          return;
        }
        navigate(path, { replace: true });
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401 || error.status === 403) clearToken();
      });

    return () => { active = false; };
  }, [navigate]);

  return (
    <motion.main
        className="welcome-page"
        initial={{
            opacity: 0,
            scale: 1.04,
            y: 20
        }}
        animate={{
            opacity: 1,
            scale: 1,
            y: 0
        }}
        exit={{
            opacity: 0,
            scale: 0.96,
            y: -15
        }}
        transition={{
            duration: 0.45,
            ease: [0.22, 1, 0.36, 1]
        }}
        >

      <div className="ambient ambient-one"></div>
      <div className="ambient ambient-two"></div>

      <header className="welcome-header">
        <div className="brand">
          <div className="brand-icon">
            <Home size={24} />
          </div>
          <span>Shimu Hostel</span>
        </div>

        <span className="header-caption">
          A Place to Belong
        </span>
      </header>

      <section className="hero">

        <div className="hero-content">

          <div className="welcome-label">
            <span className="live-dot"></span>
            YOUR HOME AWAY FROM HOME
          </div>

          <h1>
            More Than a Hostel,
            <span> It's a Family.</span>
          </h1>

          <p className="hero-description">
            A welcoming place where students live, learn,
            share everyday moments and build lifelong
            friendships. Shimu Hostel brings together
            comfort, companionship and a sense of home.
          </p>

          <div className="hero-features">
            <div>
              <Users size={19} />
              <span>Friendly Community</span>
            </div>

            <div>
              <Heart size={19} />
              <span>Comfortable Living</span>
            </div>
          </div>

          <button
            className="get-in-button"
            onClick={() => navigate("/login")}
          >
            Get In
            <ArrowRight size={20} />
          </button>

          <p className="hero-note">
            A little place filled with big memories.
          </p>

        </div>

        <div className="hero-visual">

          <div className="image-main">
            <img
              src="https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=1000"
              alt="Comfortable shared living space"
            />
          </div>

          <div className="image-small image-top">
            <img
              src="https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=500"
              alt="Study and community space"
            />
          </div>

          <div className="image-small image-bottom">
            <img
              src="https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=500"
              alt="Friends spending time together"
            />
          </div>

          <div className="floating-card">
            <span className="floating-icon">✦</span>
            <div>
              <strong>Feel at Home</strong>
              <small>Live. Learn. Grow.</small>
            </div>
          </div>

        </div>

      </section>

      <footer className="welcome-footer">
        <span>© Shimu Hostel</span>
        <span>Made for a better living experience.</span>
      </footer>

    </motion.main>
  );
}

export default Welcome;
