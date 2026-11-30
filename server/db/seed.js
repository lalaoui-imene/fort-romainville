import pg from 'pg'
import { readFile } from 'node:fs/promises'
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante')
const pool = new pg.Pool({connectionString: process.env.DATABASE_URL})
const c = await pool.connect()
try {
 const e = JSON.parse(await readFile(new URL('../../src/data/enquete-pilote.json', import.meta.url),'utf8'))
 await c.query('BEGIN')
 await c.query(await readFile(new URL('./schema.sql', import.meta.url),'utf8'))
 const r = e.resistante
 await c.query('INSERT INTO resistantes VALUES ($1,$2,$3) ON CONFLICT(id) DO UPDATE SET nom=EXCLUDED.nom, statut_publication=EXCLUDED.statut_publication',[r.id,r.nom,r.statutPublication])
 await c.query('INSERT INTO enquetes VALUES ($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET titre=EXCLUDED.titre, question_centrale=EXCLUDED.question_centrale, statut=EXCLUDED.statut, resistante_id=EXCLUDED.resistante_id',[e.id,e.titre,e.questionCentrale,e.statut,r.id])
 await c.query('DELETE FROM etapes WHERE enquete_id=$1',[e.id])
 for (const s of e.etapes) await c.query('INSERT INTO etapes VALUES ($1,$2,$3,$4)',[s.id,e.id,s.ordre,JSON.stringify(s)])
 await c.query('COMMIT'); console.log(`${e.etapes.length} étapes importées`)
} catch(e) { await c.query('ROLLBACK'); throw e } finally { c.release(); await pool.end() }
