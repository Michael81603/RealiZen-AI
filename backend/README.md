# RealiZen-AI Backend API

Backend REST API pour RealiZen-AI (Django + DRF + MySQL + Ollama local).

## Stack

- Python 3.12
- Django 5 + Django REST Framework
- JWT (SimpleJWT)
- MySQL
- Ollama local (modele LLM local)

## Fonctionnalites backend

- Authentification: register, login, refresh token, profil utilisateur
- Generation d'idees via IA locale
- Historique: lister, consulter, supprimer
- Export: PDF, image PNG, texte
- Partage: generation de liens de partage reseaux sociaux
- Health checks: API et IA locale

## Prerequis

- Python 3.12 installe
- MySQL en local
- Ollama installe et lance

## Installation

1. Creer et activer le venv:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

2. Installer les dependances:

```powershell
pip install --upgrade pip setuptools wheel
pip install -r requirements.txt
```

3. Configurer l'environnement:

```powershell
copy .env.example .env
```

4. Creer la base MySQL:

```sql
CREATE DATABASE realizen_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

5. Lancer les migrations:

```powershell
python manage.py makemigrations
python manage.py migrate
```

## Configuration Ollama

1. Verifier Ollama:

```powershell
ollama --version
ollama list
```

2. Installer un modele (recommande pour ce projet):

```powershell
ollama pull qwen2.5:3b-instruct-q5_K_M
```

3. Verifier le modele:

```powershell
ollama list
```

4. Mettre a jour `.env`:

```env
AI_BASE_URL=http://localhost:11434
AI_MODEL=qwen2.5:3b-instruct-q5_K_M
AI_TIMEOUT=120
AI_STREAM_STRUCTURED_WITH_LLM=False
```

`AI_STREAM_STRUCTURED_WITH_LLM=False` (recommande) evite un second appel IA apres le streaming pour reduire la latence de fin de reponse.

## Lancer le backend

```powershell
python manage.py runserver
```

Docs:

- Swagger UI: `http://127.0.0.1:8000/api/docs/`
- OpenAPI schema: `http://127.0.0.1:8000/api/schema/`

Health:

- API: `GET http://127.0.0.1:8000/health/`
- IA: `GET http://127.0.0.1:8000/health/ai/`

## Endpoints principaux

### Auth

- `POST /api/auth/register/`
- `POST /api/auth/login/`
- `POST /api/auth/refresh/`
- `GET /api/auth/me/`
- `PATCH /api/auth/me/`

### Idees

- `POST /api/ideas/generate/`
- `GET /api/ideas/`
- `GET /api/ideas/{id}/`
- `DELETE /api/ideas/{id}/`
- `GET /api/ideas/conversations/latest/`
- `POST /api/ideas/conversations/stream/`
- `GET /api/ideas/conversations/{id}/`
- `GET /api/ideas/conversations/{id}/export-text/`

### Export / partage

- `GET /api/exports/ideas/{id}/pdf/`
- `GET /api/exports/ideas/{id}/image/`
- `GET /api/exports/ideas/{id}/text/`
- `POST /api/exports/ideas/{id}/share/`

Payload `share`:

```json
{
  "platform": "whatsapp",
  "app_url": "https://example.com/ideas/42"
}
```

`platform` supporte: `copy`, `x`, `whatsapp`, `telegram`, `facebook`, `linkedin`, `email`.

## Integration Frontend / Mobile

Utiliser JWT dans le header:

```http
Authorization: Bearer <access_token>
```

## Integration depuis un autre PC (meme reseau)

1. Lancer Django en ecoute reseau:

```powershell
python manage.py runserver 0.0.0.0:8000
```

2. Dans `.env`, autoriser l'IP backend et les origines frontend:

```env
ALLOWED_HOSTS=127.0.0.1,localhost,192.168.1.50
CORS_ALLOWED_ORIGINS=http://192.168.1.80:3000
```

3. Ouvrir le port `8000` dans le pare-feu Windows.

4. Depuis l'autre PC:

- API base: `http://192.168.1.50:8000`

## Notes

- Si `/health/ai/` retourne `models: []`, le modele Ollama n'est pas encore charge.
- MySQL strict mode est recommande en production.
