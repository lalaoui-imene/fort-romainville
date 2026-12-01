
-- =====================================================
-- Projet : Traces de la mémoire - Fort de Romainville
-- Base de données PostgreSQL
-- =====================================================

-- 1. Table des résistantes
CREATE TABLE IF NOT EXISTS resistantes (
    id INTEGER PRIMARY KEY,
    nom TEXT NOT NULL,
    statut_publication TEXT NOT NULL
);

-- 2. Table des enquêtes
CREATE TABLE IF NOT EXISTS enquetes (
    id INTEGER PRIMARY KEY,
    titre TEXT NOT NULL,
    question_centrale TEXT NOT NULL,
    statut TEXT NOT NULL,
    resistante_id INTEGER NOT NULL
        REFERENCES resistantes(id)
);

-- 3. Table des étapes
CREATE TABLE IF NOT EXISTS etapes (
    id INTEGER PRIMARY KEY,
    enquete_id INTEGER NOT NULL
        REFERENCES enquetes(id) ON DELETE CASCADE,
    ordre INTEGER NOT NULL CHECK (ordre > 0),
    contenu JSONB NOT NULL,

    UNIQUE (enquete_id, ordre),
    CHECK (jsonb_typeof(contenu) = 'object')
);

-- 4. Table des sessions visiteurs
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enquete_id INTEGER REFERENCES enquetes(id),
    date_debut TIMESTAMPTZ DEFAULT NOW(),
    date_fin TIMESTAMPTZ,
    session_token UUID NOT NULL DEFAULT gen_random_uuid()
);

-- Migration pour les anciennes bases
ALTER TABLE sessions
ADD COLUMN IF NOT EXISTS session_token UUID
NOT NULL DEFAULT gen_random_uuid();

-- 5. Table des réponses
CREATE TABLE IF NOT EXISTS reponses (
    id SERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id),
    etape_id INTEGER REFERENCES etapes(id),
    question_id INTEGER,
    reponse TEXT,
    correcte BOOLEAN,
    date_reponse TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Table de suivi de la progression
CREATE TABLE IF NOT EXISTS progression (
    id SERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id),
    etape_id INTEGER NOT NULL REFERENCES etapes(id),
    terminee BOOLEAN DEFAULT FALSE,
    date_validation TIMESTAMPTZ,

    UNIQUE (session_id, etape_id)
);

-- 7. Table des indices découverts
CREATE TABLE IF NOT EXISTS indices_decouverts (
    id SERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id),
    etape_id INTEGER REFERENCES etapes(id),
    indice_id INTEGER NOT NULL,
    date_decouverte TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE (session_id, indice_id)
);
