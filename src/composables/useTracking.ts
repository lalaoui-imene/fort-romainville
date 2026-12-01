
interface VisitorSession {
  id: string
  session_token: string
}

const pendingSessions = new Map<number, Promise<VisitorSession>>()

async function post(url: string, data: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(data),
    cache: 'no-store'
  })

  if (!response.ok) {
    throw new Error(`Erreur API : ${response.status}`)
  }

  return response.json()
}

// Récupération ou création d'une session sécurisée
async function getSession(
  enqueteId: number
): Promise<VisitorSession> {

  const key = `traces-session:${enqueteId}`
  const existing = sessionStorage.getItem(key)

  if (existing) {
    try {
      const session = JSON.parse(existing)

      if (
        typeof session.id === 'string' &&
        typeof session.session_token === 'string'
      ) {
        return session
      }
    } catch {
      // Ancien format de session
    }

    sessionStorage.removeItem(key)
  }

  const pending = pendingSessions.get(enqueteId)

  if (pending) {
    return pending
  }

  const creation = (async () => {
    const session = await post('/api/sessions', {
      enquete_id: enqueteId
    })

    if (
      typeof session.id !== 'string' ||
      typeof session.session_token !== 'string'
    ) {
      throw new Error('Session invalide')
    }

    const securedSession: VisitorSession = {
      id: session.id,
      session_token: session.session_token
    }

    sessionStorage.setItem(
      key,
      JSON.stringify(securedSession)
    )

    return securedSession
  })()

  pendingSessions.set(enqueteId, creation)

  try {
    return await creation
  } finally {
    pendingSessions.delete(enqueteId)
  }
}

// Enregistrement sécurisé des réponses
export async function saveAnswer(
  enqueteId: number,
  etapeId: number,
  questionId: number,
  optionId: string
) {
  const session = await getSession(enqueteId)

  return post('/api/reponses', {
    session_id: session.id,
    session_token: session.session_token,
    etape_id: etapeId,
    question_id: questionId,
    reponse: optionId
  })
}

// Enregistrement sécurisé de la progression
export async function saveProgress(
  enqueteId: number,
  etapeId: number
) {
  const session = await getSession(enqueteId)

  return post('/api/progression', {
    session_id: session.id,
    session_token: session.session_token,
    etape_id: etapeId
  })
}

// Enregistrement sécurisé des indices
export async function saveIndice(
  enqueteId: number,
  etapeId: number,
  indiceId: number
) {
  const session = await getSession(enqueteId)

  return post('/api/indices', {
    session_id: session.id,
    session_token: session.session_token,
    etape_id: etapeId,
    indice_id: indiceId
  })
}

// Enregistrement sécurisé de la fin de l'enquête
export async function finishSession(
  enqueteId: number
) {
  const session = await getSession(enqueteId)

  return post('/api/sessions/finish', {
    session_id: session.id,
    session_token: session.session_token
  })
}
