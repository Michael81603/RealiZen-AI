import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import {
  Sparkles,
  ArrowLeft,
  Trash2,
  Download,
  Calendar,
  Tag,
  FileText,
  Search,
  MessageCircle,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../components/ui/dialog";
import { fetchCurrentUser, isAuthenticated, logout } from "../lib/auth";
import {
  getUserIdeas,
  getDomainLabel,
  deleteIdea,
  exportIdeaAsText,
} from "../lib/ideas";
import { toast } from "sonner";
import type { Idea } from "../lib/auth";

export function HistoryPage() {
  const navigate = useNavigate();
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [filteredIdeas, setFilteredIdeas] = useState<Idea[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [ideaToDelete, setIdeaToDelete] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;

    if (!isAuthenticated()) {
      navigate("/");
      return;
    }

    fetchCurrentUser()
      .then(() => getUserIdeas())
      .then((userIdeas) => {
        if (!mounted) return;
        setIdeas(userIdeas);
        setFilteredIdeas(userIdeas);
      })
      .catch((error) => {
        logout();
        if (!mounted) return;
        toast.error(error instanceof Error ? error.message : "Session invalide");
        navigate("/");
      });

    return () => {
      mounted = false;
    };
  }, [navigate]);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredIdeas(ideas);
    } else {
      const filtered = ideas.filter(
        (idea) =>
          idea.input_text.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (idea.domain || "").toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredIdeas(filtered);
    }
  }, [searchQuery, ideas]);

  const handleDelete = (ideaId: number) => {
    setIdeaToDelete(ideaId);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!ideaToDelete) return;

    try {
      await deleteIdea(ideaToDelete);
      const updatedIdeas = await getUserIdeas();
      setIdeas(updatedIdeas);
      setFilteredIdeas(updatedIdeas);
      toast.success("Idee supprimee");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erreur pendant la suppression");
    } finally {
      setDeleteDialogOpen(false);
      setIdeaToDelete(null);
    }
  };

  const handleExport = async (idea: Idea) => {
    try {
      const text = await exportIdeaAsText(idea.id);
      const blob = new Blob([text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `realizen-idea-${idea.id}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Idee exportee");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erreur pendant l'export");
    }
  };

  const handleResumeConversation = (idea: Idea) => {
    if (!idea.conversation_id) {
      toast.error("Aucune conversation associee a cette idee.");
      return;
    }
    navigate(`/dashboard?conversation=${idea.conversation_id}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#E0F2FE] to-[#DBEAFE] relative overflow-hidden">
      {/* Animated background */}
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

          <Button
            variant="outline"
            onClick={() => navigate("/dashboard")}
            className="border-[#06B6D4]/30 hover:border-[#06B6D4] hover:bg-[#06B6D4]/10"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Retour au Dashboard
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8 relative z-10">
        <div>
          <div className="mb-8">
            <h2 className="text-4xl font-bold text-[#1E293B] mb-2">
              Historique de vos idées
            </h2>
            <p className="text-[#64748B] text-lg">
              Retrouvez toutes vos créations passées
            </p>
          </div>

          {/* Search Bar */}
          <Card className="p-4 mb-6 shadow-lg backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#64748B]" />
              <Input
                type="text"
                placeholder="Rechercher par mots-clés ou domaine..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 border-[#06B6D4]/30 focus:border-[#2563EB] bg-white"
              />
            </div>
          </Card>

          {/* Ideas Grid */}
          {filteredIdeas.length === 0 ? (
            <Card className="p-12 shadow-xl backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30">
              <div className="flex flex-col items-center justify-center text-center">
                <div className="w-24 h-24 bg-gradient-to-br from-[#06B6D4]/20 to-[#2563EB]/20 rounded-3xl flex items-center justify-center mb-4">
                  <FileText className="w-12 h-12 text-[#06B6D4]" />
                </div>
                <h3 className="text-xl font-semibold text-[#1E293B] mb-2">
                  {searchQuery ? "Aucun résultat" : "Aucune idée encore"}
                </h3>
                <p className="text-[#64748B] max-w-md mb-6">
                  {searchQuery
                    ? "Essayez avec d'autres mots-clés"
                    : "Commencez à générer des idées pour les voir apparaître ici"}
                </p>
                {!searchQuery && (
                  <Button
                    onClick={() => navigate("/dashboard")}
                    className="bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-[#1E40AF] hover:to-[#0891B2] text-white"
                  >
                    <Sparkles className="w-4 h-4 mr-2" />
                    Créer ma première idée
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredIdeas.map((idea) => (
                  <div
                    key={idea.id}
                  >
                    <Card className="p-5 shadow-lg backdrop-blur-sm bg-white/95 border-2 border-[#67E8F9]/30 hover:border-[#06B6D4] transition-all hover:shadow-xl group">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <Badge
                            variant="secondary"
                            className="bg-gradient-to-r from-[#2563EB]/10 to-[#06B6D4]/10 text-[#1E40AF] border-[#06B6D4]/30"
                          >
                            <Tag className="w-3 h-3 mr-1" />
                            {getDomainLabel(idea.domain)}
                          </Badge>
                          <div className="flex items-center gap-1 text-xs text-[#64748B]">
                            <Calendar className="w-3 h-3" />
                            {new Date(idea.created_at).toLocaleDateString(
                              "fr-FR"
                            )}
                          </div>
                        </div>

                        <div>
                          <h3 className="font-semibold text-[#1E293B] mb-2 line-clamp-2">
                            {idea.input_text}
                          </h3>
                          <p className="text-sm text-[#64748B] line-clamp-3">
                            {idea.generated_content.suggestions[0]}
                          </p>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleResumeConversation(idea)}
                              disabled={!idea.conversation_id}
                              className="flex-1 border-[#06B6D4]/30 hover:border-[#06B6D4] hover:bg-[#06B6D4]/10"
                            >
                              <MessageCircle className="w-4 h-4 mr-2" />
                              Reprendre
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedIdea(idea)}
                              className="flex-1 border-[#06B6D4]/30 hover:border-[#06B6D4] hover:bg-[#06B6D4]/10"
                            >
                              Voir détails
                            </Button>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleExport(idea)}
                              className="flex-1 border-[#06B6D4]/30 hover:border-[#06B6D4]"
                            >
                              <Download className="w-4 h-4 mr-2" />
                              Exporter
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDelete(idea.id)}
                              className="border-red-300 hover:border-red-500 hover:bg-red-50 text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </Card>
                  </div>
                ))}
            </div>
          )}
        </div>
      </main>

      {/* Details Dialog */}
      <Dialog open={!!selectedIdea} onOpenChange={() => setSelectedIdea(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          {selectedIdea && (
            <>
              <DialogHeader>
                <DialogTitle className="text-2xl text-[#1E293B]">
                  Détails de l'idée
                </DialogTitle>
                <DialogDescription className="flex items-center gap-4 mt-2">
                  <Badge
                    variant="secondary"
                    className="bg-gradient-to-r from-[#2563EB]/10 to-[#06B6D4]/10 text-[#1E40AF]"
                  >
                    {getDomainLabel(selectedIdea.domain)}
                  </Badge>
                  <span className="text-sm text-[#64748B]">
                    {new Date(selectedIdea.created_at).toLocaleString("fr-FR")}
                  </span>
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6 mt-4">
                {selectedIdea.generated_content.answer && (
                  <div>
                    <h4 className="font-semibold text-[#1E293B] mb-2">
                      Reponse IA
                    </h4>
                    <p className="text-[#64748B] whitespace-pre-line bg-[#F8FAFC] p-3 rounded-lg">
                      {selectedIdea.generated_content.answer}
                    </p>
                  </div>
                )}

                <div>
                  <h4 className="font-semibold text-[#1E293B] mb-2">
                    💭 Idée initiale
                  </h4>
                  <p className="text-[#64748B] bg-[#F8FAFC] p-3 rounded-lg">
                    {selectedIdea.input_text}
                  </p>
                </div>

                <div>
                  <h4 className="font-semibold text-[#1E293B] mb-2">
                    💡 Suggestions
                  </h4>
                  <ul className="space-y-2">
                    {selectedIdea.generated_content.suggestions.map(
                      (s, i) => (
                        <li
                          key={`sugg-${i}-${s.slice(0,20)}`}
                          className="text-sm text-[#64748B] bg-[#F8FAFC] p-3 rounded-lg"
                        >
                          {i + 1}. {s}
                        </li>
                      )
                    )}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold text-[#1E293B] mb-2">
                    🎨 Variantes
                  </h4>
                  <ul className="space-y-2">
                    {selectedIdea.generated_content.variants.map((v, i) => (
                      <li
                        key={`var-${i}-${v.slice(0,20)}`}
                        className="text-sm text-[#64748B] bg-[#F8FAFC] p-3 rounded-lg"
                      >
                        {i + 1}. {v}
                      </li>
                    ))}
                  </ul>
                </div>

                {selectedIdea.generated_content.plan && (
                  <div>
                    <h4 className="font-semibold text-[#1E293B] mb-2">
                      📋 Plan de réalisation
                    </h4>
                    <ul className="space-y-2">
                      {selectedIdea.generated_content.plan.map((p, i) => (
                        <li
                          key={`plan-${i}-${p.slice(0,20)}`}
                          className="text-sm text-[#64748B] bg-[#F8FAFC] p-3 rounded-lg"
                        >
                          {i + 1}. {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <DialogFooter className="mt-6">
                <Button
                  variant="outline"
                  onClick={() => handleResumeConversation(selectedIdea)}
                  disabled={!selectedIdea.conversation_id}
                  className="border-[#06B6D4]/30 hover:border-[#06B6D4]"
                >
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Reprendre la conversation
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleExport(selectedIdea)}
                  className="border-[#06B6D4]/30 hover:border-[#06B6D4]"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Exporter
                </Button>
                <Button
                  onClick={() => setSelectedIdea(null)}
                  className="bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-[#1E40AF] hover:to-[#0891B2] text-white"
                >
                  Fermer
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer la suppression</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir supprimer cette idée ? Cette action est
              irréversible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Annuler
            </Button>
            <Button
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
