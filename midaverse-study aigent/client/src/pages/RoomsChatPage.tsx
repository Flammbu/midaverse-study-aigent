import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BadgeCheck, Check, FileText, ImagePlus, LockKeyhole, LogIn, MessageCircle, MessageSquareText, Mic, Paperclip, Plus, Search, Send, Settings2, Shield, ShieldAlert, Square, Trash2, Users, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { isPlatformOwnerUsername } from "@shared/platform-owners";
import "./RoomsChatPage.css";

type RoomMessage = { id: number; authorUserId: number; authorName: string; body: string; attachment?: { name: string; sizeBytes: number } | null; voice?: { mime: string; sizeBytes: number; durationMs: number } | null; createdAt: Date | string };
type DirectMessage = RoomMessage;

function toBase64(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذرت قراءة الملف."));
    reader.onload = () => {
      const value = String(reader.result ?? "");
      const comma = value.indexOf(",");
      if (comma < 0) reject(new Error("الملف غير صالح."));
      else resolve(value.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}

function clock(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" });
}

export default function RoomsChatPage({ onOpenAccount }: { onOpenAccount: () => void }) {
  const { user, loading, isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState<"rooms" | "direct">("rooms");
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [roomCursor, setRoomCursor] = useState(0);
  const [directCursor, setDirectCursor] = useState(0);
  const [roomMessages, setRoomMessages] = useState<RoomMessage[]>([]);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomGrade, setRoomGrade] = useState(9);
  const [editName, setEditName] = useState("");
  const [roomImage, setRoomImage] = useState<File | null>(null);
  const [pdfAttachment, setPdfAttachment] = useState<File | null>(null);
  const [recordedVoice, setRecordedVoice] = useState<Blob | null>(null);
  const [recordedVoiceDuration, setRecordedVoiceDuration] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceUrls, setVoiceUrls] = useState<Record<number, string>>({});
  const [pdfReader, setPdfReader] = useState<{ name: string; url: string } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStartedAt = useRef(0);
  const recordingChunks = useRef<BlobPart[]>([]);
  const recordingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const isProjectOwner = user?.role === "admin" || isPlatformOwnerUsername(user?.username);
  const [showSettings, setShowSettings] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  const roomsQuery = trpc.chat.rooms.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 12000, retry: false });
  const creationRequests = trpc.chat.rooms.pendingCreationRequests.useQuery(undefined, { enabled: Boolean(isAuthenticated && isProjectOwner), refetchInterval: 12000, retry: false });
  const requestCreation = trpc.chat.rooms.requestCreation.useMutation();
  const approveCreation = trpc.chat.rooms.approveCreationRequest.useMutation();
  const rejectCreation = trpc.chat.rooms.rejectCreationRequest.useMutation();
  const conversationsQuery = trpc.chat.people.conversations.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 12000, retry: false });
  const roomMessagesQuery = trpc.chat.rooms.messages.useQuery(
    { roomId: roomId ?? "00000000-0000-4000-8000-000000000000", afterId: roomCursor },
    { enabled: Boolean(isAuthenticated && roomId && tab === "rooms"), refetchInterval: 5000, retry: false },
  );
  const directMessagesQuery = trpc.chat.people.messages.useQuery(
    { conversationId: conversationId ?? "00000000-0000-4000-8000-000000000000", afterId: directCursor },
    { enabled: Boolean(isAuthenticated && conversationId && tab === "direct"), refetchInterval: 5000, retry: false },
  );
  const peopleQuery = trpc.chat.people.search.useQuery({ query: searchTerm.trim() }, {
    enabled: Boolean(isAuthenticated && showSearch && searchTerm.trim().length >= 2), retry: false, staleTime: 2000,
  });
  const moderatorsQuery = trpc.chat.people.moderators.useQuery(undefined, {
    enabled: Boolean(isAuthenticated && showSearch), retry: false, staleTime: 30_000,
  });
  const membersQuery = trpc.chat.rooms.members.useQuery(
    { roomId: roomId ?? "00000000-0000-4000-8000-000000000000" },
    { enabled: Boolean(isAuthenticated && roomId && tab === "rooms" && showSettings), retry: false },
  );
  const createRoom = trpc.chat.rooms.create.useMutation();
  const joinRoom = trpc.chat.rooms.join.useMutation();
  const leaveRoom = trpc.chat.rooms.leave.useMutation();
  const deleteRoom = trpc.chat.rooms.delete.useMutation();
  const updateRoom = trpc.chat.rooms.update.useMutation();
  const removeMember = trpc.chat.rooms.removeMember.useMutation();
  const setModerator = trpc.chat.rooms.setModerator.useMutation();
  const openConversation = trpc.chat.people.open.useMutation();
  const sendRoom = trpc.chat.rooms.send.useMutation();
  const sendDirect = trpc.chat.people.send.useMutation();
  const roomAttachmentUrl = trpc.chat.rooms.attachmentUrl.useMutation();
  const directVoiceUrl = trpc.chat.people.voiceUrl.useMutation();

  const myGrade = user?.grade ?? null;
  const gradeScopeLabel = myGrade === null && isProjectOwner ? "جميع الصفوف" : `الصف ${myGrade}`;
  useEffect(() => { if (user?.grade) setRoomGrade(user.grade); }, [user?.grade]);
  const rooms = roomsQuery.data ?? [];
  const conversations = conversationsQuery.data ?? [];
  const currentRoom = rooms.find((room) => room.id === roomId) ?? null;
  const currentConversation = conversations.find((item) => item.id === conversationId) ?? null;
  const activeMessages = tab === "rooms" ? roomMessages : directMessages;
  const isSending = sendRoom.isPending || sendDirect.isPending;
  const canManage = currentRoom?.myRole === "owner" || currentRoom?.myRole === "moderator";
  const isPlatformOwner = user?.role === "admin" || isPlatformOwnerUsername(user?.username);
  const canDeleteCurrentRoom = currentRoom?.myRole === "owner" || isPlatformOwner;
  const canSendPdf = currentRoom?.myRole === "owner" || currentRoom?.myRole === "moderator" || isPlatformOwner;

  useEffect(() => {
    if (roomMessagesQuery.data?.length) {
      const incoming = roomMessagesQuery.data as RoomMessage[];
      setRoomMessages((prior) => {
        const seen = new Set(prior.map((message) => message.id));
        return [...prior, ...incoming.filter((message) => !seen.has(message.id))].slice(-300);
      });
      setRoomCursor((cursor) => Math.max(cursor, ...roomMessagesQuery.data!.map((message) => message.id)));
    }
  }, [roomMessagesQuery.data]);
  useEffect(() => {
    if (directMessagesQuery.data?.length) {
      const incoming = directMessagesQuery.data as DirectMessage[];
      setDirectMessages((prior) => {
        const seen = new Set(prior.map((message) => message.id));
        return [...prior, ...incoming.filter((message) => !seen.has(message.id))].slice(-300);
      });
      setDirectCursor((cursor) => Math.max(cursor, ...directMessagesQuery.data!.map((message) => message.id)));
    }
  }, [directMessagesQuery.data]);
  useEffect(() => {
    if (!roomId && rooms.some((room) => room.myRole)) setRoomId(rooms.find((room) => room.myRole)?.id ?? null);
  }, [roomId, rooms]);
  useEffect(() => {
    if (!conversationId && conversations.length && tab === "direct") setConversationId(conversations[0].id);
  }, [conversationId, conversations, tab]);
  useEffect(() => {
    setRoomMessages([]); setRoomCursor(0); setDraft(""); setPdfAttachment(null); setError(""); setFeedback("");
  }, [roomId]);
  useEffect(() => {
    setDirectMessages([]); setDirectCursor(0); setDraft(""); setRecordedVoice(null); setRecordedVoiceDuration(0); setVoiceUrls({}); setError(""); setFeedback("");
  }, [conversationId]);
  useEffect(() => () => {
    if (recordingTimer.current) clearTimeout(recordingTimer.current);
    recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
  }, []);
  useEffect(() => {
    if (!pdfReader) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setPdfReader(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pdfReader]);

  const joinedRooms = useMemo(() => rooms.filter((room) => room.myRole), [rooms]);
  const visibleMessages = activeMessages;

  async function refreshRoomData() {
    await Promise.all([utils.chat.rooms.list.invalidate(), utils.chat.rooms.members.invalidate()]);
  }
  async function submitCreateRoom(event: FormEvent) {
    event.preventDefault(); setError("");
    try {
      if (!isProjectOwner) {
        const result = await requestCreation.mutateAsync({ name: roomName.trim() });
        setRoomName(""); setShowCreate(false);
        setFeedback(result.alreadyPending ? "لديك طلب إنشاء غرفة قيد المراجعة بالفعل." : "أُرسل طلب إنشاء الغرفة إلى مالكي المنصة للموافقة.");
        return;
      }
      const result = await createRoom.mutateAsync({ name: roomName.trim(), grade: roomGrade });
      setRoomName(""); setShowCreate(false); setRoomId(result.id); setTab("rooms"); setMobileView("chat");
      await utils.chat.rooms.list.invalidate();
      setFeedback("أُنشئت الغرفة وأصبحت مالكها.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إنشاء الغرفة."); }
  }
  async function reviewCreationRequest(requestId: string, approve: boolean) {
    setError(""); setReviewBusyId(requestId);
    try {
      if (approve) {
        await approveCreation.mutateAsync({ requestId });
        setFeedback("تمت الموافقة وإنشاء الغرفة؛ مقدم الطلب أصبح مالكها.");
        await utils.chat.rooms.list.invalidate();
      } else {
        await rejectCreation.mutateAsync({ requestId });
        setFeedback("تم رفض طلب إنشاء الغرفة.");
      }
      await creationRequests.refetch();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذرت مراجعة الطلب."); }
    finally { setReviewBusyId(null); }
  }
  async function onJoin(id: string) {
    setError("");
    try { await joinRoom.mutateAsync({ roomId: id }); await utils.chat.rooms.list.invalidate(); setRoomId(id); setTab("rooms"); setMobileView("chat"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر الانضمام إلى الغرفة."); }
  }
  async function onLeave() {
    if (!roomId) return;
    setError("");
    try { await leaveRoom.mutateAsync({ roomId }); setRoomId(null); setRoomMessages([]); setMobileView("list"); await refreshRoomData(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر مغادرة الغرفة."); }
  }
  async function onDeleteRoom() {
    if (!roomId || currentRoom?.myRole !== "owner") return;
    setError("");
    try {
      await deleteRoom.mutateAsync({ roomId });
      setRoomId(null); setRoomMessages([]); setShowSettings(false); setShowDeleteConfirm(false); setMobileView("list");
      await utils.chat.rooms.list.invalidate();
      setFeedback("حُذفت الغرفة ورسائلها من سجل الدردشة.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر حذف الغرفة."); }
  }
  async function onSaveRoom(event: FormEvent) {
    event.preventDefault(); if (!roomId) return;
    setError("");
    try {
      const payload: { roomId: string; name?: string; imageBase64?: string } = { roomId };
      if (editName.trim() && editName.trim() !== currentRoom?.name) payload.name = editName.trim();
      if (roomImage) {
        if (roomImage.size > 2 * 1024 * 1024) throw new Error("حجم الصورة يجب ألا يتجاوز 2 MiB.");
        payload.imageBase64 = await toBase64(roomImage);
      }
      if (!payload.name && !payload.imageBase64) throw new Error("غيّر الاسم أو اختر صورة أولًا.");
      await updateRoom.mutateAsync(payload); setRoomImage(null); setShowSettings(false); await refreshRoomData();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر تعديل الغرفة."); }
  }
  async function onOpenPerson(username: string) {
    setError("");
    try {
      const result = await openConversation.mutateAsync({ username });
      setConversationId(result.id); setTab("direct"); setMobileView("chat"); setShowSearch(false); setSearchTerm("");
      await utils.chat.people.conversations.invalidate();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر فتح المحادثة."); }
  }
  async function startVoiceRecording() {
    setError(""); setFeedback(""); setRecordedVoice(null); setRecordedVoiceDuration(0);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("التسجيل الصوتي غير مدعوم في هذا المتصفح.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordingChunks.current = [];
      recordingStartedAt.current = Date.now();
      recorder.ondataavailable = (event) => { if (event.data.size) recordingChunks.current.push(event.data); };
      recorder.onstop = () => {
        const duration = Math.min(90_000, Math.max(1, Date.now() - recordingStartedAt.current));
        const blob = new Blob(recordingChunks.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 5 * 1024 * 1024) {
          setError("حجم التسجيل أكبر من 5 MiB. أوقف التسجيل مبكرًا وحاول مرة أخرى.");
          setRecordedVoice(null);
        } else {
          setRecordedVoice(blob);
          setRecordedVoiceDuration(duration);
        }
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        if (recordingTimer.current) clearTimeout(recordingTimer.current);
        recorderRef.current = null;
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      recordingTimer.current = setTimeout(() => {
        if (recorder.state === "recording") {
          setFeedback("انتهى الحد الأقصى للتسجيل (90 ثانية).");
          recorder.stop();
        }
      }, 90_000);
    } catch (cause) {
      setIsRecording(false);
      setError(cause instanceof Error ? cause.message : "تعذر الوصول إلى الميكروفون.");
    }
  }
  function stopVoiceRecording() {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
  }
  async function openRoomPdf(message: RoomMessage) {
    if (!roomId || !message.attachment) return;
    setError("");
    try {
      const result = await roomAttachmentUrl.mutateAsync({ roomId, messageId: message.id });
      setPdfReader({ name: result.name, url: result.url });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر فتح ملف PDF."); }
  }
  async function loadVoiceNote(message: DirectMessage) {
    if (!conversationId || !message.voice) return;
    try {
      const result = await directVoiceUrl.mutateAsync({ conversationId, messageId: message.id });
      setVoiceUrls((prior) => ({ ...prior, [message.id]: result.url }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر فتح التسجيل الصوتي."); }
  }
  async function submitMessage(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !pdfAttachment && !recordedVoice) || isSending || isRecording) return;
    setError(""); setFeedback("");
    try {
      if (tab === "rooms" && roomId) {
        if (pdfAttachment && !canSendPdf) throw new Error("إرفاق PDF متاح لمالك الغرفة ومالكي المنصة فقط.");
        const pdfBase64 = pdfAttachment ? await toBase64(pdfAttachment) : undefined;
        const result = await sendRoom.mutateAsync({ roomId, body, ...(pdfBase64 ? { pdfBase64, pdfName: pdfAttachment!.name } : {}) });
        if (!result.accepted) { setFeedback(result.message); return; }
        setDraft(""); setPdfAttachment(null); await utils.chat.rooms.messages.invalidate();
      } else if (tab === "direct" && conversationId) {
        const voiceBase64 = recordedVoice ? await toBase64(recordedVoice) : undefined;
        const result = await sendDirect.mutateAsync({ conversationId, body, ...(voiceBase64 ? { voiceBase64, voiceMime: recordedVoice!.type, voiceDurationMs: recordedVoiceDuration } : {}) });
        if (!result.accepted) { setFeedback(result.message); return; }
        setDraft(""); setRecordedVoice(null); setRecordedVoiceDuration(0);
        await Promise.all([utils.chat.people.messages.invalidate(), utils.chat.people.conversations.invalidate()]);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إرسال الرسالة."); }
  }
  async function onRemoveMember(userId: number) {
    if (!roomId) return;
    try { await removeMember.mutateAsync({ roomId, userId }); await utils.chat.rooms.members.invalidate(); await utils.chat.rooms.list.invalidate(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذرت إزالة العضو."); }
  }
  async function onToggleModerator(userId: number, moderator: boolean) {
    if (!roomId) return;
    try { await setModerator.mutateAsync({ roomId, userId, moderator }); await utils.chat.rooms.members.invalidate(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر تعديل دور المشرف."); }
  }

  if (loading) return <section className="rooms-page"><div className="rooms-loading">جارٍ التحقق من حسابك…</div></section>;
  if (!isAuthenticated || !user) return <section className="rooms-page"><div className="rooms-gate"><span className="rooms-gate-icon"><LockKeyhole size={24} /></span><p className="rooms-kicker">مساحة الطلاب</p><h1>الرومات والدردشة</h1><p>سجّل الدخول بحساب الطالب لاستخدام غرف الصف والرسائل الخاصة. تعتمد أهلية الغرف على صف حسابك المسجّل.</p><button className="rooms-primary-button" onClick={onOpenAccount}><LogIn size={17} /> فتح الحساب وتسجيل الدخول</button></div></section>;
  if (myGrade === null && !isPlatformOwner) return <section className="rooms-page"><div className="rooms-gate"><span className="rooms-gate-icon"><LockKeyhole size={24} /></span><p className="rooms-kicker">مطلوب إكمال الملف</p><h1>حدّد صف حسابك</h1><p>لن نعتمد الصف المحفوظ في الجهاز. افتح صفحة الحساب لتحديد الصف المرتبط بحسابك.</p><button className="rooms-primary-button" onClick={onOpenAccount}>إكمال ملف الطالب</button></div></section>;

  return <section className="rooms-page">
    <header className="rooms-header">
      <div className="rooms-brand"><img src="/assets/midaverse-app-logo.png" alt="شعار MidaVerse" /><span>𝑀𝑖𝑑𝑎𝑣𝑒𝑟𝑠𝑒</span></div>
      <div className="rooms-header-title"><span className="rooms-kicker">مساحة {gradeScopeLabel}</span><h1>الرومات والدردشة</h1><p>{isPlatformOwner && myGrade === null ? "صلاحية المشرف تتيح دخول غرف جميع الصفوف وإدارتها." : "تواصل للدراسة مع زملاء صفك، أو ابدأ محادثة خاصة."}</p></div>
      <div className="rooms-header-actions"><span className="rooms-class-pill"><LockKeyhole size={14} /> {gradeScopeLabel}</span><button className="rooms-icon-button" aria-label="البحث عن طالب" title="البحث عن طالب" onClick={() => setShowSearch(true)}><Search size={18} /></button></div>
    </header>

    <div className="rooms-privacy-note" role="note"><ShieldAlert size={17} /><p><strong>رسائل الرومات والخاص للدراسة:</strong> الرسائل غير الدراسية تُرفض، وتُقبل التحيات. استثناءً، يمكنك مراسلة مشرف المنصة بخصوص الحساب أو الموقع؛ تبقى رسائل الدعم خاضعة لفحص الإساءة وحدود الإرسال.</p></div>
    {(error || feedback) && <div className={`rooms-status ${error ? "rooms-status-error" : "rooms-status-ok"}`} role="status"><span>{error || feedback}</span><button onClick={() => { setError(""); setFeedback(""); }} aria-label="إغلاق التنبيه"><X size={15} /></button></div>}

    <div className={`rooms-workspace rooms-mobile-${mobileView} ${tab === "direct" && mobileView === "chat" ? "rooms-direct-fullscreen" : ""}`}>
      <aside className="rooms-list-panel">
        <div className="rooms-tabs" role="tablist" aria-label="أنواع المحادثة">
          <button className={tab === "rooms" ? "is-active" : ""} onClick={() => { setTab("rooms"); setConversationId(null); setMobileView("list"); }}><Users size={16} /> الرومات</button>
          <button className={tab === "direct" ? "is-active" : ""} onClick={() => { setTab("direct"); setRoomId(null); setMobileView("list"); }}><MessageCircle size={16} /> خاص</button>
        </div>
        {tab === "rooms" ? <>
          <div className="rooms-list-heading"><div><span>{myGrade === null && isPlatformOwner ? "مشرف المنصة" : "صفّك"}</span><strong>{myGrade === null && isPlatformOwner ? "غرف جميع الصفوف" : `غرف الصف ${myGrade}`}</strong></div><button className="rooms-small-icon" onClick={() => { setShowCreate(true); setError(""); }} title="إنشاء غرفة" aria-label="إنشاء غرفة"><Plus size={18} /></button></div>
          {isProjectOwner && <section className="rooms-approval-queue" aria-label="طلبات إنشاء المجموعات">
            <div className="rooms-approval-title"><strong>طلبات إنشاء المجموعات</strong><span>{creationRequests.data?.length ?? 0}</span></div>
            {creationRequests.isLoading ? <small>جارٍ تحميل الطلبات…</small> : creationRequests.error ? <small>تعذر تحميل الطلبات.</small> : creationRequests.data?.length ? creationRequests.data.map((request) => <article className="rooms-approval-item" key={request.id}>
              <div><strong>{request.name}</strong><small>{request.requesterName} · الصف {request.grade}</small></div>
              <div className="rooms-approval-actions"><button type="button" disabled={reviewBusyId === request.id} onClick={() => void reviewCreationRequest(request.id, true)} aria-label="الموافقة على إنشاء المجموعة" title="موافقة"><Check size={15} /></button><button type="button" disabled={reviewBusyId === request.id} onClick={() => void reviewCreationRequest(request.id, false)} aria-label="رفض طلب إنشاء المجموعة" title="رفض"><X size={15} /></button></div>
            </article>) : <small>لا توجد طلبات معلّقة.</small>}
          </section>}
          <div className="rooms-list-scroll">
            {roomsQuery.isLoading && <div className="rooms-list-hint">جارٍ تحميل الغرف…</div>}
            {roomsQuery.error && <div className="rooms-list-hint">تعذر تحميل الغرف. أعد المحاولة.</div>}
            {rooms.map((room) => <button key={room.id} className={`rooms-list-item ${room.id === roomId ? "selected" : ""}`} onClick={() => { setRoomId(room.id); setTab("rooms"); setShowSettings(false); setMobileView("chat"); }}>
              <span className="rooms-avatar">{room.imageUrl ? <img src={room.imageUrl} alt="" /> : <MessageSquareText size={19} />}</span>
              <span className="rooms-item-copy"><strong>{room.name}</strong><small>الصف {room.grade} · {room.memberCount.toLocaleString("ar")} أعضاء{room.myRole === "owner" ? " · مالك" : room.myRole === "moderator" ? " · مشرف" : ""}</small></span>
              {room.myRole ? <span className="rooms-joined-dot" title="عضو" /> : <span className="rooms-join-tag">انضم</span>}
            </button>)}
            {!roomsQuery.isLoading && rooms.length === 0 && <div className="rooms-empty-small"><Users size={22} /><strong>لا توجد غرف بعد</strong><span>أنشئ غرفة دراسة لصفك.</span></div>}
          </div>
        </> : <>
          <div className="rooms-list-heading"><div><span>محادثاتك</span><strong>رسائل خاصة</strong></div><button className="rooms-small-icon" onClick={() => setShowSearch(true)} title="محادثة جديدة" aria-label="محادثة جديدة"><Plus size={18} /></button></div>
          <div className="rooms-list-scroll">
            {conversationsQuery.isLoading && <div className="rooms-list-hint">جارٍ تحميل المحادثات…</div>}
            {(conversationsQuery.data ?? []).map((item) => <button key={item.id} className={`rooms-list-item ${item.id === conversationId ? "selected" : ""}`} onClick={() => { setConversationId(item.id); setTab("direct"); setMobileView("chat"); }}>
              <span className="rooms-avatar rooms-person-avatar">{(item.displayName || item.username).slice(0, 1)}</span><span className="rooms-item-copy"><strong>{item.displayName}</strong><small>{item.lastMessage || `@${item.username}`}</small></span>
            </button>)}
            {!conversationsQuery.isLoading && conversations.length === 0 && <div className="rooms-empty-small"><MessageCircle size={22} /><strong>ابدأ محادثة خاصة</strong><span>ابحث عن طالب باسم المستخدم.</span><button className="rooms-inline-link" onClick={() => setShowSearch(true)}>البحث عن طالب</button></div>}
          </div>
        </>}
        <div className="rooms-list-footer"><Shield size={14} /><span>الدردشة مخصصة للتعلّم والتعاون الدراسي.</span></div>
      </aside>

      <main className="rooms-chat-panel">
        {tab === "rooms" && currentRoom ? <>
          {!currentRoom.myRole && currentRoom.grade === myGrade ? <div className="rooms-room-preview">
            <div className="rooms-preview-avatar">{currentRoom.imageUrl ? <img src={currentRoom.imageUrl} alt="" /> : <Users size={26} />}</div>
            <span className="rooms-kicker">غرفة مخصصة للصف {myGrade}</span><h2>{currentRoom.name}</h2><p>{currentRoom.memberCount.toLocaleString("ar")} أعضاء · لا يمكنك الانضمام إلا بحساب مسجّل في الصف نفسه.</p>
            <button className="rooms-primary-button" disabled={joinRoom.isPending} onClick={() => void onJoin(currentRoom.id)}><Users size={17} /> {joinRoom.isPending ? "جارٍ الانضمام…" : "انضم إلى الغرفة"}</button>
          </div> : <>
            <div className="rooms-conversation-head"><button type="button" className="rooms-mobile-back" onClick={() => setMobileView("list")} aria-label="العودة إلى قائمة الرومات"><ArrowRight size={19} /><span>الرومات</span></button><span className="rooms-avatar rooms-head-avatar">{currentRoom.imageUrl ? <img src={currentRoom.imageUrl} alt="" /> : <MessageSquareText size={20} />}</span><div><h2>{currentRoom.name}</h2><p><Users size={14} /> غرفة الصف {currentRoom.grade} · {currentRoom.memberCount.toLocaleString("ar")} أعضاء</p></div><div className="rooms-head-actions">{currentRoom.myRole === "owner" && <span className="rooms-role-badge">مالك الغرفة</span>}{currentRoom.myRole === "moderator" && <span className="rooms-role-badge">مشرف</span>}{canDeleteCurrentRoom && <button className="rooms-delete-room-shortcut" title="حذف المجموعة" aria-label="حذف المجموعة" onClick={() => setShowDeleteConfirm(true)}><Trash2 size={16} /><span>حذف المجموعة</span></button>}{canManage && <button className="rooms-icon-button" title="إعدادات الغرفة" aria-label="إعدادات الغرفة" onClick={() => { setEditName(currentRoom.name); setShowSettings((value) => !value); }}><Settings2 size={18} /></button>}{currentRoom.myRole !== "owner" && !isPlatformOwner && <button className="rooms-leave-button" onClick={() => void onLeave()}>مغادرة</button>}</div></div>
            {showSettings && <div className="rooms-settings-panel"><form onSubmit={(event) => void onSaveRoom(event)}><label>اسم الغرفة<input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={80} /></label><label className="rooms-image-picker"><ImagePlus size={17} /><span>{roomImage?.name || "اختر صورة PNG أو JPEG أو WebP (حتى 2 MiB)"}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setRoomImage(event.target.files?.[0] ?? null)} /></label><button className="rooms-primary-button" disabled={updateRoom.isPending}>حفظ التعديلات</button>{canDeleteCurrentRoom && <button type="button" className="rooms-delete-room-button" onClick={() => setShowDeleteConfirm(true)} disabled={deleteRoom.isPending}>{deleteRoom.isPending ? "جارٍ الحذف…" : "حذف الغرفة نهائيًا"}</button>}</form><div className="rooms-members"><strong>الأعضاء والمشرفون</strong>{membersQuery.isLoading && <small>جارٍ تحميل الأعضاء…</small>}{membersQuery.data?.map((member) => <div className="rooms-member-row" key={member.userId}><span className="rooms-member-avatar">{member.displayName.slice(0, 1)}</span><span className="rooms-member-name"><b>{member.displayName}</b><small>{member.role === "owner" ? "المالك" : member.role === "moderator" ? "مشرف" : "عضو"}</small></span>{(currentRoom.myRole === "owner" || isPlatformOwner) && member.role !== "owner" && <button className="rooms-member-action" onClick={() => void onToggleModerator(member.userId, member.role !== "moderator")}>{member.role === "moderator" ? "إلغاء الإشراف" : "تعيين مشرف"}</button>}{canManage && member.role === "member" && member.userId !== user.id && <button className="rooms-member-remove" onClick={() => void onRemoveMember(member.userId)}>إزالة</button>}</div>)}</div></div>}
            <div className="rooms-messages" aria-live="polite">
              {roomMessagesQuery.isLoading && roomMessages.length === 0 && <div className="rooms-list-hint">جارٍ تحميل الرسائل…</div>}
              {visibleMessages.map((message) => <article key={message.id} className={`rooms-message ${message.authorUserId === user.id ? "rooms-message-mine" : ""}`}><span className="rooms-message-avatar">{message.authorName.slice(0, 1)}</span><div className="rooms-message-content"><div className="rooms-message-meta"><strong>{message.authorName}</strong><time>{clock(message.createdAt)}</time></div><p>{message.body}</p>{message.attachment && <button className="rooms-message-attachment" type="button" onClick={() => void openRoomPdf(message)} disabled={roomAttachmentUrl.isPending}><FileText size={17} /><span><b>{message.attachment.name}</b><small>{(message.attachment.sizeBytes / (1024 * 1024)).toFixed(1)} MiB · فتح داخل الموقع</small></span></button>}</div></article>)}
              {!roomMessagesQuery.isLoading && roomMessages.length === 0 && <div className="rooms-empty-chat"><MessageSquareText size={29} /><strong>ابدأ جلسة المذاكرة</strong><span>شارك سؤالًا من المنهج أو فكرة تساعد زملاءك.</span></div>}
            </div>
            {currentRoom.myRole ? <form className={`rooms-composer ${canSendPdf ? "rooms-composer-pdf" : ""}`} onSubmit={(event) => void submitMessage(event)}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1500} placeholder="اكتب رسالة دراسية…" rows={1} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />{canSendPdf && <label className="rooms-attach-button" title="إرفاق ملف PDF (حتى 8 MiB)"><input type="file" accept=".pdf,application/pdf" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file && file.size > 8 * 1024 * 1024) { setError("حجم ملف PDF يجب ألا يتجاوز 8 MiB."); setPdfAttachment(null); } else if (file && !file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") { setError("اختر ملف PDF فقط."); setPdfAttachment(null); } else { setError(""); setPdfAttachment(file); } event.currentTarget.value = ""; }} />{pdfAttachment ? <FileText size={18} /> : <Paperclip size={18} />}</label>}<button className="rooms-send-button" disabled={(!draft.trim() && !pdfAttachment) || isSending} aria-label="إرسال الرسالة"><Send size={18} /></button>{pdfAttachment && <span className="rooms-composer-file"><FileText size={14} /><span>{pdfAttachment.name}</span><button type="button" onClick={() => setPdfAttachment(null)} aria-label="إزالة الملف"><X size={14} /></button></span>}<small>{canSendPdf ? "إرفاق PDF لمالك الغرفة ومشرفيها ومالكي المنصة · Enter للإرسال" : "Enter للإرسال · Shift + Enter لسطر جديد"}</small></form> : <div className="rooms-read-only-note" role="status"><LockKeyhole size={15} /><span>وضع القراءة فقط · يمكنك مشاهدة رسائل الصف {currentRoom.grade}، والإرسال متاح لأعضاء الصف نفسه فقط.</span></div>}
          </>}
        </> : tab === "rooms" ? <div className="rooms-empty-chat"><Users size={30} /><strong>اختر غرفة أو أنشئ واحدة</strong><span>ستظهر هنا محادثات الغرف التي تنضم إليها.</span><button className="rooms-primary-button" onClick={() => setShowCreate(true)}><Plus size={16} /> إنشاء غرفة لصفك</button></div> : currentConversation ? <>
          <div className="rooms-conversation-head"><button type="button" className="rooms-mobile-back" onClick={() => setMobileView("list")} aria-label="العودة إلى قائمة المحادثات"><ArrowRight size={19} /><span>المحادثات</span></button><span className="rooms-avatar rooms-person-avatar rooms-head-avatar">{currentConversation.displayName.slice(0, 1)}</span><div><h2>{currentConversation.displayName}</h2><p>@{currentConversation.username} · محادثة خاصة</p></div><span className="rooms-private-badge"><LockKeyhole size={13} /> خاصة</span></div>
          <div className="rooms-messages" aria-live="polite">{directMessagesQuery.isLoading && directMessages.length === 0 && <div className="rooms-list-hint">جارٍ تحميل الرسائل…</div>}{visibleMessages.map((message) => <article key={message.id} className={`rooms-message ${message.authorUserId === user.id ? "rooms-message-mine" : ""}`}><span className="rooms-message-avatar">{message.authorName.slice(0, 1)}</span><div className="rooms-message-content"><div className="rooms-message-meta"><strong>{message.authorName}</strong><time>{clock(message.createdAt)}</time></div><p>{message.body}</p>{message.voice && <div className="rooms-voice-message"><span><Mic size={15} /> تسجيل صوتي خاص · {Math.ceil(message.voice.durationMs / 1000)} ث</span>{voiceUrls[message.id] ? <audio controls preload="none" src={voiceUrls[message.id]} /> : <button type="button" onClick={() => void loadVoiceNote(message)} disabled={directVoiceUrl.isPending}>تشغيل التسجيل</button>}</div>}</div></article>)}{!directMessagesQuery.isLoading && directMessages.length === 0 && <div className="rooms-empty-chat"><MessageCircle size={28} /><strong>ابدأ المحادثة</strong><span>تواصل مع الطلاب أو مراسلة مشرف المنصة للدعم.</span></div>}</div>
          <form className="rooms-composer rooms-direct-composer" onSubmit={(event) => void submitMessage(event)}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1500} placeholder="اكتب رسالة دراسية أو سجّل صوتًا…" rows={1} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button type="button" className={`rooms-voice-button ${isRecording ? "is-recording" : ""}`} onClick={() => isRecording ? stopVoiceRecording() : void startVoiceRecording()} aria-label={isRecording ? "إيقاف التسجيل" : "بدء تسجيل صوتي"} title={isRecording ? "إيقاف التسجيل" : "تسجيل صوتي؛ لا يُرسل للمراجعة بالذكاء الاصطناعي"}>{isRecording ? <Square size={17} /> : <Mic size={18} />}</button><button className="rooms-send-button" disabled={(!draft.trim() && !recordedVoice) || isSending || isRecording} aria-label="إرسال الرسالة"><Send size={18} /></button>{recordedVoice && <span className="rooms-composer-file"><Mic size={14} /><span>تسجيل صوتي جاهز · {Math.ceil(recordedVoiceDuration / 1000)} ث</span><button type="button" onClick={() => { setRecordedVoice(null); setRecordedVoiceDuration(0); }} aria-label="إزالة التسجيل"><X size={14} /></button></span>}<small>{isRecording ? "جارٍ التسجيل… اضغط الميكروفون للإيقاف" : "التسجيل الصوتي خاص ولا يُرسل إلى الذكاء الاصطناعي · Enter للإرسال"}</small></form>
        </> : <div className="rooms-empty-chat"><MessageCircle size={30} /><strong>اختر محادثة خاصة</strong><span>ابحث عن طالب أو تواصل مع أحد مشرفي المنصة.</span><button className="rooms-primary-button" onClick={() => setShowSearch(true)}><Search size={16} /> البحث عن حساب أو مشرف</button></div>}
        {(feedback || error) && <div className={`rooms-inline-status ${error ? "is-error" : ""}`} role="status">{error || feedback}</div>}
      </main>
    </div>

    {showDeleteConfirm && canDeleteCurrentRoom && currentRoom && <div className="rooms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteRoom.isPending) setShowDeleteConfirm(false); }}><section className="rooms-modal rooms-delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="rooms-delete-title" aria-describedby="rooms-delete-warning"><div className="rooms-modal-head"><div><span className="rooms-kicker">إجراء نهائي</span><h2 id="rooms-delete-title">حذف «{currentRoom.name}»؟</h2></div><button className="rooms-icon-button" type="button" onClick={() => setShowDeleteConfirm(false)} disabled={deleteRoom.isPending} aria-label="إلغاء"><X size={18} /></button></div><p id="rooms-delete-warning">سيُحذف سجل الغرفة ورسائلها وعضوياتها نهائيًا. ملفات PDF المخزّنة قد تبقى في التخزين الخاص ولا تُمحى تلقائيًا.</p><div className="rooms-delete-confirm-actions"><button type="button" className="rooms-secondary-button" onClick={() => setShowDeleteConfirm(false)} disabled={deleteRoom.isPending}>إبقاء المجموعة</button><button type="button" className="rooms-delete-room-button" onClick={() => void onDeleteRoom()} disabled={deleteRoom.isPending}><Trash2 size={16} />{deleteRoom.isPending ? "جارٍ الحذف…" : "حذف المجموعة نهائيًا"}</button></div></section></div>}
    {showCreate && <div className="rooms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}><section className="rooms-modal" role="dialog" aria-modal="true" aria-labelledby="rooms-create-title"><div className="rooms-modal-head"><div><span className="rooms-kicker">{isProjectOwner ? `الصف المستهدف ${roomGrade}` : `الصف ${myGrade}`}</span><h2 id="rooms-create-title">إنشاء غرفة دراسة</h2></div><button className="rooms-icon-button" onClick={() => setShowCreate(false)} aria-label="إغلاق"><X size={18} /></button></div><p>{isProjectOwner ? "ستُنشأ الغرفة مباشرةً وستكون مالكها." : "سيصل طلبك إلى علي أو MbrS1_0er. لن تُنشأ المجموعة إلا بعد موافقة أحدهما."} لا يمكن لطلاب الصفوف الأخرى الانضمام.</p><form onSubmit={(event) => void submitCreateRoom(event)}>{isProjectOwner && <label>الصف المستهدف<select value={roomGrade} onChange={(event) => setRoomGrade(Number(event.target.value))}>{Array.from({ length: 8 }, (_, index) => index + 5).map((grade) => <option key={grade} value={grade}>الصف {grade}</option>)}</select></label>}<label>اسم الغرفة<input autoFocus value={roomName} onChange={(event) => setRoomName(event.target.value)} maxLength={80} placeholder="مثل: مراجعة الرياضيات" /></label><button className="rooms-primary-button" disabled={createRoom.isPending || requestCreation.isPending}><Plus size={17} /> {createRoom.isPending || requestCreation.isPending ? "جارٍ الإرسال…" : isProjectOwner ? "إنشاء الغرفة" : "إرسال طلب الموافقة"}</button></form></section></div>}
    {showSearch && <div className="rooms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowSearch(false); }}><section className="rooms-modal rooms-search-modal" role="dialog" aria-modal="true" aria-labelledby="rooms-search-title"><div className="rooms-modal-head"><div><span className="rooms-kicker">محادثة جديدة</span><h2 id="rooms-search-title">ابحث عن طالب أو مشرف</h2></div><button className="rooms-icon-button" onClick={() => setShowSearch(false)} aria-label="إغلاق"><X size={18} /></button></div><p>ابحث باسم المستخدم أو اختر مشرفًا من القائمة. لا تظهر عناوين البريد أو معلومات الحساب الخاصة.</p><label className="rooms-search-field"><Search size={16} /><input autoFocus value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="اكتب اسم المستخدم…" maxLength={32} /></label><div className="rooms-search-results">{searchTerm.trim().length < 2 ? <span>اكتب حرفين على الأقل لبحث الحسابات.</span> : peopleQuery.isLoading ? <span>جارٍ البحث…</span> : peopleQuery.error ? <span>تعذر البحث الآن.</span> : peopleQuery.data?.length ? peopleQuery.data.map((person) => <button key={person.userId} onClick={() => void onOpenPerson(person.username)}><span className="rooms-person-avatar">{person.displayName.slice(0, 1)}</span><span><strong>{person.displayName}</strong><small>@{person.username}{person.roleLabel ? ` · ${person.roleLabel}` : ""}</small></span><ArrowRight size={16} /></button>) : <span>لم يُعثر على حساب بهذا الاسم.</span>}</div><div className="rooms-moderator-directory"><div className="rooms-moderator-title"><Shield size={15} /><strong>المشرفون ومالكو المنصة</strong></div><div className="rooms-search-results">{moderatorsQuery.isLoading ? <span>جارٍ تحميل قائمة المشرفين…</span> : moderatorsQuery.error ? <span>تعذر تحميل قائمة المشرفين.</span> : moderatorsQuery.data?.length ? moderatorsQuery.data.map((person) => <button key={person.userId} onClick={() => void onOpenPerson(person.username)}><span className="rooms-person-avatar">{person.displayName.slice(0, 1)}</span><span><strong>{person.displayName}</strong><small>@{person.username} · {person.roleLabel}</small></span><ArrowRight size={16} /></button>) : <span>لا توجد حسابات مشرفين أخرى.</span>}</div></div></section></div>}
    {pdfReader && <div className="rooms-pdf-reader-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPdfReader(null); }}><section className="rooms-pdf-reader" role="dialog" aria-modal="true" aria-label={`قراءة ${pdfReader.name}`}><header><strong>{pdfReader.name}</strong><button type="button" onClick={() => setPdfReader(null)} aria-label="إغلاق قارئ PDF"><X size={19} /></button></header><iframe src={pdfReader.url} title={`قراءة ${pdfReader.name}`} /> <p>رابط القراءة مؤقت ومتاح لأعضاء الغرفة فقط.</p></section></div>}
  </section>;
}
