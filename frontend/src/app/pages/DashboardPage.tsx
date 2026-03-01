import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  Sparkles,
  LogOut,
  History,
  Lightbulb,
  Loader2,
  Copy,
  Check,
  Download,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Card } from "../components/ui/card";
import { Separator } from "../components/ui/separator";
import { fetchCurrentUser, getCurrentUser, isAuthenticated, logout } from "../lib/auth";
import type { Idea } from "../lib/auth";
import {
  detectDomain,
  exportConversationAsText,
  exportIdeaAsText,
  getDomainLabel,
  getConversationById,
  getDomains,
  getLatestConversation,
  streamConversationReply,
  type ConversationMessage,
} from "../lib/ideas";

const FOLLOW_UP_PROMPTS = [
  "Peux-tu approfondir cette idee avec un exemple concret ?",
  "Quelles sont les etapes prioritaires pour commencer cette semaine ?",
  "Quels risques dois-je anticiper et comment les reduire ?",
];

const API_INPUT_MAX_LENGTH = 3000;
const FOLLOW_UP_INPUT_MAX_LENGTH = 800;

interface ChatTurn {
  id: string;
  question: string;
  answer: string;
  questionAt: string;
  answerAt?: string;
  loading: boolean;
  error?: string;
  idea: Idea | null;
  messageId?: number;
}

interface ResultSectionProps {
  title: string;
  items: string[];
  onCopy: (text: string, index: number) => void;
  copiedIndex: number | null;
  offset?: number;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const conversationParam = searchParams.get("conversation");
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const activeStreamControllerRef = useRef<AbortController | null>(null);

  const [user, setUser] = useState(getCurrentUser());
  const [inputText, setInputText] = useState("");
  const [followUpQuestion, setFollowUpQuestion] = useState("");
  const [domain, setDomain] = useState("");
  const [detectedDomain, setDetectedDomain] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [generatedIdea, setGeneratedIdea] = useState<Idea | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversationTitle, setConversationTitle] = useState("");
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;

    if (!isAuthenticated()) {
      navigate("/");
      return;
    }

    (async () => {
      try {
        const current = await fetchCurrentUser();
        if (!mounted) return;
        setUser(current);
      } catch {
        logout();
        if (mounted) navigate("/");
        return;
      }

      try {
        const requestedId = conversationParam ? Number(conversationParam) : null;
        if (requestedId && Number.isInteger(requestedId) && requestedId > 0) {
          const targetConversation = await getConversationById(requestedId);
          if (!mounted) return;
          setConversationId(targetConversation.id);
          setConversationTitle(targetConversation.title || `Conversation #${targetConversation.id}`);
          setDomain(targetConversation.domain || "");
          const targetTurns = messagesToTurns(targetConversation.messages);
          setChatTurns(targetTurns);
          setGeneratedIdea(findLatestIdea(targetTurns));
          return;
        }

        const latestConversation = await getLatestConversation();
        if (!mounted || !latestConversation) return;
        setConversationId(latestConversation.id);
        setConversationTitle(latestConversation.title || `Conversation #${latestConversation.id}`);
        setDomain(latestConversation.domain || "");
        const turns = messagesToTurns(latestConversation.messages);
        setChatTurns(turns);
        const lastIdea = findLatestIdea(turns);
        setGeneratedIdea(lastIdea);
      } catch {
        // Keep dashboard usable if history loading fails.
      }
    })();

    return () => {
      mounted = false;
    };
  }, [navigate, conversationParam]);

  useEffect(() => {
    if (!chatScrollRef.current) return;
    chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [chatTurns]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const handleStopStreaming = () => {
    activeStreamControllerRef.current?.abort();
  };

  const submitQuestion = async (questionRaw: string) => {
    const question = questionRaw.trim();
    if (!question) return;
    if (loading) return;

    if (question.length > API_INPUT_MAX_LENGTH) {
      setStatusMessage(`Le message est limite a ${API_INPUT_MAX_LENGTH} caracteres.`);
      return;
    }

    const autoDomain = detectDomain(question);
    const effectiveDomain = domain || autoDomain || generatedIdea?.domain || "other";
    const turnId = createTurnId();
    const questionAt = new Date().toISOString();
    const controller = new AbortController();
    activeStreamControllerRef.current = controller;

    setDetectedDomain(autoDomain);
    setLoading(true);
    setStatusMessage("");
    setChatTurns((prev) => [
      ...prev,
      {
        id: turnId,
        question,
        answer: "",
        questionAt,
        loading: true,
        idea: null,
      },
    ]);

    try {
      const result = await streamConversationReply(
        {
          question,
          domain: effectiveDomain,
          conversationId,
          signal: controller.signal,
        },
        {
          onChunk: (chunk) => {
            setChatTurns((prev) =>
              prev.map((turn) =>
                turn.id === turnId
                  ? { ...turn, answer: `${turn.answer}${chunk}` }
                  : turn,
              ),
            );
          },
        },
      );

      setConversationId(result.conversation.id);
      setConversationTitle(result.conversation.title || `Conversation #${result.conversation.id}`);
      setGeneratedIdea(result.idea);
      setDomain(result.conversation.domain || effectiveDomain);
      setChatTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                loading: false,
                error: undefined,
                idea: result.idea,
                messageId: result.message.id,
                answer: result.message.content || turn.answer,
                answerAt: result.message.created_at,
              }
            : turn,
        ),
      );
      setStatusMessage("Reponse generee avec succes.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erreur pendant la generation";
      setStatusMessage(message);
      setChatTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId
            ? { ...turn, loading: false, error: message, answerAt: turn.answer ? new Date().toISOString() : undefined }
            : turn,
        ),
      );
    } finally {
      setLoading(false);
      if (activeStreamControllerRef.current === controller) {
        activeStreamControllerRef.current = null;
      }
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuestion(inputText);
  };

  const handleFollowUpGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const followUp = followUpQuestion.trim();
    if (!followUp) return;
    if (followUp.length > FOLLOW_UP_INPUT_MAX_LENGTH) {
      setStatusMessage(`La relance est limitee a ${FOLLOW_UP_INPUT_MAX_LENGTH} caracteres.`);
      return;
    }
    setFollowUpQuestion("");
    await submitQuestion(followUp);
    setInputText(followUp);
  };

  const handleRetry = async (question: string) => {
    await submitQuestion(question);
  };

  const handleMainInputKeyDown = async (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      await submitQuestion(inputText);
    }
  };

  const handleFollowUpKeyDown = async (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const followUp = followUpQuestion.trim();
      if (!followUp) return;
      if (followUp.length > FOLLOW_UP_INPUT_MAX_LENGTH) {
        setStatusMessage(`La relance est limitee a ${FOLLOW_UP_INPUT_MAX_LENGTH} caracteres.`);
        return;
      }
      setFollowUpQuestion("");
      await submitQuestion(followUp);
      setInputText(followUp);
    }
  };

  const queueFollowUp = (followUpRaw: string) => {
    if (loading) return;

    const followUp = followUpRaw.trim();
    if (!followUp) return;

    if (followUp.length > FOLLOW_UP_INPUT_MAX_LENGTH) {
      setFollowUpQuestion(followUp.slice(0, FOLLOW_UP_INPUT_MAX_LENGTH));
      setStatusMessage(`La relance est limitee a ${FOLLOW_UP_INPUT_MAX_LENGTH} caracteres.`);
    } else {
      setFollowUpQuestion(followUp);
      setStatusMessage('Relance pre-remplie. Cliquez sur "Envoyer la relance".');
    }

    requestAnimationFrame(() => {
      const field = document.getElementById("follow-up-question") as HTMLTextAreaElement | null;
      if (!field) return;
      field.scrollIntoView({ behavior: "smooth", block: "center" });
      field.focus();
    });
  };

  const handleQuickDeepen = (turn: ChatTurn) => {
    const context = turn.answer ? `\nContexte: ${turn.answer.slice(0, 260)}` : "";
    queueFollowUp(`Approfondis la reponse precedente avec un exemple concret et des etapes claires.${context}`);
  };

  const handleQuickPlan = (turn: ChatTurn) => {
    const context = turn.answer ? `\nContexte: ${turn.answer.slice(0, 260)}` : "";
    queueFollowUp(`Transforme cela en plan d'action concret en 5 etapes.${context}`);
  };

  const handleCopyMessage = (turn: ChatTurn) => {
    if (!turn.answer) return;
    navigator.clipboard.writeText(turn.answer);
    const fallbackId = Number(turn.id.replace(/\D/g, "")) || Date.now();
    setCopiedMessageId(turn.messageId ?? fallbackId);
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  const handleCopyResultItem = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleExportIdea = async () => {
    if (!generatedIdea) return;
    try {
      const text = await exportIdeaAsText(generatedIdea.id);
      downloadText(text, `realizen-idea-${generatedIdea.id}.txt`);
      setStatusMessage("Export texte idee termine.");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Erreur pendant l'export idee");
    }
  };

  const handleExportConversation = async () => {
    if (!conversationId) return;
    try {
      const text = await exportConversationAsText(conversationId);
      downloadText(text, `realizen-conversation-${conversationId}.txt`);
      setStatusMessage("Export conversation termine.");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Erreur pendant l'export conversation");
    }
  };

  const handleReset = () => {
    activeStreamControllerRef.current?.abort();
    setInputText("");
    setFollowUpQuestion("");
    setDomain("");
    setDetectedDomain("");
    setStatusMessage("");
    setGeneratedIdea(null);
    setConversationId(null);
    setConversationTitle("");
    setChatTurns([]);
    setCopiedMessageId(null);
    setCopiedIndex(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#E0F2FE] to-[#DBEAFE] relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-10 right-20 w-64 h-64 bg-[#06B6D4] rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-pulse" />
        <div className="absolute bottom-10 left-20 w-80 h-80 bg-[#2563EB] rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-pulse" />
      </div>

      <header className="fixed top-0 left-0 right-0 z-30 border-b border-white/60 bg-white/85 backdrop-blur-md shadow-[0_6px_20px_-16px_rgba(15,23,42,0.45)]">
        <div className="container mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-[#06B6D4] to-[#2563EB] rounded-xl flex items-center justify-center shadow-lg transform transition-transform duration-400 hover:rotate-180 hover:scale-110">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold bg-gradient-to-r from-[#2563EB] to-[#06B6D4] bg-clip-text text-transparent">
              RealiZen-AI
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-[#1E293B]">{user?.username}</p>
              <p className="text-xs text-[#64748B]">{user?.email}</p>
            </div>
            <Button
              variant="outline"
              onClick={() => navigate("/history")}
              className="h-9 border-[#06B6D4]/30 hover:border-[#06B6D4] hover:bg-[#06B6D4]/10"
            >
              <History className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Historique</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleLogout}
              className="h-9 border-red-300 hover:border-red-500 hover:bg-red-50 text-red-600"
            >
              <LogOut className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Deconnexion</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 sm:px-6 pt-24 sm:pt-28 py-6 sm:py-8 pb-28 sm:pb-8 relative z-10">
        <div className="text-center mb-6 sm:mb-8">
          <p className="text-[11px] sm:text-xs uppercase tracking-[0.16em] text-[#0891B2] font-semibold mb-2">
            Dashboard Conversation
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-[#1E293B] mb-2">Liberez votre creativite</h2>
          <p className="text-[#64748B] text-sm sm:text-lg">
            Transformez vos idees vagues en conversation utile et actionnable
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6 lg:gap-8">
          <div className={chatTurns.length > 0 ? "order-2 lg:order-1 hidden lg:block" : "order-2 lg:order-1"}>
            <Card className="p-5 sm:p-6 rounded-2xl shadow-xl backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30">
              <div className="flex items-center gap-2 mb-1">
                <Lightbulb className="w-6 h-6 text-[#06B6D4]" />
                <h3 className="text-xl font-semibold text-[#1E293B]">Posez votre question</h3>
              </div>
              <p className="text-xs text-[#64748B] mb-6">
                Conseil: soyez specifique pour obtenir une reponse plus exploitable.
              </p>

              <form onSubmit={handleGenerate} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="idea" className="text-[#1E293B]">Votre question</Label>
                  <Textarea
                    id="idea"
                    placeholder="Ex: Je veux lancer un produit local, quels risques prioriser ?"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => void handleMainInputKeyDown(e)}
                    className="min-h-32 border-[#06B6D4]/30 focus:border-[#2563EB] bg-white resize-none"
                    maxLength={API_INPUT_MAX_LENGTH}
                    required
                    disabled={loading}
                  />
                  <p className="text-[11px] text-right text-[#64748B]">
                    {inputText.length}/{API_INPUT_MAX_LENGTH}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="domain" className="text-[#1E293B]">Domaine (optionnel)</Label>
                  <select
                    id="domain"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    disabled={loading}
                    className="w-full h-10 rounded-md border border-[#06B6D4]/30 focus:border-[#2563EB] bg-white px-3 text-sm text-[#1E293B] outline-none"
                  >
                    <option value="">Selectionner un domaine</option>
                    {getDomains().map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  {detectedDomain && (
                    <p className="text-xs text-[#64748B] mt-1">
                      Domaine detecte: <strong>{getDomainLabel(detectedDomain)}</strong>
                    </p>
                  )}
                  {statusMessage && (
                    <p className="text-xs text-[#334155] mt-1">{statusMessage}</p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      disabled={loading}
                      className="flex-1 bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-[#1E40AF] hover:to-[#0891B2] text-white shadow-lg hover:shadow-xl transition-all duration-300"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                          Generation en cours...
                        </>
                      ) : (
                        <>Envoyer</>
                      )}
                    </Button>
                    {(chatTurns.length > 0 || generatedIdea) && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleReset}
                        className="border-[#64748B]/30"
                      >
                        Nouveau
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </Card>
          </div>

          <div className="order-1 lg:order-2">
            <Card className="p-4 sm:p-6 rounded-2xl shadow-xl backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30 min-h-[500px]">
              {chatTurns.length > 0 ? (
                <div className="space-y-6">
                  <div className="sticky top-0 z-10 rounded-xl border border-[#06B6D4]/20 bg-white/92 backdrop-blur-md p-3 shadow-sm">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.14em] text-[#0891B2] font-semibold">
                          Conversation
                        </p>
                        <h3 className="text-lg sm:text-xl font-semibold text-[#1E293B]">Conversation IA</h3>
                        {conversationTitle && (
                          <p className="text-xs text-[#64748B] mt-0.5">{conversationTitle}</p>
                        )}
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0 sm:overflow-visible snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleReset}
                        className="h-8 shrink-0 snap-start whitespace-nowrap border-[#64748B]/30 hover:border-[#64748B]"
                      >
                        Nouveau chat
                      </Button>
                      {loading && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleStopStreaming}
                          className="h-8 shrink-0 snap-start whitespace-nowrap border-amber-300 text-amber-700 hover:bg-amber-50"
                        >
                          Stop
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleExportIdea}
                        disabled={!generatedIdea || loading}
                        className="h-8 shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30 hover:border-[#06B6D4]"
                      >
                        <Download className="w-4 h-4 mr-1" />
                        <span className="hidden sm:inline">Export idea</span>
                        <span className="sm:hidden">Idea</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleExportConversation}
                        disabled={!conversationId || loading}
                        className="h-8 shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30 hover:border-[#06B6D4]"
                      >
                        <Download className="w-4 h-4 mr-1" />
                        <span className="hidden sm:inline">Export chat</span>
                        <span className="sm:hidden">Chat</span>
                      </Button>
                      </div>
                    </div>
                  </div>

                  <div
                    ref={chatScrollRef}
                    className="space-y-4 max-h-[44vh] sm:max-h-[360px] overflow-y-auto pr-1 sm:pr-2 rounded-xl border border-[#E0F2FE] bg-gradient-to-b from-[#F8FBFF] to-white p-2 sm:p-3"
                  >
                    {chatTurns.map((turn) => (
                      <div key={turn.id} className="space-y-2 transition-all duration-200">
                        <div className="flex justify-end">
                          <div className="max-w-[94%] sm:max-w-[88%] flex items-end gap-2">
                            <div className="rounded-2xl rounded-br-sm bg-gradient-to-r from-[#1D4ED8] to-[#0284C7] text-white p-3 shadow-sm border border-white/20">
                              <p className="text-[11px] uppercase tracking-[0.12em] text-white/80 mb-1">Vous</p>
                              <p className="text-sm whitespace-pre-line">{turn.question}</p>
                              <p className="mt-2 text-[10px] text-white/80 text-right">
                                {formatMessageTime(turn.questionAt)}
                              </p>
                            </div>
                            <div className="h-8 w-8 shrink-0 rounded-full bg-[#1D4ED8] text-white text-[11px] font-bold flex items-center justify-center shadow-sm ring-2 ring-white/50">
                              U
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-start">
                          <div className="max-w-[96%] sm:max-w-[92%] flex items-end gap-2">
                            <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-r from-[#06B6D4] to-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center shadow-sm ring-2 ring-white">
                              AI
                            </div>
                            <div className="rounded-2xl rounded-bl-sm bg-gradient-to-r from-[#F8FAFC] to-[#EFF6FF] p-3 border border-[#06B6D4]/20 shadow-sm">
                            {turn.error ? (
                              <div className="space-y-2">
                                <p className="text-sm text-red-600">{turn.error}</p>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleRetry(turn.question)}
                                  className="border-red-300 text-red-600 hover:bg-red-50"
                                >
                                  Reessayer
                                </Button>
                              </div>
                            ) : (
                              <>
                                {turn.answer ? (
                                  <>
                                    <p className="text-[11px] uppercase tracking-[0.12em] text-[#0891B2] font-semibold mb-1">
                                      RealiZen AI
                                    </p>
                                    <p className="text-sm text-[#1E293B] leading-6 whitespace-pre-line">
                                      {turn.answer}
                                    </p>
                                    <p className="mt-2 text-[10px] text-[#64748B] text-right">
                                      {formatMessageTime(turn.answerAt || turn.questionAt)}
                                    </p>
                                  </>
                                ) : (
                                  <TypingIndicator />
                                )}
                                {turn.loading && turn.answer && <TypingIndicator compact />}
                                {!turn.loading && turn.answer && (
                                  <div className="flex gap-2 mt-3 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap sm:overflow-visible snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleCopyMessage(turn)}
                                      className="h-7 px-2 text-xs shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30"
                                    >
                                      {copiedMessageId === (turn.messageId ?? Number(turn.id.replace(/\D/g, ""))) ? (
                                        <>
                                          <Check className="w-3 h-3 mr-1 text-green-600" />
                                          Copie
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3 mr-1" />
                                          Copier
                                        </>
                                      )}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleRetry(turn.question)}
                                      disabled={loading}
                                      className="h-7 px-2 text-xs shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30"
                                    >
                                      Regenerer
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleQuickDeepen(turn)}
                                      disabled={loading}
                                      className="h-7 px-2 text-xs shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30"
                                    >
                                      Approfondir
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleQuickPlan(turn)}
                                      disabled={loading}
                                      className="h-7 px-2 text-xs shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30"
                                    >
                                      Transformer en plan
                                    </Button>
                                  </div>
                                )}
                              </>
                            )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {generatedIdea && (
                    <>
                      <Separator />

                      <details className="sm:hidden rounded-lg border border-[#06B6D4]/20 bg-white/80 p-3">
                        <summary className="cursor-pointer text-sm font-semibold text-[#1E293B]">
                          Voir suggestions et plan
                        </summary>
                        <div className="space-y-4 max-h-[220px] overflow-y-auto pr-1 mt-3">
                          <ResultSection
                            title="Suggestions principales"
                            items={generatedIdea.generated_content.suggestions}
                            onCopy={handleCopyResultItem}
                            copiedIndex={copiedIndex}
                          />

                          <Separator />

                          <ResultSection
                            title="Variantes creatives"
                            items={generatedIdea.generated_content.variants}
                            onCopy={handleCopyResultItem}
                            copiedIndex={copiedIndex}
                            offset={generatedIdea.generated_content.suggestions.length}
                          />

                          {(generatedIdea.generated_content.plan?.length ?? 0) > 0 && (
                            <>
                              <Separator />
                              <ResultSection
                                title="Plan de realisation"
                                items={generatedIdea.generated_content.plan ?? []}
                                onCopy={handleCopyResultItem}
                                copiedIndex={copiedIndex}
                                offset={
                                  generatedIdea.generated_content.suggestions.length +
                                  generatedIdea.generated_content.variants.length
                                }
                              />
                            </>
                          )}

                          {(generatedIdea.generated_content.recommendations?.length ?? 0) > 0 && (
                            <>
                              <Separator />
                              <ResultSection
                                title="Recommandations"
                                items={generatedIdea.generated_content.recommendations ?? []}
                                onCopy={handleCopyResultItem}
                                copiedIndex={copiedIndex}
                                offset={
                                  generatedIdea.generated_content.suggestions.length +
                                  generatedIdea.generated_content.variants.length +
                                  (generatedIdea.generated_content.plan?.length || 0)
                                }
                              />
                            </>
                          )}
                        </div>
                      </details>

                      <div className="hidden sm:block space-y-4 max-h-[240px] overflow-y-auto pr-2">
                        <ResultSection
                          title="Suggestions principales"
                          items={generatedIdea.generated_content.suggestions}
                          onCopy={handleCopyResultItem}
                          copiedIndex={copiedIndex}
                        />

                        <Separator />

                        <ResultSection
                          title="Variantes creatives"
                          items={generatedIdea.generated_content.variants}
                          onCopy={handleCopyResultItem}
                          copiedIndex={copiedIndex}
                          offset={generatedIdea.generated_content.suggestions.length}
                        />

                        {(generatedIdea.generated_content.plan?.length ?? 0) > 0 && (
                          <>
                            <Separator />
                            <ResultSection
                              title="Plan de realisation"
                              items={generatedIdea.generated_content.plan ?? []}
                              onCopy={handleCopyResultItem}
                              copiedIndex={copiedIndex}
                              offset={
                                generatedIdea.generated_content.suggestions.length +
                                generatedIdea.generated_content.variants.length
                              }
                            />
                          </>
                        )}

                        {(generatedIdea.generated_content.recommendations?.length ?? 0) > 0 && (
                          <>
                            <Separator />
                            <ResultSection
                              title="Recommandations"
                              items={generatedIdea.generated_content.recommendations ?? []}
                              onCopy={handleCopyResultItem}
                              copiedIndex={copiedIndex}
                              offset={
                                generatedIdea.generated_content.suggestions.length +
                                generatedIdea.generated_content.variants.length +
                                (generatedIdea.generated_content.plan?.length || 0)
                              }
                            />
                          </>
                        )}
                      </div>
                    </>
                  )}

                  <div className="sticky bottom-0 z-10 pt-3 sm:pt-4 border-t border-[#06B6D4]/20 bg-white/95 backdrop-blur-sm pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                    <div className="rounded-xl border border-[#06B6D4]/20 bg-[#F8FAFC] p-3 sm:p-4 shadow-sm">
                      <h5 className="text-sm font-semibold text-[#1E293B] mb-2">
                        Poursuivre avec l&apos;IA
                      </h5>
                      <p className="text-xs text-[#64748B] mb-3">
                        Ajoutez une relance pour continuer, le chat precedent reste visible.
                      </p>
                      <div className="flex gap-2 overflow-x-auto pb-1 mb-3 sm:pb-0 sm:flex-wrap sm:overflow-visible snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {FOLLOW_UP_PROMPTS.map((prompt) => (
                          <Button
                            key={prompt}
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setFollowUpQuestion(prompt)}
                            className="h-7 px-2 text-xs shrink-0 snap-start whitespace-nowrap border-[#06B6D4]/30 hover:border-[#06B6D4]"
                          >
                            {prompt}
                          </Button>
                        ))}
                      </div>
                      <form onSubmit={handleFollowUpGenerate} className="space-y-2">
                        <Textarea
                          id="follow-up-question"
                          value={followUpQuestion}
                          onChange={(e) => setFollowUpQuestion(e.target.value)}
                          onKeyDown={(e) => void handleFollowUpKeyDown(e)}
                          placeholder="Ex: Peux-tu me donner une version MVP en 3 etapes ?"
                          className="min-h-16 sm:min-h-24 border-[#06B6D4]/30 focus:border-[#2563EB] bg-white resize-none"
                          maxLength={FOLLOW_UP_INPUT_MAX_LENGTH}
                          disabled={loading}
                        />
                        <p className="text-[11px] text-right text-[#64748B]">
                          {followUpQuestion.length}/{FOLLOW_UP_INPUT_MAX_LENGTH}
                        </p>
                        <div className="flex justify-stretch sm:justify-end">
                          <Button
                            type="submit"
                            size="sm"
                            disabled={loading || !followUpQuestion.trim()}
                            className="w-full sm:w-auto h-9 bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-[#1E40AF] hover:to-[#0891B2] text-white"
                          >
                            Envoyer la relance
                          </Button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <div className="w-24 h-24 bg-gradient-to-br from-[#06B6D4]/20 to-[#2563EB]/20 rounded-3xl flex items-center justify-center mb-4">
                    <Lightbulb className="w-12 h-12 text-[#06B6D4]" />
                  </div>
                  <h3 className="text-xl font-semibold text-[#1E293B] mb-2">Pret a creer ?</h3>
                  <p className="text-[#64748B] max-w-md">
                    Posez une question a gauche, puis poursuivez la conversation avec l&apos;IA.
                  </p>
                </div>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}

function TypingIndicator({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex items-center gap-1 ${compact ? "pt-2" : "py-1"}`}
      aria-label="L'IA est en train d'ecrire"
    >
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="h-2 w-2 rounded-full bg-[#06B6D4] animate-pulse"
          style={{ animationDelay: `${dot * 140}ms` }}
        />
      ))}
    </div>
  );
}

function ResultSection({
  title,
  items,
  onCopy,
  copiedIndex,
  offset = 0,
}: ResultSectionProps) {
  return (
    <div>
      <h4 className="font-semibold text-[#1E293B] mb-3">{title}</h4>
      <div className="space-y-2">
        {items.map((item, index) => {
          const actualIndex = offset + index;
          const key = `${title}-${index}-${item.slice(0, 20)}`;
          return (
            <div
              key={key}
              className="group flex items-start gap-2 p-3 rounded-lg bg-gradient-to-r from-[#F8FAFC] to-[#EFF6FF] hover:from-[#EFF6FF] hover:to-[#DBEAFE] transition-all"
            >
              <span className="text-[#64748B] mt-0.5">•</span>
              <p className="flex-1 text-[#1E293B] text-sm">{item}</p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onCopy(item, actualIndex)}
                className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
              >
                {copiedIndex === actualIndex ? (
                  <Check className="w-4 h-4 text-green-600" />
                ) : (
                  <Copy className="w-4 h-4 text-[#64748B]" />
                )}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function messagesToTurns(messages: ConversationMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];

  for (const message of messages) {
    if (message.role === "user") {
      turns.push({
        id: `turn-${message.id}`,
        question: message.content,
        answer: "",
        questionAt: message.created_at,
        loading: false,
        idea: null,
      });
      continue;
    }

    const lastTurn = turns[turns.length - 1];
    if (lastTurn && !lastTurn.answer) {
      lastTurn.answer = message.content;
      lastTurn.idea = message.idea;
      lastTurn.messageId = message.id;
      lastTurn.answerAt = message.created_at;
    } else {
      turns.push({
        id: `turn-${message.id}`,
        question: "",
        answer: message.content,
        questionAt: message.created_at,
        answerAt: message.created_at,
        loading: false,
        idea: message.idea,
        messageId: message.id,
      });
    }
  }

  return turns
    .map((turn) =>
      turn.question && !turn.answer
        ? { ...turn, error: "Aucune reponse enregistree pour ce message." }
        : turn,
    )
    .filter((turn) => turn.question || turn.answer);
}

function findLatestIdea(turns: ChatTurn[]): Idea | null {
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    if (turns[i].idea) return turns[i].idea;
  }
  return null;
}

function createTurnId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatMessageTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
