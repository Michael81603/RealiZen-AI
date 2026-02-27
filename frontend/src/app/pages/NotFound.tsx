import { Link } from "react-router";
import { Button } from "../components/ui/button";

export function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-[#E0F2FE] to-[#DBEAFE]">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-[#1E40AF] mb-4">404</h1>
        <p className="text-xl text-[#64748B] mb-8">Page non trouvée</p>
        <Link to="/">
          <Button className="bg-[#2563EB] hover:bg-[#1E40AF]">
            Retour à l'accueil
          </Button>
        </Link>
      </div>
    </div>
  );
}
