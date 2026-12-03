import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useState } from "react";
import { ArrowLeft, BadgeCheck, BookOpen, Check, CircleUserRound, FileUp, FolderOpen, LockKeyhole, LogIn, LogOut, MessageSquareText, ShieldCheck, Sparkles, School, UserPlus,  } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { FIRST_ADMIN_DISPLAY_NAME, FIRST_ADMIN_USERNAME, isPlatformOwnerUsername, platformAccountRoleLabel } from "@shared/platform-owners";

type AccountPageProps = {
  onOpenLibrary: () => void;
  onOpenTracker: () => void;
  onOpenFiles: () => void;
  onOpenAssistant: () => void;
};

export default function AccountPage({ onOpenLibrary, onOpenTracker, onOpenFiles, onOpenAssistant }: AccountPageProps) {
  const { user, loading, logout, error: authSessionError } = useAuth();
  const [authError, setAuthError] = useState("");
  const [mode, setMode] = useState<"register" | "login">("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [grade, setGrade] = useState(9);
  const [startingLogin, setStartingLogin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [firstAdminPassword, setFirstAdminPassword] = useState("");
  const [firstAdminPasswordConfirm, setFirstAdminPasswordConfirm] = useState("");
  const [firstAdminError, setFirstAdminError] = useState("");
  const [firstAdminCreated, setFirstAdminCreated] = useState(false);
  const utils = trpc.useUtils();
  const registerAccount = trpc.auth.register.useMutation();
  const loginAccount = trpc.auth.login.useMutation();
  const canProvisionFirstAdmin = Boolean(user && (user.role === "admin" || isPlatformOwnerUsername(user.username)));
  const firstAdminStatus = trpc.auth.platformAdminStatus.useQuery(undefined, { enabled: canProvisionFirstAdmin, retry: false });
  const createFirstAdmin = trpc.auth.createPlatformAdmin.useMutation();

  const displayName = user?.name?.trim() || "حسابك";
  const avatar = Array.from(displayName)[0] ?? "م";
  const platformRoleLabel = user ? platformAccountRoleLabel(user.username, user.role) : null;
  const isPlatformAdmin = Boolean(platformRoleLabel);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    setAuthError("");
    setStartingLogin(true);
    try {
      if (mode === "register") await registerAccount.mutateAsync({ username, password, schoolName, grade });
      else await loginAccount.mutateAsync({ username, password });
      await utils.auth.me.invalidate();
      setPassword("");
    } catch {
      setAuthError("تعذر إكمال العملية. تحقق من البيانات أو حاول مرة أخرى.");
    } finally { setStartingLogin(false); }
  }

  async function submitFirstAdmin(event: React.FormEvent) {
    event.preventDefault();
    setFirstAdminError("");
    setFirstAdminCreated(false);
    if (firstAdminPassword !== firstAdminPasswordConfirm) {
      setFirstAdminError("كلمتا المرور غير متطابقتين.");
      return;
    }
    try {
      await createFirstAdmin.mutateAsync({ password: firstAdminPassword });
      setFirstAdminPassword("");
      setFirstAdminPasswordConfirm("");
      setFirstAdminCreated(true);
      await utils.auth.me.invalidate();
    } catch (error) {
      setFirstAdminError(error instanceof Error ? error.message : "تعذر إنشاء الحساب الآن.");
    }
  }

  async function handleLogout() {
    setAuthError("");
    setSigningOut(true);
    try {
      await logout();
    } catch {
      setAuthError("تعذر تسجيل الخروج الآن. حاول مرة أخرى.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <section className="content-section account-page" aria-labelledby="account-title">
      <div className="account-intro">
        <p className="eyebrow"><span className="eyebrow-line" /> مساحة حسابك</p>
        <h1>دراستك، <span>على طريقتك.</span></h1>
        <p>إدارة دخولك ومتابعة الخدمات المتاحة في Midaverse AI.</p>
      </div>

      <article className="account-card">
        <div className="account-card-glow" aria-hidden="true" />
        <div className="account-card-content">
          <div className="account-card-heading">
            <div className="account-heading-icon"><CircleUserRound size={20} /></div>
            <div className="account-heading-copy">
              <strong>الحساب</strong>
              <span>{user ? "دخول آمن باسم مستخدم" : "لا نطلب بريدًا إلكترونيًا"}</span>
            </div>
            <span className={`account-status ${user ? "account-status-connected" : ""}`}>
              <i />{loading ? "جارٍ التحقق" : user ? "متصل" : "غير مسجل الدخول"}
            </span>
          </div>

          {loading ? (
            <div className="account-loading" role="status"><MiniNxLoader size={24} /> جارٍ التحقق من حالة الحساب…</div>
          ) : user ? (
            <>
              <div className="account-user-block">
                <div className="account-avatar">{avatar}</div>
                <div className="account-user-copy">
                  <h2 id="account-title">مرحبًا، {displayName}</h2>
                  {isPlatformAdmin && <span className="account-admin-badge">{platformRoleLabel}</span>}
                  {isPlatformAdmin && <small className="account-admin-username" dir="ltr">@{user.username}</small>}
                  <p className="account-school-line">{isPlatformAdmin ? <ShieldCheck size={15} aria-label="حساب مشرف" /> : <School size={15} aria-label="رمز مدرسة عام، وليس شعارًا رسميًا" />}<span>{isPlatformAdmin ? `${platformRoleLabel} · جميع الصفوف (من دون صف مرتبط)` : `${user.schoolName || "مدرستك"} · الصف ${user.grade || "—"}`}</span></p>
                </div>
                <BadgeCheck className="account-verified-icon" size={21} />
              </div>

              <p className="account-description">حسابك محمي بكلمة مرور. لا نطلب بريدًا إلكترونيًا ولا نوفر استرجاعًا بالبريد؛ احتفظ بكلمة مرورك.</p>

              <div className="account-feature-list">
                <button className="account-feature account-feature-active" onClick={onOpenLibrary}>
                  <span className="account-feature-icon"><BookOpen size={17} /></span>
                  <span><strong>كتب الوزارة وملخصاتها</strong><small>افتح المكتبة، ثم اختر ملخصًا رسميًا أو تصفح الكتاب.</small></span>
                  <ArrowLeft size={15} />
                </button>
                <button className="account-feature account-feature-active" onClick={onOpenTracker}>
                  <span className="account-feature-icon"><Check size={17} /></span>
                  <span><strong>متتبّع التقدم</strong><small>شاهد نقاط الأنشطة التي تحقّق الموقع من إجاباتها.</small></span>
                  <ArrowLeft size={15} />
                </button>
                <button className="account-feature account-feature-active" onClick={onOpenFiles}>
                  <span className="account-feature-icon"><FolderOpen size={17} /></span>
                  <span><strong>ملفاتك الدراسية</strong><small>ارفع ملفات PDF خاصة بك، وافتحها أو اطلب تلخيصها عند الحاجة.</small></span>
                  <ArrowLeft size={15} />
                </button>
                <button className="account-feature account-feature-active" onClick={onOpenAssistant}>
                  <span className="account-feature-icon"><MessageSquareText size={17} /></span>
                  <span><strong>مساعد الدراسة</strong><small>محادثة مؤقتة مرتبطة بمواد الصف. لا تُحفظ ولا تُزامن.</small></span>
                  <ArrowLeft size={15} />
                </button>
              </div>

              {canProvisionFirstAdmin && firstAdminStatus.data?.exists === false && (
                <section className="account-first-admin" aria-labelledby="first-admin-title">
                  <h3 id="first-admin-title">إنشاء حساب المشرف الأول</h3>
                  <p>اسم المستخدم الثابت: <bdi dir="ltr">{FIRST_ADMIN_USERNAME}</bdi>. الاسم الظاهر: {FIRST_ADMIN_DISPLAY_NAME}. اختر كلمة المرور هنا؛ لن تُرسل في المحادثة، وستُحفظ مجزأة.</p>
                  <form className="account-auth-form" onSubmit={submitFirstAdmin}>
                    <label>كلمة المرور التي تختارها<input required minLength={10} maxLength={128} type="password" autoComplete="new-password" value={firstAdminPassword} onChange={(event) => setFirstAdminPassword(event.target.value)} /></label>
                    <label>تأكيد كلمة المرور<input required minLength={10} maxLength={128} type="password" autoComplete="new-password" value={firstAdminPasswordConfirm} onChange={(event) => setFirstAdminPasswordConfirm(event.target.value)} /></label>
                    {firstAdminError && <p className="account-error" role="alert">{firstAdminError}</p>}
                    <button className="account-login-button" type="submit" disabled={createFirstAdmin.isPending}>{createFirstAdmin.isPending ? <MiniNxLoader size={16} /> : <ShieldCheck size={16} />}{createFirstAdmin.isPending ? "جارٍ إنشاء الحساب…" : "إنشاء حساب المشرف الأول"}</button>
                  </form>
                </section>
              )}
              {firstAdminCreated && <p className="account-admin-success" role="status">تم إنشاء الحساب وتسجيل دخولك به في هذا المتصفح. أصبح الحساب بصلاحية مشرف أول؛ يمكنك تسجيل الدخول إليه لاحقًا بكلمة المرور التي اخترتها.</p>}
              {canProvisionFirstAdmin && firstAdminStatus.data?.exists && !firstAdminStatus.data.isAdmin && <p className="account-error" role="alert">المعرّف {FIRST_ADMIN_USERNAME} مستخدم مسبقًا، ولم تُمنح له صلاحيات المشرف. لا يمكن استبداله أو ترقيته تلقائيًا.</p>}
              {canProvisionFirstAdmin && firstAdminStatus.data?.isAdmin && user.username !== FIRST_ADMIN_USERNAME && <p className="account-admin-success">حساب المشرف الأول موجود ومفعّل.</p>}

              <button className="account-logout" onClick={handleLogout} disabled={signingOut}>
                {signingOut ? <MiniNxLoader size={16} /> : <LogOut size={16} />}{signingOut ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}
              </button>
            </>
          ) : (
            <>
              <h2 className="account-title" id="account-title">{mode === "register" ? "أنشئ حسابًا آمنًا" : "سجّل الدخول"} <span>بلا بريد إلكتروني.</span></h2>
              <p className="account-description">{mode === "register" ? "أنشئ ملف الطالب بالحقول الأربعة فقط. تصفح الموقع لا يتطلب حسابًا." : "استخدم اسم المستخدم وكلمة المرور اللذين اخترتهما عند التسجيل."}</p>

              <div className="account-feature-list account-feature-list-compact">
                <div className="account-feature account-feature-active">
                  <span className="account-feature-icon"><Sparkles size={17} /></span>
                  <span><strong>تلخيص الكتب الرسمية</strong><small>يُنشأ من ملف الكتاب المختار ويظهر داخل Midaverse.</small></span>
                  <span className="account-feature-tag">متاح بعد الدخول</span>
                </div>
                <button className="account-feature account-feature-active" onClick={onOpenFiles}>
                  <span className="account-feature-icon"><FileUp size={17} /></span>
                  <span><strong>ملفات الدراسة</strong><small>ارفع PDF بعد تسجيل الدخول، ولا يُرسل محتواه للذكاء الاصطناعي إلا بطلبك.</small></span>
                  <span className="account-feature-tag">تسجيل الدخول</span>
                </button>
                <button className="account-feature account-feature-active" onClick={onOpenAssistant}>
                  <span className="account-feature-icon"><MessageSquareText size={17} /></span>
                  <span><strong>مساعد الدراسة</strong><small>ابدأ محادثة بعد الدخول. لن تُحفظ أو تُزامن.</small></span>
                  <span className="account-feature-tag">تسجيل الدخول</span>
                </button>
              </div>

              {(authError || authSessionError) && <p className="account-error" role="alert">{authError || "تعذر التحقق من حالة الدخول. أعد تسجيل الدخول وحاول مجددًا."}</p>}

              <form className="account-auth-form" onSubmit={submitAuth}>
                <label>اسم المستخدم<input required minLength={3} maxLength={32} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} /></label>
                <label>كلمة المرور<input required minLength={mode === "register" ? 10 : 1} maxLength={128} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                {mode === "register" && <>
                  <label>اسم المدرسة<input required minLength={2} maxLength={200} autoComplete="organization" placeholder="اكتب اسم مدرستك كما هو" value={schoolName} onChange={(event) => setSchoolName(event.target.value)} /><small className="account-school-note">يظهر رمز عام بجانب الاسم؛ لا نعرض شعارًا رسميًا ما لم يتوفر مصدر موثق.</small></label>
                  <label>الصف<select value={grade} onChange={(event) => setGrade(Number(event.target.value))}>{[5,6,7,8,9,10,11,12].map((value) => <option key={value} value={value}>الصف {value.toLocaleString("ar")}</option>)}</select></label>
                </>}
                {(authError || authSessionError) && <p className="account-error" role="alert">{authError || "تعذر التحقق من حالة الحساب."}</p>}
                <div className="account-action-row">
                  <button className="account-login-button" type="submit" disabled={startingLogin}>{startingLogin ? <MiniNxLoader size={16} /> : <LogIn size={17} />}{startingLogin ? "جارٍ الحفظ بأمان…" : mode === "register" ? "إنشاء الحساب" : "تسجيل الدخول"}<ArrowLeft className="account-button-arrow" size={16} /></button>
                  <button className="account-signup-button" type="button" onClick={() => { setMode(mode === "register" ? "login" : "register"); setAuthError(""); }}>{mode === "register" ? <><LogIn size={16} /> لدي حساب بالفعل</> : <><UserPlus size={16} /> إنشاء حساب جديد</>}</button>
                </div>
              </form>
              <p className="account-security-note"><ShieldCheck size={15} /><span>كلمة المرور مجزأة في قاعدة البيانات. لا يوجد استرجاع بالبريد؛ احتفظ بها في مكان آمن.</span></p>
            </>
          )}

          {authError && user && <p className="account-error" role="alert">{authError}</p>}
        </div>
      </article>

      <p className="account-footer-note"><LockKeyhole size={14} /> الملفات مرتبطة بحسابك؛ محادثات المساعد والتقدم لا تُزامن بين الأجهزة في هذه النسخة.</p>
    </section>
  );
}
