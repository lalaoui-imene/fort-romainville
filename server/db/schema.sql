CREATE TABLE IF NOT EXISTS resistantes (
 id integer PRIMARY KEY, nom text NOT NULL, statut_publication text NOT NULL
);
CREATE TABLE IF NOT EXISTS enquetes (
 id integer PRIMARY KEY, titre text NOT NULL, question_centrale text NOT NULL,
 statut text NOT NULL, resistante_id integer NOT NULL REFERENCES resistantes(id)
);
CREATE TABLE IF NOT EXISTS etapes (
 id integer PRIMARY KEY, enquete_id integer NOT NULL REFERENCES enquetes(id) ON DELETE CASCADE,
 ordre integer NOT NULL CHECK (ordre > 0), contenu jsonb NOT NULL,
 UNIQUE(enquete_id, ordre), CHECK(jsonb_typeof(contenu) = 'object')
);
