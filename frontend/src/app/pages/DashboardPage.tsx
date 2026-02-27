import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
// motion removed to avoid DOM issues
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
import { fetchCurrentUser, getCurrentUser, logout, isAuthenticated } from "../lib/auth";
import { generateIdeas, getDomains, getDomainLabel, exportIdeaAsText, detectDomain } from "../lib/ideas";
import type { Idea } from "../lib/auth";

export function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(getCurrentUser());
  const [inputText, setInputText] = useState("");
  const [domain, setDomain] = useState("");
  const [detectedDomain, setDetectedDomain] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [generatedIdea, setGeneratedIdea] = useState<Idea | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    let mounted = true;

    if (!isAuthenticated()) {
      navigate("/");
      return;
    }

    fetchCurrentUser()
      .then((current) => {
        if (mounted) {
          setUser(current);
        }
      })
      .catch(() => {
        logout();
        if (mounted) {
          navigate("/");
        }
      });

    return () => {
      mounted = false;
    };
  }, [navigate]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputText.trim()) return;

    const auto = detectDomain(inputText.trim());
    setDetectedDomain(auto);

    setLoading(true);
    // keep previous results visible until new ones arrive to avoid rapid mount/unmount

    try {
      const effectiveDomain = domain || auto || "other";
      const idea = await generateIdeas(inputText.trim(), effectiveDomain);
      setGeneratedIdea(idea);
      setStatusMessage("Idee generee avec succes.");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Erreur pendant la generation");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleExport = async () => {
    if (!generatedIdea) return;

    try {
      const text = await exportIdeaAsText(generatedIdea.id);
      const blob = new Blob([text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `realizen-idea-${generatedIdea.id}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage("Export texte termine.");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Erreur pendant l'export");
    }
  };

  const handleReset = () => {
    setInputText("");
    setDomain("");
    setGeneratedIdea(null);
    setStatusMessage("");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#E0F2FE] to-[#DBEAFE] relative overflow-hidden">
      {/* Decorative background circles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-10 right-20 w-64 h-64 bg-[#06B6D4] rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-pulse" />
        <div className="absolute bottom-10 left-20 w-80 h-80 bg-[#2563EB] rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-pulse" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-white/50 bg-white/80 backdrop-blur-md">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 bg-gradient-to-br from-[#06B6D4] to-[#2563EB] rounded-xl flex items-center justify-center shadow-lg transform transition-transform duration-400 hover:rotate-180 hover:scale-110"
            >
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-[#2563EB] to-[#06B6D4] bg-clip-text text-transparent">
              RealiZen-AI
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-[#1E293B]">
                {user?.username}
              </p>
              <p className="text-xs text-[#64748B]">{user?.email}</p>
            </div>
            <Button
              variant="outline"
              onClick={() => navigate("/history")}
              className="border-[#06B6D4]/30 hover:border-[#06B6D4] hover:bg-[#06B6D4]/10"
            >
              <History className="w-4 h-4 mr-2" />
              Historique
            </Button>
            <Button
              variant="outline"
              onClick={handleLogout}
              className="border-red-300 hover:border-red-500 hover:bg-red-50 text-red-600"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Déconnexion
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8 relative z-10">
        <div>
          <div className="text-center mb-8">
            <h2 className="text-4xl font-bold text-[#1E293B] mb-2">
              Libérez votre créativité
            </h2>
            <p className="text-[#64748B] text-lg">
              Transformez vos idées vagues en concepts structurés
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-8">
            {/* Input Section */}
            <div>
              <Card className="p-6 shadow-xl backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30">
                <div className="flex items-center gap-2 mb-6">
                  <Lightbulb className="w-6 h-6 text-[#06B6D4]" />
                  <h3 className="text-xl font-semibold text-[#1E293B]">
                    Décrivez votre idée
                  </h3>
                </div>

                <form onSubmit={handleGenerate} className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="idea" className="text-[#1E293B]">
                      Votre idée ou concept
                    </Label>
                    <Textarea
                      id="idea"
                      placeholder="Ex: Je veux créer un jeu innovant pour enfants qui combine apprentissage et plaisir..."
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      className="min-h-32 border-[#06B6D4]/30 focus:border-[#2563EB] bg-white resize-none"
                      required
                      disabled={loading}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="domain" className="text-[#1E293B]">
                      Domaine (optionnel)
                    </Label>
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
                        Domaine détecté : <strong>{getDomainLabel(detectedDomain)}</strong>
                      </p>
                    )}
                    {statusMessage && (
                      <p className="text-xs text-[#334155] mt-1">{statusMessage}</p>
                    )}
                    <Button
                      type="submit"
                      disabled={loading}
                      className="flex-1 bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-[#1E40AF] hover:to-[#0891B2] text-white shadow-lg hover:shadow-xl transition-all duration-300"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                          Génération en cours...
                        </>
                      ) : (
                        <>
                          Générer des idées
                        </>
                      )}
                    </Button>
                    {generatedIdea && (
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
                </form>
              </Card>
            </div>

            {/* Results Section */}
            <div
              className=""
            >
              {/* use a key on the card so React unmounts/remounts the whole block when the state
                  changes (loading → results → placeholder). this prevents reconciliation bugs where
                  an old child might be removed from the wrong parent. */}
              <Card
                className="p-6 shadow-xl backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30 min-h-[500px]"
              >
                {!loading ? (
                  generatedIdea ? (
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-semibold text-[#1E293B]">
                          Résultats générés
                        </h3>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleExport}
                            className="border-[#06B6D4]/30 hover:border-[#06B6D4]"
                          >
                            <Download className="w-4 h-4 mr-1" />
                            Exporter
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-4 max-h-[420px] overflow-y-auto pr-2">
                        <ResultSection
                          title="💡 Suggestions principales"
                          items={generatedIdea.generated_content.suggestions}
                          onCopy={handleCopy}
                          copiedIndex={copiedIndex}
                        />

                        <Separator />

                        <ResultSection
                          title="🎨 Variantes créatives"
                          items={generatedIdea.generated_content.variants}
                          onCopy={handleCopy}
                          copiedIndex={copiedIndex}
                          offset={
                            generatedIdea.generated_content.suggestions.length
                          }
                        />

                        {(generatedIdea.generated_content.plan?.length ?? 0) > 0 && (
                          <>
                            <Separator />
                            <ResultSection
                              title="📋 Plan de réalisation"
                              items={generatedIdea.generated_content.plan ?? []}
                              onCopy={handleCopy}
                              copiedIndex={copiedIndex}
                              offset={
                                generatedIdea.generated_content.suggestions
                                  .length +
                                generatedIdea.generated_content.variants.length
                              }
                            />
                          </>
                        )}

                        {(generatedIdea.generated_content.recommendations?.length ?? 0) > 0 && (
                          <>
                            <Separator />
                            <ResultSection
                              title="🌟 Recommandations"
                              items={
                                generatedIdea.generated_content.recommendations ?? []
                              }
                              onCopy={handleCopy}
                              copiedIndex={copiedIndex}
                              offset={
                                generatedIdea.generated_content.suggestions
                                  .length +
                                generatedIdea.generated_content.variants
                                  .length +
                                (generatedIdea.generated_content.plan?.length ||
                                  0)
                              }
                            />
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <div className="w-24 h-24 bg-gradient-to-br from-[#06B6D4]/20 to-[#2563EB]/20 rounded-3xl flex items-center justify-center mb-4">
                        <Lightbulb className="w-12 h-12 text-[#06B6D4]" />
                      </div>
                      <h3 className="text-xl font-semibold text-[#1E293B] mb-2">
                        Prêt à créer ?
                      </h3>
                      <p className="text-[#64748B] max-w-md">
                        Décrivez votre idée dans le formulaire à gauche et
                        laissez l'IA vous inspirer avec des suggestions
                        créatives.
                      </p>
                    </div>
                  )
                ) : (
                  <div className="flex flex-col items-center justify-center h-full">
                    <div
                      className="w-16 h-16 bg-gradient-to-br from-[#06B6D4] to-[#2563EB] rounded-2xl flex items-center justify-center mb-4 animate-spin"
                    >
                      <Sparkles className="w-8 h-8 text-white" />
                    </div>
                    <p className="text-[#64748B] text-lg">
                      Génération de vos idées créatives...
                    </p>
                    <p className="text-[#64748B] text-sm mt-2">
                      Cela peut prendre quelques secondes
                    </p>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

interface ResultSectionProps {
  title: string;
  items: string[];
  onCopy: (text: string, index: number) => void;
  copiedIndex: number | null;
  offset?: number;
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
          // use a more stable key than the bare index; include the section title
          // and a snippet of the item text so that React can't accidentally reuse
          // the wrong element if the list length/contents change.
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
