import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Eye, EyeOff, ArrowLeft, Mail, Lock, User, ShieldCheck, Check, X } from "lucide-react";
import { useDispatch } from "react-redux";
import { setUser, setSession } from "@/store/slices/authSlice";
import { clearShops } from "@/store/slices/shopSlice";
import { queryClient } from "@/lib/queryClient";
import { LegalModal } from "@/components/LegalModal";

/* ─────────────────────────────────────────
   Shared Input Field
───────────────────────────────────────── */
function AuthInput({ icon: Icon, type = "text", placeholder, value, onChange, required, disabled, autoComplete, rightEl, ...rest }) {
  return (
    <div className="auth-input-wrap">
      <Icon size={16} className="auth-input-icon" />
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        autoComplete={autoComplete}
        className="auth-input"
        {...rest}
      />
      {rightEl}
    </div>
  );
}

/* ─────────────────────────────────────────
   Password Input (with show/hide)
───────────────────────────────────────── */
function PasswordInput({ placeholder, value, onChange, required, disabled, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <AuthInput
      icon={Lock}
      type={show ? "text" : "password"}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      required={required}
      disabled={disabled}
      autoComplete={autoComplete}
      rightEl={
        <button type="button" className="auth-pw-toggle" onClick={() => setShow((s) => !s)} tabIndex={-1}>
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      }
    />
  );
}

/* ─────────────────────────────────────────
   Login Form
───────────────────────────────────────── */
function LoginForm({ onSwitchToSignup }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Forgot password / unverified OTP recovery
  const [fpMode, setFpMode] = useState(false);
  const [fpEmail, setFpEmail] = useState("");
  const [fpOtp, setFpOtp] = useState("");
  const [fpNewPw, setFpNewPw] = useState("");
  const [fpStep, setFpStep] = useState(1); // 1=enter email, 2=enter otp+new pw
  const [verifyMode, setVerifyMode] = useState(false);
  const [verifyOtp, setVerifyOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const navigate = useNavigate();
  const { toast } = useToast();
  const dispatch = useDispatch();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email: cleanEmail, password });
      queryClient.clear();
      dispatch(clearShops());
      sessionStorage.removeItem("activeShop");
      localStorage.removeItem("activeShop");
      sessionStorage.setItem("token", data.token);
      const user = { id: data.userId, email: data.email || cleanEmail, name: data.name, role: data.role };
      dispatch(setSession({ user, access_token: data.token }));
      navigate("/dashboard");
    } catch (err) {
      const resData = err.response?.data;
      if (resData?.requiresVerification) {
        setVerifyMode(true);
        setResendCooldown(30);
        toast({
          title: "Verification Required",
          description: resData.message || "Please enter the OTP sent to your email."
        });
      } else {
        toast({ title: "Login Failed", description: resData?.message || err.message, variant: "destructive" });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPending = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = verifyOtp.trim();
    if (!cleanOtp) return;
    setLoading(true);
    try {
      const { data } = await api.post("/auth/verify-otp", { email: cleanEmail, otp: cleanOtp });
      queryClient.clear();
      dispatch(clearShops());
      sessionStorage.removeItem("activeShop");
      localStorage.removeItem("activeShop");
      sessionStorage.setItem("token", data.token);
      const user = { id: data.userId, email: data.email || cleanEmail, name: data.name, role: data.role };
      dispatch(setSession({ user, access_token: data.token }));
      toast({ title: "Verified!", description: "Welcome to MartNexus!" });
      navigate("/dashboard");
    } catch (err) {
      toast({ title: "Verification Failed", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleResendPending = async () => {
    if (resendCooldown > 0 || loading) return;
    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const { data } = await api.post("/auth/resend-otp", { email: cleanEmail });
      setResendCooldown(30);
      toast({ title: "OTP Sent", description: data.message || "Check your inbox and spam folder." });
    } catch (err) {
      toast({ title: "Could Not Resend OTP", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: fpEmail });
      setFpStep(2);
      toast({ title: "OTP Sent", description: "Check your email for the reset code." });
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPw = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { email: fpEmail, otp: fpOtp, newPassword: fpNewPw });
      toast({ title: "Password Reset", description: "You can now log in with your new password." });
      setFpMode(false); setFpStep(1); setFpEmail(""); setFpOtp(""); setFpNewPw("");
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  /* ── Unverified Account OTP UI ── */
  if (verifyMode) {
    return (
      <div className="auth-form-inner">
        <button type="button" className="auth-back-btn" onClick={() => { setVerifyMode(false); setVerifyOtp(""); }}>
          <ArrowLeft size={14} /> Back to login
        </button>
        <div className="auth-otp-icon">📬</div>
        <h2 className="auth-form-title">Verify your email</h2>
        <p className="auth-form-sub">Enter the 6-digit code sent to <strong>{email.trim().toLowerCase()}</strong> (also check spam/junk)</p>

        <form onSubmit={handleVerifyPending} className="auth-form-fields">
          <div className="auth-field">
            <label className="auth-label">Verification Code</label>
            <AuthInput icon={ShieldCheck} placeholder="6-digit OTP" value={verifyOtp}
              onChange={e => setVerifyOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} required disabled={loading} />
          </div>
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? <Loader2 size={18} className="spin" /> : "Verify & Sign In →"}
          </button>
          <p className="auth-switch-text">
            Didn&apos;t receive the code?{" "}
            <button type="button" className="auth-switch-link" onClick={handleResendPending} disabled={resendCooldown > 0 || loading}>
              {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : "Resend OTP"}
            </button>
          </p>
        </form>
      </div>
    );
  }

  /* ── Forgot Password UI ── */
  if (fpMode) {
    return (
      <div className="auth-form-inner">
        <button type="button" className="auth-back-btn" onClick={() => { setFpMode(false); setFpStep(1); }}>
          <ArrowLeft size={14} /> Back to login
        </button>
        <h2 className="auth-form-title">Reset your password</h2>
        <p className="auth-form-sub">
          {fpStep === 1 ? "Enter your registered email and we'll send a reset code." : "Enter the OTP from your email and set a new password."}
        </p>

        {fpStep === 1 ? (
          <form onSubmit={handleSendOtp} className="auth-form-fields">
            <div className="auth-field">
              <label className="auth-label">Email address</label>
              <AuthInput icon={Mail} type="email" placeholder="you@example.com" value={fpEmail}
                onChange={e => setFpEmail(e.target.value)} required disabled={loading} />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : "Send OTP →"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPw} className="auth-form-fields">
            <div className="auth-field">
              <label className="auth-label">Email</label>
              <AuthInput icon={Mail} type="email" value={fpEmail} disabled />
            </div>
            <div className="auth-field">
              <label className="auth-label">OTP Code</label>
              <AuthInput icon={ShieldCheck} placeholder="6-digit code" value={fpOtp}
                onChange={e => setFpOtp(e.target.value)} required disabled={loading} />
            </div>
            <div className="auth-field">
              <label className="auth-label">New Password</label>
              <PasswordInput placeholder="New password" value={fpNewPw}
                onChange={e => setFpNewPw(e.target.value)} required disabled={loading} autoComplete="new-password" />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : "Reset Password →"}
            </button>
          </form>
        )}
      </div>
    );
  }

  /* ── Normal Login UI ── */
  return (
    <div className="auth-form-inner">
      <h2 className="auth-form-title">Welcome back</h2>
      <p className="auth-form-sub">Sign in to your MartNexus account</p>

      <form onSubmit={handleLogin} className="auth-form-fields">
        <div className="auth-field">
          <label htmlFor="login-email" className="auth-label">Email address</label>
          <AuthInput icon={Mail} type="email" placeholder="you@example.com"
            value={email} onChange={e => setEmail(e.target.value)} required disabled={loading} autoComplete="email" />
        </div>
        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="login-password" className="auth-label">Password</label>
            <button type="button" className="auth-forgot-link" onClick={() => setFpMode(true)}>
              Forgot password?
            </button>
          </div>
          <PasswordInput placeholder="Your password" value={password}
            onChange={e => setPassword(e.target.value)} required disabled={loading} autoComplete="current-password" />
        </div>
        <button type="submit" className="auth-submit-btn" disabled={loading}>
          {loading ? <Loader2 size={18} className="spin" /> : "Sign In →"}
        </button>
      </form>

      <p className="auth-switch-text">
        Don't have an account?{" "}
        <button type="button" className="auth-switch-link" onClick={onSwitchToSignup}>
          Create one free
        </button>
      </p>
    </div>
  );
}

/* ─────────────────────────────────────────
   Password Strength Helpers
───────────────────────────────────────── */
function getPasswordCriteria(password) {
  return [
    { label: "8+ characters", met: password.length >= 8 },
    { label: "Upper & lowercase letters", met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: "At least one number", met: /[0-9]/.test(password) },
    { label: "Special character (!@#$)", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

function getPasswordStrength(password) {
  if (!password) {
    return { score: 0, label: "", color: "", isStrong: false };
  }
  const criteria = getPasswordCriteria(password);
  const metCount = criteria.filter((c) => c.met).length;

  if (password.length < 8 || metCount <= 1) {
    return { score: 1, label: "Weak", color: "red", isStrong: false };
  } else if (metCount < 4) {
    return { score: 2, label: "Medium", color: "orange", isStrong: false };
  } else {
    return { score: 3, label: "Strong", color: "green", isStrong: true };
  }
}

/* ─────────────────────────────────────────
   Signup Form
───────────────────────────────────────── */
function SignupForm({ onSwitchToLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showOtp, setShowOtp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [activeModal, setActiveModal] = useState(null); // "terms" | "privacy" | null
  const { toast } = useToast();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const strength = getPasswordStrength(password);
  const criteria = getPasswordCriteria(password);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleSignup = async (e) => {
    e.preventDefault();
    if (!strength.isStrong) {
      toast({
        title: "Weak Password",
        description: "Please fulfill all password requirements to create a strong password.",
        variant: "destructive"
      });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    setEmail(cleanEmail);
    setLoading(true);
    try {
      const { data } = await api.post("/auth/register", { email: cleanEmail, password });
      setShowOtp(true);
      setResendCooldown(30);
      toast({
        title: data?.emailSent === false ? "Email Delivery Issue" : "OTP Sent",
        description: data?.message || "Check your email (and spam folder) for the verification code.",
        variant: data?.emailSent === false ? "destructive" : "default"
      });
    } catch (err) {
      toast({ title: "Registration Failed", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const { data } = await api.post("/auth/resend-otp", { email: cleanEmail });
      setResendCooldown(30);
      toast({ title: "OTP Resent", description: data.message || "Check your inbox and spam folder." });
    } catch (err) {
      toast({ title: "Could Not Resend OTP", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    if (cleanOtp.length !== 6) {
      toast({ title: "Invalid OTP", description: "Please enter the 6-digit verification code.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/auth/verify-otp", { email: cleanEmail, otp: cleanOtp });
      
      // Auto-login logic after verification
      queryClient.clear();
      dispatch(clearShops());
      sessionStorage.removeItem("activeShop");
      localStorage.removeItem("activeShop");
      sessionStorage.setItem("token", data.token);
      const user = { id: data.userId, email: data.email || cleanEmail, name: data.name, role: data.role };
      dispatch(setSession({ user, access_token: data.token }));
      
      toast({ title: "Verified!", description: "Welcome to MartNexus!" });
      navigate("/dashboard");
    } catch (err) {
      toast({ title: "Verification Failed", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  if (showOtp) {
    return (
      <div className="auth-form-inner">
        <button type="button" className="auth-back-btn" onClick={() => setShowOtp(false)}>
          <ArrowLeft size={14} /> Go back
        </button>
        <div className="auth-otp-icon">📬</div>
        <h2 className="auth-form-title">Check your inbox</h2>
        <p className="auth-form-sub">We sent a 6-digit code to <strong>{email}</strong> (also check spam/junk)</p>

        <form onSubmit={handleVerify} className="auth-form-fields">
          <div className="auth-field">
            <label className="auth-label">Verification Code</label>
            <AuthInput icon={ShieldCheck} placeholder="6-digit OTP" value={otp}
              onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} required disabled={loading} />
          </div>
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? <Loader2 size={18} className="spin" /> : "Verify & Activate →"}
          </button>
          <p className="auth-switch-text">
            Didn&apos;t receive the code?{" "}
            <button type="button" className="auth-switch-link" onClick={handleResendOtp} disabled={resendCooldown > 0 || loading}>
              {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : "Resend OTP"}
            </button>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="auth-form-inner">
      <h2 className="auth-form-title">Create your account</h2>
      <p className="auth-form-sub">Start managing your inventory for free today</p>

      <form onSubmit={handleSignup} className="auth-form-fields">
        <div className="auth-field">
          <label htmlFor="signup-email" className="auth-label">Email address</label>
          <AuthInput icon={Mail} type="email" placeholder="you@example.com"
            value={email} onChange={e => setEmail(e.target.value)} required disabled={loading} autoComplete="email" />
        </div>
        <div className="auth-field">
          <label htmlFor="signup-password" className="auth-label">Password</label>
          <PasswordInput placeholder="Create a strong password" value={password}
            onChange={e => setPassword(e.target.value)} required disabled={loading} autoComplete="new-password" />

          {password.length > 0 && (
            <div className="auth-pw-strength-wrap">
              <div className="auth-pw-strength-header">
                <span className="auth-pw-strength-title">Password Strength:</span>
                <span className={`auth-pw-strength-label ${strength.color}`}>
                  {strength.label}
                </span>
              </div>
              <div className="auth-pw-strength-bars">
                <div className={`auth-pw-bar ${strength.score >= 1 ? `active-${strength.color}` : ""}`} />
                <div className={`auth-pw-bar ${strength.score >= 2 ? `active-${strength.color}` : ""}`} />
                <div className={`auth-pw-bar ${strength.score >= 3 ? `active-${strength.color}` : ""}`} />
              </div>
              <div className="auth-pw-checklist">
                {criteria.map((item, idx) => (
                  <div key={idx} className={`auth-pw-check-item ${item.met ? "met" : ""}`}>
                    {item.met ? <Check size={13} className="check-icon-met" /> : <X size={13} className="check-icon-unmet" />}
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="auth-terms">
          By signing up you agree to our{" "}
          <button type="button" onClick={() => setActiveModal("terms")} className="auth-terms-link">
            Terms of Service
          </button>{" "}
          and{" "}
          <button type="button" onClick={() => setActiveModal("privacy")} className="auth-terms-link">
            Privacy Policy
          </button>.
        </p>

        <button 
          type="submit" 
          className="auth-submit-btn" 
          disabled={loading || (password.length > 0 && !strength.isStrong)}
        >
          {loading ? <Loader2 size={18} className="spin" /> : "Create Account →"}
        </button>

        {password.length > 0 && !strength.isStrong && (
          <p className="auth-pw-hint">
            * Create a <strong>Strong password</strong> to enable account creation.
          </p>
        )}
      </form>

      <p className="auth-switch-text">
        Already have an account?{" "}
        <button type="button" className="auth-switch-link" onClick={onSwitchToLogin}>
          Sign in
        </button>
      </p>

      {/* ── Terms of Service & Privacy Policy Popups ── */}
      <LegalModal activeModal={activeModal} onClose={() => setActiveModal(null)} />
    </div>
  );
}

/* ─────────────────────────────────────────
   Main Auth Page
───────────────────────────────────────── */
export default function Auth() {
  const [view, setView] = useState("login"); // "login" | "signup"
  const navigate = useNavigate();

  const perks = [
    { icon: "📦", text: "Real-time inventory tracking" },
    { icon: "🏪", text: "Multi-branch POS system" },
    { icon: "📊", text: "Advanced sales analytics" },
    { icon: "🔐", text: "Role-based access control" },
    { icon: "🧾", text: "Instant PDF invoicing" },
    { icon: "🔔", text: "Smart stock alerts" },
  ];

  return (
    <>
      <style>{`
        /* Reset */
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Inter', sans-serif; }

        /* ── Page Shell ── */
        .auth-page {
          min-height: 100vh; display: flex;
          background: #030712;
          font-family: 'Inter', sans-serif;
        }

        /* ── Left Panel ── */
        .auth-left {
          flex: 0 0 42%; background: linear-gradient(145deg, #0f172a 0%, #0a0f1f 100%);
          border-right: 1px solid rgba(99,102,241,0.15);
          display: flex; flex-direction: column;
          padding: 3rem;
          position: relative; overflow: hidden;
        }
        .auth-left::before {
          content: '';
          position: absolute; inset: 0;
          background: radial-gradient(ellipse at 30% 40%, rgba(99,102,241,0.12) 0%, transparent 60%),
                      radial-gradient(ellipse at 80% 80%, rgba(34,211,238,0.07) 0%, transparent 60%);
          pointer-events: none;
        }
        .auth-left-logo {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 1.5rem; font-weight: 800;
          cursor: pointer; position: relative; z-index: 1;
          display: flex; align-items: center; gap: 0.85rem;
        }
        .auth-left-logo span {
          background: linear-gradient(135deg, #6366f1, #22d3ee);
          -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        }
        .auth-logo-img {
          width: 38px; height: 38px; object-fit: contain;
          filter: drop-shadow(0 0 10px rgba(99, 102, 241, 0.3));
        }
        .auth-left-hero {
          flex: 1; display: flex; flex-direction: column;
          justify-content: center; position: relative; z-index: 1;
        }
        .auth-left-badge {
          display: inline-flex; align-items: center; gap: 0.4rem;
          background: rgba(99,102,241,0.12); border: 1px solid rgba(99,102,241,0.25);
          color: #a5b4fc; padding: 0.3rem 0.85rem; border-radius: 100px;
          font-size: 0.75rem; font-weight: 600; letter-spacing: 0.05em;
          text-transform: uppercase; margin-bottom: 1.5rem; width: fit-content;
        }
        .auth-left-title {
          font-family: 'Space Grotesk', sans-serif;
          font-size: clamp(1.7rem, 3vw, 2.4rem); font-weight: 800;
          color: #f1f5f9; line-height: 1.15; margin-bottom: 1rem;
        }
        .auth-left-title span {
          background: linear-gradient(135deg, #6366f1, #22d3ee);
          -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        }
        .auth-left-sub { color: #64748b; font-size: 0.925rem; line-height: 1.7; margin-bottom: 2.5rem; }
        .auth-perks { display: flex; flex-direction: column; gap: 0.7rem; }
        .auth-perk {
          display: flex; align-items: center; gap: 0.75rem;
          color: #94a3b8; font-size: 0.875rem;
        }
        .auth-perk-icon {
          width: 32px; height: 32px; border-radius: 8px;
          background: rgba(99,102,241,0.1); border: 1px solid rgba(99,102,241,0.2);
          display: flex; align-items: center; justify-content: center;
          font-size: 0.9rem; flex-shrink: 0;
        }
        .auth-left-footer { position: relative; z-index: 1; }
        .auth-left-footer-text { font-size: 0.75rem; color: #334155; }

        /* ── Right Panel ── */
        .auth-right {
          flex: 1; display: flex; align-items: center; justify-content: center;
          padding: 2rem; position: relative;
        }
        .auth-right::before {
          content: '';
          position: absolute; inset: 0;
          background: radial-gradient(ellipse at 60% 30%, rgba(99,102,241,0.06) 0%, transparent 60%);
          pointer-events: none;
        }

        /* ── Form Box ── */
        .auth-form-box {
          width: 100%; max-width: 420px; position: relative; z-index: 1;
        }
        .auth-form-inner { display: flex; flex-direction: column; gap: 0; }
        .auth-form-title {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 1.75rem; font-weight: 800; color: #f1f5f9;
          margin-bottom: 0.4rem;
        }
        .auth-form-sub { color: #64748b; font-size: 0.9rem; margin-bottom: 2rem; }

        /* ── Fields ── */
        .auth-form-fields { display: flex; flex-direction: column; gap: 1.2rem; margin-bottom: 1.5rem; }
        .auth-field { display: flex; flex-direction: column; gap: 0.4rem; }
        .auth-label { font-size: 0.8rem; font-weight: 600; color: #94a3b8; letter-spacing: 0.02em; }
        .auth-label-row { display: flex; align-items: center; justify-content: space-between; }
        .auth-input-wrap {
          position: relative; display: flex; align-items: center;
          background: rgba(15,23,42,0.8); border: 1px solid rgba(99,102,241,0.15);
          border-radius: 10px; transition: border-color 0.2s, box-shadow 0.2s;
        }
        .auth-input-wrap:focus-within {
          border-color: #6366f1;
          box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
        }
        .auth-input-icon {
          position: absolute; left: 14px; color: #475569; pointer-events: none;
        }
        .auth-input {
          width: 100%; background: transparent; border: none; outline: none;
          padding: 0.8rem 2.75rem 0.8rem 2.75rem;
          color: #f1f5f9; font-size: 0.9rem; font-family: inherit;
        }
        .auth-input::placeholder { color: #334155; }
        .auth-input:disabled { opacity: 0.5; cursor: not-allowed; }
        .auth-pw-toggle {
          position: absolute; right: 12px; background: none; border: none;
          color: #475569; cursor: pointer; padding: 0; display: flex;
          transition: color 0.2s;
        }
        .auth-pw-toggle:hover { color: #94a3b8; }
        .auth-forgot-link {
          background: none; border: none; color: #6366f1; font-size: 0.78rem;
          cursor: pointer; padding: 0; font-family: inherit; font-weight: 500;
          transition: color 0.2s;
        }
        .auth-forgot-link:hover { color: #818cf8; }

        /* ── Submit Button ── */
        .auth-submit-btn {
          width: 100%; padding: 0.85rem;
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          border: none; border-radius: 10px; color: #fff;
          font-size: 0.95rem; font-weight: 700; font-family: inherit;
          cursor: pointer; transition: all 0.25s;
          display: flex; align-items: center; justify-content: center; gap: 0.5rem;
          box-shadow: 0 6px 20px rgba(99,102,241,0.3);
        }
        .auth-submit-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 30px rgba(99,102,241,0.45); }
        .auth-submit-btn:disabled { opacity: 0.65; cursor: not-allowed; transform: none; }

        /* ── Back Button ── */
        .auth-back-btn {
          background: none; border: none; color: #64748b; font-size: 0.82rem;
          cursor: pointer; padding: 0; font-family: inherit; font-weight: 500;
          display: inline-flex; align-items: center; gap: 0.35rem;
          margin-bottom: 1.75rem; transition: color 0.2s;
        }
        .auth-back-btn:hover { color: #a5b4fc; }

        /* ── OTP Icon ── */
        .auth-otp-icon { font-size: 2.5rem; margin-bottom: 0.75rem; }

        /* ── Switch Link ── */
        .auth-switch-text { text-align: center; font-size: 0.85rem; color: #475569; }
        .auth-switch-link {
          background: none; border: none; color: #6366f1; font-weight: 600;
          cursor: pointer; font-family: inherit; font-size: inherit;
          padding: 0; transition: color 0.2s;
        }
        .auth-switch-link:hover { color: #818cf8; }

        /* ── Terms ── */
        .auth-terms { font-size: 0.78rem; color: #475569; line-height: 1.6; }
        .auth-terms-link {
          color: #6366f1; text-decoration: none; background: none; border: none;
          font-family: inherit; font-size: inherit; cursor: pointer; padding: 0; display: inline;
        }
        .auth-terms-link:hover { text-decoration: underline; color: #818cf8; }

        /* ── Divider (tab switcher) ── */
        .auth-tabs {
          display: flex; gap: 0; margin-bottom: 2rem;
          background: rgba(15,23,42,0.8); border: 1px solid rgba(99,102,241,0.15);
          border-radius: 10px; padding: 4px;
        }
        .auth-tab {
          flex: 1; padding: 0.6rem; border: none; border-radius: 7px;
          background: transparent; color: #64748b; font-size: 0.875rem;
          font-weight: 600; cursor: pointer; font-family: inherit;
          transition: all 0.2s;
        }
        .auth-tab.active {
          background: rgba(99,102,241,0.2); color: #a5b4fc;
          box-shadow: inset 0 1px 1px rgba(99,102,241,0.1);
        }

        /* ── Password Strength Bar ── */
        .auth-pw-strength-wrap {
          margin-top: 0.6rem;
          padding: 0.75rem;
          background: rgba(15, 23, 42, 0.6);
          border: 1px solid rgba(99, 102, 241, 0.15);
          border-radius: 10px;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .auth-pw-strength-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.78rem;
        }
        .auth-pw-strength-title {
          color: #94a3b8;
          font-weight: 500;
        }
        .auth-pw-strength-label {
          font-weight: 700;
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .auth-pw-strength-label.red { color: #ef4444; }
        .auth-pw-strength-label.orange { color: #f97316; }
        .auth-pw-strength-label.green { color: #22c55e; }

        .auth-pw-strength-bars {
          display: flex;
          gap: 6px;
          height: 6px;
          width: 100%;
        }
        .auth-pw-bar {
          flex: 1;
          height: 100%;
          border-radius: 4px;
          background: rgba(255, 255, 255, 0.1);
          transition: all 0.3s ease;
        }
        .auth-pw-bar.active-red {
          background: #ef4444;
          box-shadow: 0 0 10px rgba(239, 68, 68, 0.5);
        }
        .auth-pw-bar.active-orange {
          background: #f97316;
          box-shadow: 0 0 10px rgba(249, 115, 22, 0.5);
        }
        .auth-pw-bar.active-green {
          background: #22c55e;
          box-shadow: 0 0 10px rgba(34, 197, 94, 0.5);
        }

        .auth-pw-checklist {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0.4rem 0.6rem;
          margin-top: 0.25rem;
        }
        .auth-pw-check-item {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.74rem;
          color: #64748b;
          transition: color 0.2s ease;
        }
        .auth-pw-check-item.met {
          color: #4ade80;
          font-weight: 500;
        }
        .check-icon-met { color: #22c55e; }
        .check-icon-unmet { color: #64748b; opacity: 0.7; }

        .auth-pw-hint {
          font-size: 0.76rem;
          color: #f87171;
          text-align: center;
          margin-top: 0.25rem;
        }

        /* ── Spin ── */
        .spin { animation: spin 0.9s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* ── Responsive ── */
        @media (max-width: 768px) {
          .auth-left { display: none; }
          .auth-right { padding: 2rem 1.25rem; }
          .auth-form-box { max-width: 100%; }
        }
        @media (max-width: 360px) {
          .auth-right { padding: 1.5rem 1rem; }
        }
      `}</style>

      <div className="auth-page">
        {/* ── Left Panel ── */}
        <div className="auth-left">
          <div className="auth-left-logo" onClick={() => navigate("/")}>
            <img src="/martnexus.png" alt="MartNexus Logo" className="auth-logo-img" />
            <span>MartNexus</span>
          </div>

          <div className="auth-left-hero">
            <h1 className="auth-left-title">
              Manage smarter.<br />
              <span>Grow faster.</span>
            </h1>
            <p className="auth-left-sub">
              MartNexus gives your business real-time visibility into every
              product, sale, and supplier — all from one elegant platform.
            </p>

            <div className="auth-perks">
              {perks.map((p) => (
                <div className="auth-perk" key={p.text}>
                  <div className="auth-perk-icon">{p.icon}</div>
                  <span>{p.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="auth-left-footer">
            <p className="auth-left-footer-text">© 2025 MartNexus · Built for modern retail</p>
          </div>
        </div>

        {/* ── Right Panel ── */}
        <div className="auth-right">
          <div className="auth-form-box">
            {/* Mobile logo */}
            <div
              className="auth-left-logo"
              style={{ display: "none", marginBottom: "1.75rem", fontSize: "1.3rem" }}
              id="auth-mobile-logo"
              onClick={() => navigate("/")}
            >
              <img src="/martnexus.png" alt="MartNexus Logo" className="auth-logo-img" style={{ width: "32px", height: "32px" }} />
              <span>MartNexus</span>
            </div>

            {/* Tab Switcher */}
            <div className="auth-tabs">
              <button
                className={`auth-tab ${view === "login" ? "active" : ""}`}
                onClick={() => setView("login")}
              >
                Sign In
              </button>
              <button
                className={`auth-tab ${view === "signup" ? "active" : ""}`}
                onClick={() => setView("signup")}
              >
                Sign Up
              </button>
            </div>

            {view === "login" ? (
              <LoginForm onSwitchToSignup={() => setView("signup")} />
            ) : (
              <SignupForm onSwitchToLogin={() => setView("login")} />
            )}
          </div>
        </div>
      </div>

      {/* Show mobile logo via CSS trick */}
      <style>{`
        @media (max-width: 768px) {
          #auth-mobile-logo { display: block !important; }
        }
      `}</style>
    </>
  );
}
