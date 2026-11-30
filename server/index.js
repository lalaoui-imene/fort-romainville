// API Express : données publiques stockées dans PostgreSQL.
import express from 'express'
import cors from 'cors'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const pool = process.env.DATABASE_URL ? new pg.Pool({connectionString: process.env.DATABASE_URL}) : null
if (!pool) throw new Error('DATABASE_URL manquante')

const app = express()
app.use(cors())
app.use(express.json())

const enquetes = async () => {
  const { rows } = await pool.query(`SELECT e.id,e.titre,e.question_centrale AS "questionCentrale",e.statut,
    jsonb_build_object('id',r.id,'nom',r.nom,'statutPublication',r.statut_publication) AS resistante,
    COALESCE((SELECT jsonb_agg(s.contenu ORDER BY s.ordre) FROM etapes s WHERE s.enquete_id=e.id),'[]'::jsonb) AS etapes
    FROM enquetes e JOIN resistantes r ON r.id=e.resistante_id WHERE e.statut='publie'`)
  return rows
}
app.get('/api/health', async (_req,res) => { await pool.query('SELECT 1'); res.json({status:'ok',storage:'postgresql'}) })

app.get('/api/enquetes', async (_req, res) => {
  const list = (await enquetes()).filter((e) => e.statut === 'publie')
  res.json(list.map(({ id, titre, questionCentrale }) => ({ id, titre, questionCentrale })))
})

app.get('/api/enquetes/:id', async (req, res) => {
  const e = (await enquetes()).find((x) => x.id === Number(req.params.id) && x.statut === 'publie')
  e ? res.json(e) : res.status(404).json({ error: 'Enquête introuvable' })
})

app.get('/api/etapes/:id', async (req, res) => {
  for (const e of await enquetes()) {
    const etape = e.etapes.find((s) => s.id === Number(req.params.id))
    if (etape) return res.json({ enqueteId: e.id, etape })
  }
  res.status(404).json({ error: 'Étape introuvable' })
})

app.get('/api/lieux', async (_req, res) => {
  const lieux = (await enquetes()).flatMap((e) => e.etapes.map((s) => s.lieu).filter(Boolean))
  res.json(lieux.filter((l) => l.accessible))
})

// Les routes /api/auth/login et /api/admin/* (rôles éditeur / validateur) sont prévues
// dans le dossier mais hors du périmètre de ce prototype visiteur.
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distPath = path.join(__dirname, '../dist')

app.use(express.static(distPath))

app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'))
})
app.use((err, _req, res, _next) => { console.error(err); res.status(503).json({error:'Service temporairement indisponible'}) })

const PORT = process.env.PORT ?? 3000
app.listen(PORT, '0.0.0.0', () => {
  console.log(`API prête sur le port ${PORT}`)
})