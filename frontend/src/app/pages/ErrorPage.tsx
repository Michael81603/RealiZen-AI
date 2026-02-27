import { Link, useRouteError } from "react-router";

export function ErrorPage() {
  const error = useRouteError();

  console.error("Route error:", error);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-red-50 p-6">
      <h1 className="text-3xl font-bold text-red-700 mb-4">
        Oups... une erreur inattendue 💥
      </h1>
      <p className="text-red-600 mb-6">
        {error instanceof Error ? error.message : String(error)}
      </p>
      <Link
        to="/"
        className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
      >
        Retour à l'accueil
      </Link>
    </div>
  );
}
