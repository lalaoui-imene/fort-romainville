
// API Express : données stockées dans PostgreSQL.
import express from 'express'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'

// Connexion à PostgreSQL
const pool = process.env.DATABASE_URL
  ? new pg.Pool({
      connectionString: process.env.DATABASE_URL
    })
  : null

if (!pool) {
  throw new Error('DATABASE_URL manquante')
}

const app = express()

// Configuration du proxy Render
app.set('trust proxy', 1)

// Protection des en-têtes HTTP
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}))

// Limitation de la taille des données reçues
app.use(express.json({ limit: '100kb' }))

// Limitation des requêtes API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Trop de requêtes. Veuillez réessayer plus tard.'
  }
})

app.use('/api', apiLimiter)

// Validation des identifiants numériques
const validId = (value) =>
  Number.isSafeInteger(value) &&
  value > 0 &&
  value <= 2147483647

// Validation des UUID
const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Récupération des enquêtes publiées
const enquetes = async () => {
  const { rows } = await pool.query(`
    SELECT
      e.id,
      e.titre,
      e.question_centrale AS "questionCentrale",
      e.statut,
      jsonb_build_object(
        'id', r.id,
        'nom', r.nom,
        'statutPublication', r.statut_publication
      ) AS resistante,
      COALESCE(
        (
          SELECT jsonb_agg(s.contenu ORDER BY s.ordre)
          FROM etapes s
          WHERE s.enquete_id = e.id
        ),
        '[]'::jsonb
      ) AS etapes
    FROM enquetes e
    JOIN resistantes r ON r.id = e.resistante_id
    WHERE e.statut = 'publie'
  `)

  return rows
}

// Vérification de la connexion PostgreSQL
app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1')

  res.json({
    status: 'ok',
    storage: 'postgresql'
  })
})

// Liste des enquêtes
app.get('/api/enquetes', async (_req, res) => {
  const list = (await enquetes())
    .filter(e => e.statut === 'publie')

  res.json(
    list.map(({ id, titre, questionCentrale }) => ({
      id,
      titre,
      questionCentrale
    }))
  )
})

// Détail d'une enquête
app.get('/api/enquetes/:id', async (req, res) => {
  const e = (await enquetes()).find(
    x => x.id === Number(req.params.id)
      && x.statut === 'publie'
  )

  if (!e) {
    return res.status(404).json({
      error: 'Enquête introuvable'
    })
  }

  res.json(e)
})

// Récupération d'une étape
app.get('/api/etapes/:id', async (req, res) => {
  for (const e of await enquetes()) {
    const etape = e.etapes.find(
      s => s.id === Number(req.params.id)
    )

    if (etape) {
      return res.json({
        enqueteId: e.id,
        etape
      })
    }
  }

  res.status(404).json({
    error: 'Étape introuvable'
  })
})

// Récupération des lieux accessibles
app.get('/api/lieux', async (_req, res) => {
  const lieux = (await enquetes()).flatMap(
    e => e.etapes.map(s => s.lieu).filter(Boolean)
  )

  res.json(lieux.filter(l => l.accessible))
})

// Création d'une session visiteur
app.post('/api/sessions', async (req, res) => {
  const { enquete_id } = req.body ?? {}

  if (!validId(enquete_id)) {
    return res.status(400).json({
      error: 'Identifiant enquête invalide'
    })
  }

  const { rows } = await pool.query(
    `INSERT INTO sessions (enquete_id)
     SELECT id FROM enquetes
     WHERE id = $1 AND statut = 'publie'
     RETURNING id, enquete_id, date_debut, session_token`,
    [enquete_id]
  )

  if (!rows.length) {
    return res.status(404).json({
      error: 'Enquête introuvable'
    })
  }

  res.set('Cache-Control', 'no-store')
  res.status(201).json(rows[0])
})

// Vérification de l'identifiant et du token de session
async function verifySession(req, res, next) {
  const { session_id, session_token } = req.body ?? {}

  if (
    typeof session_id !== 'string' ||
    typeof session_token !== 'string' ||
    !uuidRegex.test(session_id) ||
    !uuidRegex.test(session_token)
  ) {
    return res.status(401).json({
      error: 'Identifiants de session invalides'
    })
  }

  const { rows } = await pool.query(
    `SELECT id FROM sessions
     WHERE id = $1 AND session_token = $2`,
    [session_id, session_token]
  )

  if (!rows.length) {
    return res.status(403).json({
      error: 'Accès à cette session refusé'
    })
  }

  next()
}

// Enregistrement sécurisé des réponses
app.post('/api/reponses', verifySession, async (req, res) => {
  const {
    session_id,
    etape_id,
    question_id,
    reponse
  } = req.body

  if (
    !validId(etape_id) ||
    !validId(question_id) ||
    typeof reponse !== 'string' ||
    reponse.length === 0 ||
    reponse.length > 100
  ) {
    return res.status(400).json({
      error: 'Paramètres de réponse invalides'
    })
  }

  const { rows } = await pool.query(
    `SELECT e.contenu
     FROM etapes e
     JOIN sessions s ON s.enquete_id = e.enquete_id
     WHERE e.id = $1 AND s.id = $2`,
    [etape_id, session_id]
  )

  const question = rows[0]?.contenu?.question

  const option = question?.options?.find(
    o => o.id === reponse
  )

  if (!option || question.id !== question_id) {
    return res.status(400).json({
      error: 'Réponse invalide'
    })
  }

  const result = await pool.query(
    `INSERT INTO reponses
     (session_id, etape_id, question_id, reponse, correcte)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [
      session_id,
      etape_id,
      question_id,
      reponse,
      option.correcte
    ]
  )

  res.status(201).json(result.rows[0])
})

// Enregistrement sécurisé de la progression
app.post('/api/progression', verifySession, async (req, res) => {
  const { session_id, etape_id } = req.body

  if (!validId(etape_id)) {
    return res.status(400).json({
      error: 'Identifiant étape invalide'
    })
  }

  const { rows } = await pool.query(
    `INSERT INTO progression
     (session_id, etape_id, terminee, date_validation)
     SELECT s.id, e.id, TRUE, NOW()
     FROM sessions s
     JOIN etapes e ON e.enquete_id = s.enquete_id
     WHERE s.id = $1 AND e.id = $2
     AND EXISTS (
       SELECT 1 FROM reponses r
       WHERE r.session_id = s.id
       AND r.etape_id = e.id
     )
     ON CONFLICT (session_id, etape_id)
     DO UPDATE SET terminee = TRUE
     RETURNING *`,
    [session_id, etape_id]
  )

  if (!rows.length) {
    return res.status(400).json({
      error: 'Progression invalide ou réponse manquante'
    })
  }

  res.json(rows[0])
})

// Enregistrement sécurisé des indices découverts
app.post('/api/indices', verifySession, async (req, res) => {
  const {
    session_id,
    etape_id,
    indice_id
  } = req.body

  if (
    !validId(etape_id) ||
    !validId(indice_id)
  ) {
    return res.status(400).json({
      error: 'Identifiants invalides'
    })
  }

  const { rows } = await pool.query(
    `SELECT e.contenu
     FROM etapes e
     JOIN sessions s ON s.enquete_id = e.enquete_id
     WHERE e.id = $1 AND s.id = $2`,
    [etape_id, session_id]
  )

  const indice = rows[0]?.contenu?.indices?.find(
    i => i.id === indice_id
  )

  if (!indice) {
    return res.status(400).json({
      error: 'Indice invalide'
    })
  }

  await pool.query(
    `INSERT INTO indices_decouverts
     (session_id, etape_id, indice_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (session_id, indice_id) DO NOTHING`,
    [session_id, etape_id, indice_id]
  )

  res.json({
    status: 'ok'
  })
})

// Enregistrement sécurisé de la fin de l'enquête
app.post('/api/sessions/finish', verifySession, async (req, res) => {
  const { session_id } = req.body

  const { rows } = await pool.query(
    `UPDATE sessions s
     SET date_fin = COALESCE(s.date_fin, NOW())
     WHERE s.id = $1
     AND EXISTS (
       SELECT 1 FROM etapes e
       WHERE e.enquete_id = s.enquete_id
     )
     AND NOT EXISTS (
       SELECT 1 FROM etapes e
       WHERE e.enquete_id = s.enquete_id
       AND NOT EXISTS (
         SELECT 1 FROM progression p
         WHERE p.session_id = s.id
         AND p.etape_id = e.id
         AND p.terminee = TRUE
       )
     )
     RETURNING s.id, s.date_debut, s.date_fin`,
    [session_id]
  )

  if (!rows.length) {
    return res.status(400).json({
      error: 'Session introuvable ou enquête incomplète'
    })
  }

  res.json(rows[0])
})

// Gestion des routes API inexistantes
app.use('/api', (_req, res) => {
  res.status(404).json({
    error: 'Route API introuvable'
  })
})

// Hébergement du frontend Vue
const __dirname = path.dirname(
  fileURLToPath(import.meta.url)
)

const distPath = path.join(__dirname, '../dist')

app.use(express.static(distPath))

app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'))
})

// Gestion centralisée des erreurs
app.use((err, _req, res, _next) => {
  console.error('Erreur API :', err.code ?? err.type ?? 'interne')

  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Données trop volumineuses'
    })
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Format JSON invalide'
    })
  }

  res.status(503).json({
    error: 'Service temporairement indisponible'
  })
})

// Démarrage du serveur
const PORT = process.env.PORT ?? 3000

app.listen(PORT, '0.0.0.0', () => {
  console.log(`API prête sur le port ${PORT}`)
})
